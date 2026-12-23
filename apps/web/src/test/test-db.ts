import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { setDbOverride, type AppDatabase } from '@/db';
import * as schema from '@/db/schema';

export interface TestDbHandle {
  client: PGlite;
  db: AppDatabase;
  close: () => Promise<void>;
}

const MIGRATION_PATH = path.resolve(process.cwd(), 'drizzle/0000_initial_ledger.sql');

export async function setupTestDb(): Promise<TestDbHandle> {
  process.env.JWT_SECRET = 'test-jwt-secret-at-least-32-chars-long-0001';
  const client = new PGlite();
  const sqlText = readFileSync(MIGRATION_PATH, 'utf8');
  await client.exec(sqlText);

  const db = drizzle(client, { schema }) as unknown as AppDatabase;
  setDbOverride(db);

  return {
    client,
    db,
    close: async () => {
      setDbOverride(null);
      await client.close();
    },
  };
}
