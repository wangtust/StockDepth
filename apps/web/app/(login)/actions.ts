'use server';

import { z } from 'zod';
import { redirect } from 'next/navigation';
import { proxyToBackend } from '@/lib/backend/server-api';
import { ActionState } from '@/lib/auth/action-state';

const signInSchema = z.object({
  email: z.string().email().min(3).max(255),
  password: z.string().min(8).max(100)
});

const signUpSchema = z.object({
  email: z.string().trim().email().max(255).transform(value => value.toLowerCase()),
  verificationCode: z.string().regex(/^\d{6}$/, 'Enter the 6-digit email verification code.'),
  password: z.string().min(8).max(100),
  inviteCode: z.string().optional()
});

const updatePasswordSchema = z.object({
  currentPassword: z.string().min(8).max(100),
  newPassword: z.string().min(8).max(100),
  confirmPassword: z.string().min(8).max(100)
});

const deleteAccountSchema = z.object({
  password: z.string().min(8).max(100)
});

const updateAccountSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  email: z.string().email('Invalid email address')
});

function pick(formData: FormData, keys: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    const value = formData.get(key);
    if (value !== null && value !== '') out[key] = value;
  }
  return out;
}

export async function signIn(_state: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = signInSchema.safeParse(pick(formData, ['email', 'password']));
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0].message,
      email: String(formData.get('email') || ''),
      password: String(formData.get('password') || '')
    };
  }

  const { data } = await proxyToBackend('/api/auth/sign-in', {
    ...parsed.data,
    redirect: formData.get('redirect') || undefined,
    packId: formData.get('packId') || undefined
  });

  if (data?.stripeUrl) redirect(String(data.stripeUrl));
  if (data?.redirect) redirect(String(data.redirect));
  return {
    error: typeof data?.error === 'string' ? data.error : 'Unable to sign in. Please try again.',
    email: parsed.data.email,
    password: parsed.data.password
  };
}

export async function signUp(_state: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = signUpSchema.safeParse(pick(formData, ['email', 'verificationCode', 'password', 'inviteCode']));
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0].message,
      email: String(formData.get('email') || '')
    };
  }

  const { data } = await proxyToBackend('/api/auth/sign-up', {
    ...parsed.data,
    redirect: formData.get('redirect') || undefined,
    packId: formData.get('packId') || undefined
  });

  if (data?.stripeUrl) redirect(String(data.stripeUrl));
  if (data?.redirect) redirect(String(data.redirect));
  return {
    error: typeof data?.error === 'string' ? data.error : 'Unable to sign up. Please try again.',
    email: parsed.data.email
  };
}

export async function signOut() {
  await proxyToBackend('/api/auth/sign-out', {});
}

export async function updatePassword(_state: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = updatePasswordSchema.safeParse(pick(formData, ['currentPassword', 'newPassword', 'confirmPassword']));
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }
  const { status, data } = await proxyToBackend('/api/account/password', parsed.data);
  if (typeof data?.error === 'string') {
    return { ...parsed.data, error: data.error };
  }
  if (status < 200 || status >= 300) {
    return { error: 'The request could not be completed. Please try again.' };
  }
  return { success: typeof data?.success === 'string' ? data.success : 'Password updated successfully.' };
}

export async function deleteAccount(_state: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = deleteAccountSchema.safeParse(pick(formData, ['password']));
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }
  const { status, data } = await proxyToBackend('/api/account/delete', parsed.data);
  if (typeof data?.error === 'string') {
    return { error: data.error };
  }
  if (status < 200 || status >= 300) {
    return { error: 'The request could not be completed. Please try again.' };
  }
  redirect('/sign-in');
}

export async function updateAccount(_state: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = updateAccountSchema.safeParse(pick(formData, ['name', 'email']));
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message };
  }
  const { status, data } = await proxyToBackend('/api/account/update', parsed.data);
  if (typeof data?.error === 'string') {
    return { ...parsed.data, error: data.error };
  }
  if (status < 200 || status >= 300) {
    return { error: 'The request could not be completed. Please try again.' };
  }
  return { name: parsed.data.name, success: typeof data?.success === 'string' ? data.success : 'Account updated successfully.' };
}
