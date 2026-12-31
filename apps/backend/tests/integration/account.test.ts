import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestBackend, seedUser, type TestBackend } from './harness';

// Characterization of the account domain: profile/password/delete mutations
// and the activity feed. The member user is mutated by these tests, so they
// are ordered to avoid cross-test interference; delete uses a dedicated user.

let be: TestBackend;
before(async () => { be = await startTestBackend(); });
after(async () => { await be.cleanup(); });

const post = (client: { req: (p: string, i?: RequestInit) => Promise<Response> }, path: string, body: unknown) =>
  client.req(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('anonymous account mutations are rejected with 401', async () => {
  for (const path of ['/api/account/update', '/api/account/password', '/api/account/delete']) {
    const res = await be.req(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(res.status, 401, `${path} should be 401`);
    assert.deepEqual(await res.json(), { error: 'Unauthorized' });
  }
});

test('GET /api/account/activity returns the sign-in activity feed', async () => {
  const client = await be.login(be.member.email, be.member.password);
  const res = await client.req('/api/account/activity');
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.ok(Array.isArray(body.logs));
  assert.ok(body.logs.length >= 1, 'sign-in should have been logged');
  assert.ok(body.logs.some((l: { action: string }) => l.action === 'sign_in' || l.action === 'SIGN_IN' || /sign.?in/i.test(l.action)));
});

test('POST /api/account/update succeeds and persists the new name', async () => {
  const client = await be.login(be.member.email, be.member.password);
  const res = await post(client, '/api/account/update', { name: 'Updated Name', email: be.member.email });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { name: 'Updated Name', success: 'Account updated successfully.' });
  const account = await (await client.req('/api/account')).json();
  assert.equal(account.name, 'Updated Name');
});

test('POST /api/account/update with a duplicate email returns 409', async () => {
  const client = await be.login(be.member.email, be.member.password);
  const res = await post(client, '/api/account/update', { name: 'X', email: be.admin.email });
  assert.equal(res.status, 409);
  assert.deepEqual(await res.json(), { error: 'That email is already registered.' });
});

test('POST /api/account/update with invalid input returns 200 + { error } (form-style)', async () => {
  const client = await be.login(be.member.email, be.member.password);
  const res = await post(client, '/api/account/update', { name: '', email: 'bad' });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(typeof body.error, 'string');
  assert.ok(body.error.length > 0);
});

test('POST /api/account/password with wrong current password returns 200 + { error }', async () => {
  const client = await be.login(be.member.email, be.member.password);
  const res = await post(client, '/api/account/password', { currentPassword: 'WrongPass-123', newPassword: 'NewPass-456', confirmPassword: 'NewPass-456' });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { error: 'Current password is incorrect.' });
});

test('POST /api/account/password succeeds and the new password works', async () => {
  const client = await be.login(be.member.email, be.member.password);
  const res = await post(client, '/api/account/password', { currentPassword: be.member.password, newPassword: 'NewPass-456', confirmPassword: 'NewPass-456' });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { success: 'Password updated successfully.' });
  // The new password authenticates.
  const relogin = await be.req('/api/auth/sign-in', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: be.member.email, password: 'NewPass-456' }) });
  assert.equal(relogin.status, 200);
});

test('delete: wrong password returns 200 + { error }; correct password tombstones the account', async () => {
  const doomed = await seedUser(be.sql, 'w2-doomed-it@example.com', 'Doomed-Pass-123', 'member', 50);
  const client = await be.login(doomed.email, doomed.password);

  const wrong = await post(client, '/api/account/delete', { password: 'WrongPass-123' });
  assert.equal(wrong.status, 200);
  assert.deepEqual(await wrong.json(), { error: 'Incorrect password. Account deletion failed.' });

  const ok = await post(client, '/api/account/delete', { password: doomed.password });
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { redirect: '/sign-in' });
  const cleared = ok.headers.getSetCookie().find((c) => c.startsWith('session='));
  assert.ok(cleared && /Expires=Thu, 01 Jan 1970/i.test(cleared), 'session cookie must be expired');

  // Tombstoned account can no longer authenticate.
  const relogin = await be.req('/api/auth/sign-in', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: doomed.email, password: doomed.password }) });
  assert.equal(relogin.status, 401);
});