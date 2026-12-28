import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';

/**
 * Creates a SQLite-backed invoice storage instance.
 * @param {string} dbPath Path to the SQLite database file or ':memory:'.
 */
export function createSqliteStorage(dbPath) {
  if (typeof dbPath !== 'string' || !dbPath.trim()) {
    throw new TypeError('dbPath must be a non-empty string');
  }

  if (dbPath !== ':memory:' && !dbPath.startsWith('file:')) {
    mkdirSync(dirname(dbPath), { recursive: true });
  }

  const db = new Database(dbPath);
  db.pragma('busy_timeout = 5000');
  if (dbPath !== ':memory:') {
    db.pragma('journal_mode = WAL');
  }

  // Create the table the first time the service starts
  db.exec(`
    CREATE TABLE IF NOT EXISTS invoices (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      issuer          TEXT NOT NULL,
      vat_number      TEXT,
      invoice_number  TEXT NOT NULL,
      issue_date      TEXT,
      currency        TEXT,
      total_cents     INTEGER,
      line_items_json TEXT,
      decision        TEXT,
      received_at     TEXT NOT NULL,
      UNIQUE (issuer, invoice_number)
    )
  `);

  // Databases created before the decision column existed do not have it yet
  const columns = db.pragma('table_info(invoices)').map((column) => column.name);
  if (!columns.includes('decision')) {
    db.exec('ALTER TABLE invoices ADD COLUMN decision TEXT');
  }

  const insertStmt = db.prepare(`
    INSERT INTO invoices
      (issuer, vat_number, invoice_number, issue_date, currency,
       total_cents, line_items_json, decision, received_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const getByIdStmt = db.prepare('SELECT * FROM invoices WHERE id = ?');
  const findStmt = db.prepare(
    'SELECT * FROM invoices WHERE issuer = ? AND invoice_number = ?'
  );

  // Turn a database row (snake_case) into a JavaScript object (camelCase)
  function toInvoice(row) {
    if (!row) return null;
    return {
      id: row.id,
      issuer: row.issuer,
      vatNumber: row.vat_number,
      invoiceNumber: row.invoice_number,
      issueDate: row.issue_date,
      currency: row.currency,
      totalCents: row.total_cents,
      lineItems: JSON.parse(row.line_items_json || '[]'),
      decision: row.decision,
      receivedAt: row.received_at,
    };
  }

  return {
    // Expects an invoice already checked by validateInvoice (in the routes).
    async saveInvoice(invoice) {
      try {
        const result = insertStmt.run(
          invoice.issuer,
          invoice.vatNumber ?? null,
          invoice.invoiceNumber,
          invoice.issueDate ?? null,
          invoice.currency ?? null,
          invoice.totalCents ?? null,
          JSON.stringify(invoice.lineItems ?? []),
          invoice.decision ?? null,
          new Date().toISOString()
        );
        return Number(result.lastInsertRowid);
      } catch (err) {
        // Translate a SQLite-specific error into a neutral one
        if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
          const e = new Error('Invoice already exists');
          e.code = 'DUPLICATE';
          throw e;
        }
        throw err;
      }
    },

    async getInvoiceById(id) {
      const row = getByIdStmt.get(id);
      return toInvoice(row);
    },

    async findInvoice(issuer, invoiceNumber) {
      const row = findStmt.get(issuer, invoiceNumber);
      return toInvoice(row);
    },

    close() {
      db.close();
    },
  };
}
