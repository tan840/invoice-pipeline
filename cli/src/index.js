import { run } from './run.js';

const { output, exitCode } = await run(process.argv.slice(2));
if (exitCode === 2) console.error(output);
else console.log(output);
process.exitCode = exitCode;
