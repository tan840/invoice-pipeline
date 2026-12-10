import { Router } from 'express';

export function createRoutes(storage) {
  const router = Router();

  router.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'data' });
  });

  // Store a new invoice
  router.post('/invoices', async (req, res) => {
    const invoice = req.body;
    if (!invoice.issuer || !invoice.invoiceNumber) {
      return res.status(400).json({ error: 'issuer and invoiceNumber are required' });
    }
    try {
      const id = await storage.saveInvoice(invoice);
      res.status(201).json({ id });
    } catch (err) {
      if (err.code === 'DUPLICATE') {
        return res.status(409).json({ error: err.message });
      }
      console.error(err);
      res.status(500).json({ error: 'Internal error' });
    }
  });

  // Find by issuer and number: GET /invoices?issuer=ACME&number=2026-0042
  router.get('/invoices', async (req, res) => {
    const { issuer, number } = req.query;
    if (!issuer || !number) {
      return res.status(400).json({ error: 'issuer and number query parameters are required' });
    }
    const invoice = await storage.findInvoice(issuer, number);
    res.json({ found: invoice !== null, invoice });
  });

  // Get one invoice by id: GET /invoices/1
  router.get('/invoices/:id', async (req, res) => {
    const invoice = await storage.getInvoiceById(Number(req.params.id));
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }
    res.json(invoice);
  });

  return router;
}