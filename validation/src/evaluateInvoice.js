import { rules } from './rules.js';

// Today's date on this machine, as YYYY-MM-DD
function localToday() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Runs every business rule and turns the problems found into one decision:
 *   'rejected' if any problem is an error,
 *   'review'   if there are only warnings (a person should look at it),
 *   'approved' if there are no problems.
 * @param {object} invoice
 * @param {object} [context]
 * @param {string} [context.vatStatus] The answer from adapter-vat, if any.
 * @param {string} [context.today] YYYY-MM-DD; tests set this to a fixed date.
 * @returns {{ decision: string, issues: { rule: string, severity: string, message: string }[] }}
 */
export function evaluateInvoice(invoice, { vatStatus, today = localToday() } = {}) {
  const issues = [];
  for (const { name, check } of rules) {
    for (const { severity = 'error', message } of check(invoice, { vatStatus, today })) {
      issues.push({ rule: name, severity, message });
    }
  }

  let decision = 'approved';
  if (issues.some((issue) => issue.severity === 'error')) decision = 'rejected';
  else if (issues.length > 0) decision = 'review';

  return { decision, issues };
}
