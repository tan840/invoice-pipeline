import express, { Router } from 'express';
import { processInvoice } from './processInvoice.js';

export function createRoutes(services, checkApiKey) {
  const router = Router();

  router.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'orchestrator' });
  });

  // Process an invoice: POST /process with the PDF file itself as the body.
  // The key is checked first, so nobody can upload files without it.
  //   201 stored, 200 rejected (so not stored), 409 already stored before
  const readPdfBody = express.raw({ type: 'application/pdf', limit: '10mb' });
  router.post('/process', checkApiKey, readPdfBody, async (req, res) => {
    if (!Buffer.isBuffer(req.body)) {
      return res.status(415).json({ error: 'Send a PDF file with Content-Type: application/pdf' });
    }
    try {
      const result = await processInvoice(req.body, services);
      if (result.duplicate) {
        return res.status(409).json({ error: 'Invoice already exists', ...result });
      }
      res.status(result.id === null ? 200 : 201).json(result);
    } catch (err) {
      if (err.code === 'FILE_REFUSED') {
        return res.status(err.status).json({ error: err.message });
      }
      if (err.code === 'SERVICE_FAILED') {
        console.warn(err.message);
        return res.status(503).json({ error: `The ${err.service} service is not available, try again later` });
      }
      throw err;
    }
  });

  return router;
}
