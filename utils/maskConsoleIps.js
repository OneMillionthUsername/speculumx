/**
 * Masks IP addresses in everything the process prints.
 *
 * Side-effect module, imported first in server.js. The console ends up in the
 * Docker log, which can be limited by size but not by age, so no retention
 * period could be promised for addresses in it. Wrapping the streams instead of
 * the logger also covers direct console calls, stack traces and libraries.
 * The log files are written separately and keep the full address.
 */
import { redactIps } from './redactIps.js';

for (const stream of [process.stdout, process.stderr]) {
  const write = stream.write.bind(stream);
  stream.write = (chunk, ...args) => write(typeof chunk === 'string' ? redactIps(chunk) : chunk, ...args);
}
