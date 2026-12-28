// Starts all five services in one terminal. Ctrl+C stops them all.
//   node start-all.js              uses the real VIES
//   node start-all.js --vies-test  uses the VIES test service, where the
//                                  VAT number of samples/invoice-vies-test.pdf is valid
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const SERVICES = ['data', 'adapter-vat', 'validation', 'adapter-extraction', 'orchestrator'];
const VIES_TEST_URL =
  'https://ec.europa.eu/taxation_customs/vies/rest-api/check-vat-test-service';
const root = import.meta.dirname;

const notInstalled = SERVICES.filter((name) => !existsSync(join(root, name, 'node_modules')));
if (notInstalled.length > 0) {
  console.error(`Run "npm install" first in: ${notInstalled.join(', ')}`);
  process.exit(1);
}

// The orchestrator needs an API key. The CLI reads it from the same .env file.
const envFile = join(root, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);
if (!process.env.API_KEY) {
  process.env.API_KEY = randomBytes(24).toString('hex');
  appendFileSync(envFile, `\nAPI_KEY=${process.env.API_KEY}\n`);
  console.log('Created a new API key in the .env file');
}

const env = { ...process.env };
delete env.PORT; // each service has its own default port
if (process.argv.includes('--vies-test')) env.VIES_URL = VIES_TEST_URL;

let stopping = false;
const children = [];
function stopAll(exitCode) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;
  for (const child of children) child.kill();
}

for (const name of SERVICES) {
  const child = spawn(process.execPath, ['src/index.js'], {
    cwd: join(root, name), env, stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);
  // Show which service each line comes from
  for (const stream of [child.stdout, child.stderr]) {
    createInterface({ input: stream }).on('line', (line) => console.log(`[${name}] ${line}`));
  }
  child.on('error', (err) => {
    console.error(`[${name}] ${err.message}`);
    stopAll(1);
  });
  child.on('exit', () => {
    if (!stopping) console.error(`[${name}] stopped, so the other services are stopped too`);
    stopAll(1);
  });
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));
