import { createSqliteStorage } from './sqlite.js';

export function createStorage() {
  const driver = process.env.DB_DRIVER || 'sqlite';

  if (driver === 'sqlite') {
    return createSqliteStorage(process.env.DB_PATH || './invoices.db');
  }
  // Next week: if (driver === 'postgres') return createPostgresStorage(...)

  throw new Error(`Unknown DB_DRIVER: ${driver}`);
}