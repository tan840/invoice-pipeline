import { readFile } from 'node:fs/promises';
import { formatResult } from './formatResult.js';

const USAGE = 'Usage: node cli <invoice.pdf>';
// Longer than the orchestrator may need, since the model can take 2 minutes
const TIMEOUT_MS = 180000;

/**
 * Sends one PDF to the orchestrator.
 * @param {string[]} args The command line arguments.
 * @param {object} [options]
 * @param {string} [options.url] Address of the orchestrator.
 * @returns {Promise<{ output: string, exitCode: number }>}
 *   exitCode is 0 if the invoice was stored, 1 if it was rejected or already
 *   stored before, and 2 if it could not be processed.
 */
export async function run(args, {
  url = process.env.ORCHESTRATOR_URL || 'http://localhost:3005',
} = {}) {
  const failed = (output) => ({ output, exitCode: 2 });
  if (args.length !== 1 || args[0].startsWith('-')) return failed(USAGE);

  let pdf;
  try {
    pdf = await readFile(args[0]);
  } catch (err) {
    return failed(`Cannot read ${args[0]}: ${err.code}`);
  }

  let status;
  let reply;
  try {
    const res = await fetch(`${url}/process`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/pdf' },
      body: pdf,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    status = res.status;
    reply = await res.json();
  } catch (err) {
    if (err.name === 'TimeoutError') return failed('The orchestrator took too long to answer.');
    return failed(`No usable answer from the orchestrator at ${url}. Start the services with: npm start`);
  }

  // 201 stored, 200 rejected, 409 already stored; the rest are errors
  if (![200, 201, 409].includes(status) || !reply?.invoice) {
    return failed(`Not processed: ${reply?.error ?? `HTTP ${status}`}`);
  }
  return { output: formatResult(reply), exitCode: status === 201 ? 0 : 1 };
}
