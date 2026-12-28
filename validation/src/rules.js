// All business rules live here. To add one, add an entry to the list.
//
// check(invoice, { vatStatus, today }) returns a list of problems:
//   { message, severity }  severity is 'error' (the default) or 'warning'.
// An empty list means the rule passed. A missing field is reported only by
// 'required-fields'; the other rules skip fields that are missing.

const REQUIRED_FIELDS = [
  'issuer', 'vatNumber', 'invoiceNumber', 'issueDate', 'currency', 'totalCents', 'lineItems',
];
const CURRENCIES = new Set(Intl.supportedValuesOf('currency'));

function isMissing(value) {
  return value === undefined || value === null
    || (typeof value === 'string' && value.trim() === '')
    || (Array.isArray(value) && value.length === 0);
}

// True for a real calendar date written as YYYY-MM-DD (so not 2026-02-30)
function isRealDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function isValidLine(line) {
  return Number.isFinite(line?.quantity) && line.quantity > 0
    && Number.isInteger(line.unitPriceCents);
}

export const rules = [
  {
    name: 'required-fields',
    check: (invoice) => REQUIRED_FIELDS
      .filter((field) => isMissing(invoice[field]))
      .map((field) => ({ message: `${field} is missing` })),
  },
  {
    name: 'issue-date',
    check({ issueDate }, { today }) {
      if (isMissing(issueDate)) return [];
      if (!isRealDate(issueDate)) {
        return [{ message: 'issueDate must be a real date written as YYYY-MM-DD' }];
      }
      // Dates in this format sort correctly as text
      return issueDate > today ? [{ message: 'issueDate is in the future' }] : [];
    },
  },
  {
    name: 'currency',
    check({ currency }) {
      if (isMissing(currency) || CURRENCIES.has(currency)) return [];
      return [{ message: 'currency must be an ISO 4217 code, e.g. EUR' }];
    },
  },
  {
    name: 'positive-total',
    check({ totalCents }) {
      if (isMissing(totalCents) || (Number.isInteger(totalCents) && totalCents > 0)) return [];
      return [{ message: 'totalCents must be a whole number above 0' }];
    },
  },
  {
    name: 'line-items',
    check({ lineItems }) {
      if (isMissing(lineItems)) return [];
      if (!Array.isArray(lineItems)) return [{ message: 'lineItems must be a list' }];
      return lineItems.flatMap((line, i) => (isValidLine(line) ? [] : [{
        message: `line item ${i + 1} needs a quantity above 0 and a whole number unitPriceCents`,
      }]));
    },
  },
  {
    name: 'total-matches-lines',
    check({ lineItems, totalCents }) {
      // Other rules already report a bad total or bad lines
      if (!Number.isInteger(totalCents) || !Array.isArray(lineItems)) return [];
      if (lineItems.length === 0 || !lineItems.every(isValidLine)) return [];

      // Each line is rounded to whole cents, since a quantity can be 1.5
      const sum = lineItems.reduce(
        (total, line) => total + Math.round(line.quantity * line.unitPriceCents), 0
      );
      if (sum === totalCents) return [];
      return [{ message: `line items add up to ${sum} cents, but totalCents is ${totalCents}` }];
    },
  },
  {
    name: 'vat-number',
    check({ vatNumber }, { vatStatus }) {
      if (isMissing(vatNumber) || vatStatus === 'valid') return [];
      if (vatStatus === 'invalid') return [{ message: 'VIES says the VAT number is not valid' }];
      // No answer from VIES is not the supplier's fault, so ask a person to look
      return [{ severity: 'warning', message: 'the VAT number could not be checked' }];
    },
  },
];
