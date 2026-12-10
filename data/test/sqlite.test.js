import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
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

  it('validates dbPath and invoice inputs', async () => {
    assert.throws(() => createSqliteStorage(''), TypeError);
    assert.throws(() => createSqliteStorage(null), TypeError);

    const storage = createSqliteStorage(':memory:');
    try {
      await assert.rejects(() => storage.saveInvoice(null), TypeError);
      await assert.rejects(() => storage.saveInvoice({ issuer: '', invoiceNumber: '1' }), TypeError);
      await assert.rejects(() => storage.saveInvoice({ issuer: 'A', invoiceNumber: '  ' }), TypeError);
      await assert.rejects(
        () => storage.saveInvoice({ issuer: 'A', invoiceNumber: '1', totalCents: 12.5 }),
        TypeError
      );
      await assert.rejects(
        () => storage.saveInvoice({ issuer: 'A', invoiceNumber: '1', lineItems: 'bad' }),
        TypeError
      );
    } finally {
      storage.close();
    }
  });
});
