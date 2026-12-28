// Storage interface: every database driver (sqlite.js, postgres.js, ...)
// must return an object with exactly these functions. Drivers only do
// database work; input is validated before it reaches them.
//
//   async saveInvoice(invoice)        -> number: the new invoice id.
//                                        Throws an error with code 'DUPLICATE'
//                                        if (issuer, invoiceNumber) already exists.
//   async getInvoiceById(id)          -> invoice object, or null if not found.
//   async findInvoice(issuer, number) -> invoice object, or null if not found.
//   close()                           -> closes the database connection.
//
// An invoice object looks like:
//   { id, issuer, vatNumber, invoiceNumber, issueDate, currency,
//     totalCents, lineItems: [...], decision, receivedAt }
// decision is 'approved', 'review', or null if it was not given.

import { createSqliteStorage } from './sqlite.js';

export function createStorage() {
  const driver = process.env.DB_DRIVER || 'sqlite';

  if (driver === 'sqlite') {
    return createSqliteStorage(process.env.DB_PATH || './invoices.db');
  }
  // Next week: if (driver === 'postgres') return createPostgresStorage(...)

  throw new Error(`Unknown DB_DRIVER: ${driver}`);
}