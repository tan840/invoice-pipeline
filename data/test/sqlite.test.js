import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import Database from 'better-sqlite3';
import { createSqliteStorage } from '../src/storage/sqlite.js';

describe('createSqliteStorage', () => {
  it('saves, retrieves by id, and finds an invoice', async () => {
    const storage = createSqliteStorage(':memory:');
    try {
      const id = await storage.saveInvoice({
        issuer: 'Acme Corp',
        vatNumber: 'DE123456789',
        invoiceNumber: 'INV-2026-001',
        issueDate: '2026-12-01',
        currency: 'EUR',
        totalCents: 12500,
        lineItems: [{ description: 'Consulting', amountCents: 12500 }],
      });

      assert.equal(id, 1);

      const byId = await storage.getInvoiceById(id);
      assert.equal(byId.id, 1);
      assert.equal(byId.issuer, 'Acme Corp');
      assert.equal(byId.vatNumber, 'DE123456789');
      assert.equal(byId.invoiceNumber, 'INV-2026-001');
      assert.equal(byId.issueDate, '2026-12-01');
      assert.equal(byId.currency, 'EUR');
      assert.equal(byId.totalCents, 12500);
      assert.deepEqual(byId.lineItems, [{ description: 'Consulting', amountCents: 12500 }]);
      assert.ok(typeof byId.receivedAt === 'string');

      const found = await storage.findInvoice('Acme Corp', 'INV-2026-001');
      assert.deepEqual(found, byId);
    } finally {
      storage.close();
    }
  });

  it('returns null when an invoice does not exist', async () => {
    const storage = createSqliteStorage(':memory:');
    try {
      assert.equal(await storage.getInvoiceById(42), null);
      assert.equal(await storage.findInvoice('Missing', 'NOPE-1'), null);
    } finally {
      storage.close();
    }
  });

  it('translates duplicate (issuer, invoiceNumber) errors to code DUPLICATE', async () => {
    const storage = createSqliteStorage(':memory:');
    try {
      await storage.saveInvoice({ issuer: 'Acme', invoiceNumber: 'INV-1' });
      await assert.rejects(
        () => storage.saveInvoice({ issuer: 'Acme', invoiceNumber: 'INV-1' }),
        (err) => err.code === 'DUPLICATE'
      );
    } finally {
      storage.close();
    }
  });

  it('creates missing parent directories for file-backed databases', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'invoice-pipeline-test-'));
    const dbPath = join(baseDir, 'nested', 'dir', 'invoices.db');
    const storage = createSqliteStorage(dbPath);
    try {
      const id = await storage.saveInvoice({ issuer: 'NestedCo', invoiceNumber: 'N-1' });
      const loaded = await storage.getInvoiceById(id);
      assert.equal(loaded.issuer, 'NestedCo');
    } finally {
      storage.close();
      rmSync(baseDir, { recursive: true, force: true });
    }
  });

  it('stores the decision, or null if there is none', async () => {
    const storage = createSqliteStorage(':memory:');
    try {
      const first = await storage.saveInvoice({ issuer: 'A', invoiceNumber: '1', decision: 'review' });
      const second = await storage.saveInvoice({ issuer: 'A', invoiceNumber: '2' });
      assert.equal((await storage.getInvoiceById(first)).decision, 'review');
      assert.equal((await storage.getInvoiceById(second)).decision, null);
    } finally {
      storage.close();
    }
  });

  it('adds the decision column to an older database and keeps its invoices', async () => {
    const baseDir = mkdtempSync(join(tmpdir(), 'invoice-pipeline-test-'));
    const dbPath = join(baseDir, 'old.db');
    const old = new Database(dbPath);
    old.exec(`
      CREATE TABLE invoices (
        id INTEGER PRIMARY KEY AUTOINCREMENT, issuer TEXT NOT NULL, vat_number TEXT,
        invoice_number TEXT NOT NULL, issue_date TEXT, currency TEXT, total_cents INTEGER,
        line_items_json TEXT, received_at TEXT NOT NULL, UNIQUE (issuer, invoice_number)
      );
      INSERT INTO invoices (issuer, invoice_number, received_at) VALUES ('Old Co', 'O-1', '2026-12-10');
    `);
    old.close();

    const storage = createSqliteStorage(dbPath);
    try {
      const invoice = await storage.findInvoice('Old Co', 'O-1');
      assert.equal(invoice.decision, null);
      const id = await storage.saveInvoice({ issuer: 'New Co', invoiceNumber: 'N-1', decision: 'approved' });
      assert.equal((await storage.getInvoiceById(id)).decision, 'approved');
    } finally {
      storage.close();
      rmSync(baseDir, { recursive: true, force: true });
    }
  });

  // Invoice input checks now live in validateInvoice (see validateInvoice.test.js).
  it('rejects an empty or missing dbPath', () => {
    assert.throws(() => createSqliteStorage(''), TypeError);
    assert.throws(() => createSqliteStorage(null), TypeError);
  });
});
