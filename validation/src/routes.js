import { Router } from 'express';
import { evaluateInvoice } from './evaluateInvoice.js';

const VAT_STATUSES = ['valid', 'invalid', 'unavailable'];

export function createRoutes() {
  const router = Router();

  router.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'validation' });
  });

  // Apply the business rules: POST /validate with { invoice, vatStatus }
  // vatStatus is the answer from adapter-vat; leave it out if there was no check.
  // A rejected invoice is still a successful request, so it is answered with 200.
  router.post('/validate', (req, res) => {
    const { invoice, vatStatus } = req.body ?? {};
    if (invoice === null || typeof invoice !== 'object' || Array.isArray(invoice)) {
      return res.status(400).json({ error: 'invoice is required and must be a JSON object' });
    }
    if (vatStatus !== undefined && vatStatus !== null && !VAT_STATUSES.includes(vatStatus)) {
      return res.status(400).json({ error: `vatStatus must be one of: ${VAT_STATUSES.join(', ')}` });
    }
    res.json(evaluateInvoice(invoice, { vatStatus }));
  });

  return router;
}
