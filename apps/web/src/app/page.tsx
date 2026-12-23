import { transactionQuerySchema } from '@cash-journal/shared';
import { redirect } from 'next/navigation';
import { SpreadsheetWorkspace } from '@/components/spreadsheet-workspace';
import { getServerSession } from '@/lib/auth';
import { listUserCategories, queryLedger } from '@/lib/ledger';

export const dynamic = 'force-dynamic';

export default async function LedgerPage() {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  const defaultQuery = transactionQuerySchema.parse({});
  const [initialLedger, categories] = await Promise.all([
    queryLedger(session.userId, defaultQuery),
    listUserCategories(session.userId),
  ]);

  return (
    <SpreadsheetWorkspace
      userEmail={session.email}
      initialLedger={initialLedger}
      categories={categories}
    />
  );
}
