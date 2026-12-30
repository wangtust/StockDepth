import './globals.css';
import type { Metadata, Viewport } from 'next';
import { Manrope } from 'next/font/google';
import { backendJson } from '@/lib/backend/server-api';
import { DataCache } from '@/components/data-cache';
import { ToastProvider } from '@/components/ui/toast';

export const metadata: Metadata = {
  title: 'StockDepth',
  description:
    'A multi-agent stock research platform for structured investment analysis.'
};

export const viewport: Viewport = {
  maximumScale: 1
};

const manrope = Manrope({ subsets: ['latin'] });

function serializeForClient<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

export default async function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  type SessionUser = {
    id?: number;
    inviteCode?: string | null;
    email?: string;
    name?: string | null;
    role?: string;
    status?: string;
  };
  const [publicUser, account] = await Promise.all([
    backendJson<SessionUser>('/api/user'),
    backendJson<{ analysisCredits?: number | null }>('/api/account')
  ]);

  return (
    <html
      lang="en"
      className={`bg-slate-50 dark:bg-slate-950 ${manrope.className}`}
    >
      <body className="min-h-[100dvh]">
        <ToastProvider>
          <DataCache key={publicUser?.id ?? 'anonymous'}
            fallback={{
                '/api/user': serializeForClient(publicUser),
                '/api/account': serializeForClient(account)
            }}
          >
            {children}
          </DataCache>
        </ToastProvider>
      </body>
    </html>
  );
}
