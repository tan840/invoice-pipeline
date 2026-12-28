/**
 * Runs one invoice through the pipeline: extract, check VAT, validate, store.
 * Rejected invoices are not stored.
 * @param {Uint8Array} pdf
 * @param services An object implementing the interface in services.js.
 * @returns {Promise<{ decision: string, issues: object[], vatStatus: string | null,
 *   id: number | null, duplicate: boolean, invoice: object }>}
 *   id is the id in the data service, or null if the invoice was not stored.
 */
export async function processInvoice(pdf, services) {
  const invoice = await services.extract(pdf);

  // Without a VAT number there is nothing to check; validation reports it as missing
  const vatStatus = invoice.vatNumber ? await services.checkVat(invoice.vatNumber) : null;

  const { decision, issues } = await services.validate(invoice, vatStatus);

  let id = null;
  let duplicate = false;
  if (decision !== 'rejected') {
    id = await services.store({ ...invoice, decision });
    duplicate = id === null;
  }
  return { decision, issues, vatStatus, id, duplicate, invoice };
}
