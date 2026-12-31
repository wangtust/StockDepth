import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestBackend, type TestBackend } from './harness';

// Characterization of the auth domain (frozen wire behavior). The member and
// admin users are seeded by the harness with a known password.

let be: TestBackend;
before(async () => { be = await startTestBackend(); });
after(async () => { await be.cleanup(); });

const signIn = (body: unknown, headers: Record<string, string> = {}) =>
  be.req('/api/auth/sign-in', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });

test('sign-in with member credentials returns { redirect: /dashboard } and sets a session cookie', async () => {
  const res = await signIn({ email: be.member.email, password: be.member.password });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { redirect: '/dashboard' });
  const cookies = res.headers.getSetCookie();
  const session = cookies.find((c) => c.startsWith('session='));
  assert.ok(session, 'session cookie must be set');
  assert.match(session!, /HttpOnly/i);
  assert.match(session!, /SameSite=lax/i);
});

test('sign-in with admin credentials returns { redirect: /admin }', async () => {
  const res = await signIn({ email: be.admin.email, password: be.admin.password });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { redirect: '/admin' });
});

test('sign-in with wrong password returns 401 { error, email }', async () => {
  const res = await signIn({ email: be.member.email, password: 'WrongPassword-123' });
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.equal(body.error, 'Invalid email or password. Please try again.');
  assert.equal(body.email, be.member.email);
});

test('sign-in with unknown email returns the same 401 shape', async () => {
  const res = await signIn({ email: 'ghost@example.com', password: 'WrongPassword-123' });
  assert.equal(res.status, 401);
  const body = await res.json();
  assert.equal(body.error, 'Invalid email or password. Please try again.');
  assert.equal(body.email, 'ghost@example.com');
});

test('sign-in with invalid body returns 400 { error: Invalid sign-in request. }', async () => {
  const res = await signIn({ email: 'not-an-email' });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: 'Invalid sign-in request.' });
});

test('cross-origin sign-in is rejected with 403 { error: Invalid origin }', async () => {
  const res = await signIn({ email: be.member.email, password: be.member.password }, { Origin: 'http://evil.example.com' });
  assert.equal(res.status, 403);
  assert.deepEqual(await res.json(), { error: 'Invalid origin' });
});

test('GET /api/auth/session returns the public user with a cookie, null without', async () => {
  const client = await be.login(be.member.email, be.member.password);
  const withSession = await client.req('/api/auth/session');
  assert.equal(withSession.status, 200);
  const user = await withSession.json();
  assert.equal(user.id, be.member.id);
  assert.equal(user.email, be.member.email);
  assert.equal(user.role, 'member');
  assert.equal(user.passwordHash, undefined, 'passwordHash must never leak');
  assert.ok(user.inviteCode, 'inviteCode is ensured on first session read');

  const anonymous = await be.req('/api/auth/session');
  assert.equal(anonymous.status, 200);
  assert.equal(await anonymous.json(), null);
});

test('GET /api/user and /api/account return 200+null when anonymous', async () => {
  assert.equal((await be.req('/api/user')).status, 200);
  assert.equal(await (await be.req('/api/user')).json(), null);
  assert.equal(await (await be.req('/api/account')).json(), null);
});

test('GET /api/account returns the account without passwordHash for a session user', async () => {
  const client = await be.login(be.member.email, be.member.password);
  const res = await client.req('/api/account');
  assert.equal(res.status, 200);
  const account = await res.json();
  assert.equal(account.id, be.member.id);
  assert.equal(account.analysisCredits, 100);
  assert.equal(account.passwordHash, undefined);
});

test('sign-out requires a session, then clears it', async () => {
  const client = await be.login(be.member.email, be.member.password);
  const out = await client.req('/api/auth/sign-out', { method: 'POST' });
  assert.equal(out.status, 200);
  assert.deepEqual(await out.json(), { ok: true });
  // The clear-session Set-Cookie expires the session cookie.
  const cleared = out.headers.getSetCookie().find((c) => c.startsWith('session='));
  assert.ok(cleared && /Expires=Thu, 01 Jan 1970/i.test(cleared), 'session cookie must be expired');

  const anonymous = await be.req('/api/auth/sign-out', { method: 'POST' });
  assert.equal(anonymous.status, 401);
  assert.deepEqual(await anonymous.json(), { error: 'Unauthorized' });
});

test('session endpoints reject a tampered/unknown session cookie with 200+null (not 500)', async () => {
  const res = await be.req('/api/auth/session', { headers: { cookie: 'session=not.a.valid.jwt' } });
  assert.equal(res.status, 200);
  assert.equal(await res.json(), null);
});