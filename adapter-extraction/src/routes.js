import express, { Router } from 'express';
import { readPdfText } from './readPdfText.js';
import { toInvoice } from './toInvoice.js';

// Longer texts would not fit in the model's context (see modelClient.js)
const MAX_TEXT_LENGTH = 12000;

export function createRoutes(modelClient) {
  const router = Router();

  router.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'adapter-extraction' });
  });

  // Read an invoice: POST /extract with the PDF file itself as the body.
  // Fields that were not found are null; deciding if that is a problem is
  // the job of the validation service.
  const readPdfBody = express.raw({ type: 'application/pdf', limit: '10mb' });
  router.post('/extract', readPdfBody, async (req, res) => {
    if (!Buffer.isBuffer(req.body)) {
      return res.status(415).json({ error: 'Send a PDF file with Content-Type: application/pdf' });
    }

    let text;
    try {
      text = await readPdfText(req.body);
    } catch {
      return res.status(400).json({ error: 'The file is not a readable PDF' });
    }
    if (text.trim() === '') {
      return res.status(422).json({ error: 'The PDF contains no text; scanned invoices are not supported' });
    }
    if (text.length > MAX_TEXT_LENGTH) {
      return res.status(422).json({ error: 'The PDF contains too much text for one invoice' });
    }

    try {
      const fields = await modelClient.extractFields(text);
      res.json({ invoice: toInvoice(fields, text) });
    } catch (err) {
      if (err.code !== 'MODEL_FAILED') throw err;
      console.warn(err.message);
      res.status(503).json({ error: 'The extraction model is not available, try again later' });
    }
  });

  return router;
}
