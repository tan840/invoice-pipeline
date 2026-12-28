// All input checks for an invoice live here, in one place.
// Database drivers can then assume the data they receive is already valid.

// A field counts as "present" unless it is missing or null.
function isPresent(value) {
  return value !== undefined && value !== null;
}

/**
 * Checks an invoice coming from a client.
 * @param {unknown} inv The parsed request body.
 * @returns {string[]} Error messages; an empty array means the invoice is valid.
 */
export function validateInvoice(inv) {
  if (inv === null || typeof inv !== 'object' || Array.isArray(inv)) {
    return ['request body must be a JSON object'];
  }

  const errors = [];

  for (const field of ['issuer', 'invoiceNumber']) {
    if (typeof inv[field] !== 'string' || inv[field].trim() === '') {
      errors.push(`${field} is required and must be a non-empty string`);
    }
  }

  for (const field of ['vatNumber', 'issueDate', 'currency']) {
    if (isPresent(inv[field]) && typeof inv[field] !== 'string') {
      errors.push(`${field} must be a string`);
    }
  }

  if (isPresent(inv.totalCents) && !Number.isInteger(inv.totalCents)) {
    errors.push('totalCents must be an integer (amount in cents)');
  }

  if (isPresent(inv.lineItems) && !Array.isArray(inv.lineItems)) {
    errors.push('lineItems must be an array');
  }

  // Rejected invoices are not stored, so 'rejected' is not accepted here
  if (isPresent(inv.decision) && !['approved', 'review'].includes(inv.decision)) {
    errors.push("decision must be 'approved' or 'review'");
  }

  return errors;
}
