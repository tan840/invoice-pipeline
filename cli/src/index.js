import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { run } from './run.js';

// The API key is in the .env file of the main folder
const envFile = join(import.meta.dirname, '..', '..', '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const { output, exitCode } = await run(process.argv.slice(2));
if (exitCode === 2) console.error(output);
else console.log(output);
process.exitCode = exitCode;
