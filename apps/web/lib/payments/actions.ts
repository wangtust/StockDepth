'use server';

import { redirect } from 'next/navigation';
import { proxyToBackend } from '@/lib/backend/server-api';

export const checkoutAction = async (formData: FormData) => {
  const packId = String(formData.get('packId') || '');
  const { status, data } = await proxyToBackend('/api/stripe/checkout', { packId });
  if (data?.url) {
    redirect(String(data.url));
  }
  if (status === 401) {
    redirect(`/sign-in?redirect=checkout&packId=${encodeURIComponent(packId)}`);
  }
  redirect('/pricing');
};
