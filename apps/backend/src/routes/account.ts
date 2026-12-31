import { z } from 'zod';
import { NextResponse } from '../http';
import { clearSession } from '../auth';
import { requireUser, optionalUser } from '../guards';
import { parseFormBody } from '../validate';
import { publicUser } from '../services/authentication';
import { updateProfile, changePassword, deleteAccount as deleteAccountService, listActivity, publicAccount } from '../services/account';

export async function currentUser(): Promise<Response> {
  const user = await optionalUser();
  if (!user) return NextResponse.json(null);
  return NextResponse.json(await publicUser(user));
}

export async function currentAccount(): Promise<Response> {
  const user = await optionalUser();
  if (!user) return NextResponse.json(null);
  return NextResponse.json(publicAccount(user));
}

const updateAccountSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  email: z.string().email('Invalid email address')
});

export async function updateAccount(request: Request): Promise<Response> {
  const user = await requireUser();
  // Frozen form-style wire: validation failures render as 200 + { error }.
  const parsed = await parseFormBody(updateAccountSchema, request);
  if (!parsed.ok) return NextResponse.json({ error: parsed.message });
  await updateProfile(user.id, parsed.data);
  return NextResponse.json({ name: parsed.data.name, success: 'Account updated successfully.' });
}

const updatePasswordSchema = z.object({
  currentPassword: z.string().min(8).max(100),
  newPassword: z.string().min(8).max(100),
  confirmPassword: z.string().min(8).max(100)
});

export async function updatePassword(request: Request): Promise<Response> {
  const user = await requireUser();
  const parsed = await parseFormBody(updatePasswordSchema, request);
  if (!parsed.ok) return NextResponse.json({ error: parsed.message });
  const result = await changePassword(user.id, user.passwordHash, parsed.data);
  if (!result.ok) return NextResponse.json({ error: result.message });
  return NextResponse.json({ success: 'Password updated successfully.' });
}

const deleteAccountSchema = z.object({
  password: z.string().min(8).max(100)
});

export async function deleteAccount(request: Request): Promise<Response> {
  const user = await requireUser();
  const parsed = await parseFormBody(deleteAccountSchema, request);
  if (!parsed.ok) return NextResponse.json({ error: parsed.message });
  const result = await deleteAccountService(user.id, user.passwordHash, parsed.data.password);
  if (!result.ok) return NextResponse.json({ error: result.message });
  clearSession();
  return NextResponse.json({ redirect: '/sign-in' });
}

export async function myActivity(): Promise<Response> {
  const user = await requireUser();
  return NextResponse.json(await listActivity(user.id));
}