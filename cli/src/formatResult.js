// The text comes from a PDF, so remove characters that could control the terminal
function clean(value) {
  if (value === null || value === undefined) return '(not found)';
  return String(value).replace(/\p{Cc}/gu, ' ');
}

function money(cents, currency) {
  if (!Number.isInteger(cents)) return '(not found)';
  return `${(cents / 100).toFixed(2)} ${currency ? clean(currency) : ''}`.trim();
}

/** Turns the reply of the orchestrator into text for the terminal. */
export function formatResult({ decision, issues, vatStatus, id, duplicate, invoice }) {
  let outcome = `${decision.toUpperCase()}, not stored`;
  if (duplicate) outcome = 'DUPLICATE, this invoice was already stored';
  else if (id !== null) outcome = `${decision.toUpperCase()}, stored with id ${id}`;

  const lines = [
    outcome,
    '',
    `Issuer:      ${clean(invoice.issuer)}`,
    `VAT number:  ${clean(invoice.vatNumber)} (${vatStatus ?? 'not checked'})`,
    `Invoice:     ${clean(invoice.invoiceNumber)}`,
    `Issue date:  ${clean(invoice.issueDate)}`,
    `Total:       ${money(invoice.totalCents, invoice.currency)}`,
    '',
    'Line items:',
    ...invoice.lineItems.map((line) =>
      `  ${clean(line.quantity)} x ${clean(line.description)}, ${money(line.unitPriceCents, invoice.currency)} each`),
  ];
  if (invoice.lineItems.length === 0) lines.push('  (none found)');
  if (issues.length > 0) {
    lines.push('', 'Problems:', ...issues.map((issue) => `  ${issue.severity}: ${clean(issue.message)}`));
  }
  return lines.join('\n');
}
