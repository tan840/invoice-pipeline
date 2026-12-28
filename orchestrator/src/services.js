// Services interface: the real one below and the fakes used in tests must
// both return an object with exactly these functions. This is the only file
// that knows the addresses and replies of the other services.
//
//   async extract(pdf)                  -> invoice object.
//                                          Throws an error with code 'FILE_REFUSED' and
//                                          a status if the file itself is the problem.
//   async checkVat(vatNumber)           -> 'valid' | 'invalid' | 'unavailable'.
//                                          Never throws: an invoice can go on without it.
//   async validate(invoice, vatStatus)  -> { decision, issues }.
//   async store(invoice)                -> number: the new id, or null if the invoice
//                                          was already stored.
//
// extract, validate and store throw an error with code 'SERVICE_FAILED' if the
// service is down, too slow, or gives a reply we do not expect.

function serviceFailed(service, reason) {
  const err = new Error(`${service} failed: ${reason}`);
  err.code = 'SERVICE_FAILED';
  err.service = service;
  return err;
}

// Each limit is longer than the time the service itself may wait
const EXTRACTION_TIMEOUT_MS = 130000; // the extraction model gets 120 seconds
const TIMEOUT_MS = 10000; // the VAT adapter waits 5 seconds for VIES

export function createServices({
  extractionUrl = process.env.EXTRACTION_URL || 'http://localhost:3004',
  vatUrl = process.env.VAT_URL || 'http://localhost:3002',
  validationUrl = process.env.VALIDATION_URL || 'http://localhost:3003',
  dataUrl = process.env.DATA_URL || 'http://localhost:3001',
  extractionTimeoutMs = EXTRACTION_TIMEOUT_MS,
  timeoutMs = TIMEOUT_MS,
} = {}) {
  // Sends a request and returns the status and the JSON reply
  async function call(service, url, { type, body, timeout = timeoutMs } = {}) {
    try {
      const res = await fetch(url, {
        method: body === undefined ? 'GET' : 'POST',
        headers: type ? { 'Content-Type': type } : {},
        body,
        signal: AbortSignal.timeout(timeout),
      });
      return { status: res.status, reply: await res.json() };
    } catch (err) {
      throw serviceFailed(service, err.message);
    }
  }
  function postJson(service, url, data) {
    return call(service, url, { type: 'application/json', body: JSON.stringify(data) });
  }

  return {
    async extract(pdf) {
      const { status, reply } = await call('extraction', `${extractionUrl}/extract`, {
        type: 'application/pdf',
        body: pdf,
        timeout: extractionTimeoutMs,
      });
      if (status === 200 && reply?.invoice) return reply.invoice;
      // 400: not a readable PDF, 413: too large, 422: no usable text
      if ([400, 413, 422].includes(status)) {
        const err = new Error(reply?.error ?? 'The file was refused');
        err.code = 'FILE_REFUSED';
        err.status = status;
        throw err;
      }
      throw serviceFailed('extraction', `HTTP ${status}`);
    },

    async checkVat(vatNumber) {
      try {
        const { status, reply } = await call(
          'VAT', `${vatUrl}/vat/${encodeURIComponent(vatNumber)}`
        );
        if (status === 400) return 'invalid'; // not written like a VAT number
        if (status === 200 && ['valid', 'invalid'].includes(reply?.status)) return reply.status;
        return 'unavailable';
      } catch (err) {
        console.warn(err.message);
        return 'unavailable';
      }
    },

    async validate(invoice, vatStatus) {
      const { status, reply } = await postJson(
        'validation', `${validationUrl}/validate`, { invoice, vatStatus }
      );
      if (status === 200 && ['approved', 'review', 'rejected'].includes(reply?.decision)) {
        return { decision: reply.decision, issues: reply.issues };
      }
      throw serviceFailed('validation', `HTTP ${status}`);
    },

    async store(invoice) {
      const { status, reply } = await postJson('data', `${dataUrl}/invoices`, invoice);
      if (status === 201 && Number.isInteger(reply?.id)) return reply.id;
      if (status === 409) return null;
      throw serviceFailed('data', `HTTP ${status} ${JSON.stringify(reply)}`);
    },
  };
}
