import './globals.css';
import type { Metadata } from 'next';
import { getAccountForUser, getPublicUser } from '@/lib/db/queries';
import { DataCache } from '@/components/data-cache';

export const metadata: Metadata = {
  title: 'StockDepth',
  description:
    'A multi-agent stock research platform for structured investment analysis.'
};

function serializeForClient<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

export default async function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  const [publicUser, account] = await Promise.all([
    getPublicUser(),
    getAccountForUser()
  ]);

  return (
    <html lang="en">
      <body className="min-h-[100dvh] bg-[#f5f5f7]">
        <DataCache key={publicUser?.id ?? 'anonymous'}
          fallback={{
              '/api/user': serializeForClient(publicUser),
              '/api/account': serializeForClient(account)
          }}
        >
          {children}
        </DataCache>
      </body>
    </html>
  );
}
