import { describe, it, expect } from '@jest/globals';
import { spawnSync } from 'child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { redactIps } from '../utils/redactIps.js';

describe('redactIps', () => {
  it.each([
    ['from 203.0.113.7, done', 'from [IP], done'],
    ['{"ip":"203.0.113.7"}', '{"ip":"[IP]"}'],
    ['203.0.113.7:51234', '[IP]:51234'],
    ['ip="2001:db8::1"', 'ip="[IP]"'],
    ['ip:2001:db8:0:0:0:0:0:1.', 'ip:[IP].'],
    ['::ffff:203.0.113.7', '[IP]'],
    ['"x-forwarded-for":"203.0.113.7, 198.51.100.2"', '"x-forwarded-for":"[IP], [IP]"'],
  ])('masks %s', (input, expected) => {
    expect(redactIps(input)).toBe(expected);
  });

  it.each([
    '[2026-12-24T11:45:06.852Z] [INFO] Theme: boxes',
    'host 127.0.0.1 and ::1',
    'version 1.2.3',
    'Error at file:///app/server.js:12:34',
  ])('leaves %s untouched', (input) => {
    expect(redactIps(input)).toBe(input);
  });
});

describe('process output', () => {
  it('masks addresses from the logger, direct console calls and stack traces, but not in the log files', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mask-ips-'));
    const script = `
      await import('./utils/maskConsoleIps.js');
      const { default: logger } = await import('./utils/logger.js');
      logger.authEvent('LOGIN_FAILED', { ip: '203.0.113.7' }, 'WARN');
      logger.error('failed', { ip: '203.0.113.7' });
      console.log({ ip: '203.0.113.7' });
      console.error('Error:', new Error('refused 2001:db8::1'));
      await logger.close();`;
    try {
      const { status, stdout, stderr } = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
        cwd: join(import.meta.dirname, '..'),
        env: { ...process.env, NODE_OPTIONS: '', LOG_DIR: dir, LOG_MODES: 'error,application,auth' },
        encoding: 'utf8',
      });
      expect(status).toBe(0);
      const output = stdout + stderr;
      expect(output.match(/\[IP\]/g)).toHaveLength(4);
      expect(output).toContain('Error: refused [IP]');
      expect(output).not.toMatch(/203\.0\.113\.7|2001:db8/);

      const files = readdirSync(dir);
      // The clean-up job on the server matches exactly this naming scheme
      expect(files).toHaveLength(3);
      for (const file of files) expect(file).toMatch(/^(app|auth|error)-\d{4}-\d{2}-\d{2}\.log$/);
      const app = files.find(file => file.startsWith('app-'));
      expect(readFileSync(join(dir, app), 'utf8').match(/203\.0\.113\.7/g)).toHaveLength(2);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
