import { Router } from 'express';
import { parseVatNumber } from './parseVatNumber.js';

export function createRoutes(viesClient) {
  const router = Router();

  router.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'adapter-vat' });
  });

  // Check a VAT number: GET /vat/DE123456789
  // status is 'valid', 'invalid' or 'unavailable' (VIES gave no answer, try later)
  router.get('/vat/:vatNumber', async (req, res) => {
    const parsed = parseVatNumber(req.params.vatNumber);
    if (!parsed) {
      return res.status(400).json({
        error: 'VAT number must be an EU country code followed by 2 to 12 characters, e.g. DE123456789',
      });
    }
    const { countryCode, number } = parsed;
    const status = await viesClient.checkVat(countryCode, number);
    res.json({ vatNumber: countryCode + number, status });
  });

  return router;
}
