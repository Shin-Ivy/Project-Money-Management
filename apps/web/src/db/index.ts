import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

export type AppDatabase = NodePgDatabase<typeof schema>;

let poolInstance: Pool | null = null;
let dbInstance: AppDatabase | null = null;
let dbOverride: AppDatabase | null = null;

/**
 * Allows automated integration tests to inject a real in-memory PostgreSQL (PGlite) database.
 */
export function setDbOverride(override: AppDatabase | null): void {
  dbOverride = override;
}

export function getDb(): AppDatabase {
  if (dbOverride) {
    return dbOverride;
  }
  if (!dbInstance) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL environment variable is required');
    }
    const isLocal =
      connectionString.includes('localhost') || connectionString.includes('127.0.0.1');
    poolInstance = new Pool({
      connectionString,
      max: isLocal ? 10 : 5,
      idleTimeoutMillis: 20_000,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });
    dbInstance = drizzlePg(poolInstance, { schema });
  }
  return dbInstance;
}

export async function closeDbPool(): Promise<void> {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
    dbInstance = null;
  }
}

export { schema };