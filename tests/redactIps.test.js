import { describe, it, expect, jest, afterEach } from '@jest/globals';
import { redactIps } from '../utils/redactIps.js';
import logger from '../utils/logger.js';

afterEach(() => jest.restoreAllMocks());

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

describe('logger', () => {
  it('masks addresses on the console but keeps them in the log files', () => {
    const lines = [];
    for (const method of ['log', 'warn', 'error']) jest.spyOn(console, method).mockImplementation(line => lines.push(line));
    const file = jest.spyOn(logger, 'writeToFile').mockImplementation(() => {});

    logger.error('failed', { ip: '203.0.113.7' });
    logger.warn('honeypot', { ip: '203.0.113.7' });
    logger.info('request from 203.0.113.7');
    logger.auth('[AUTH] 401', null, '203.0.113.7');
    for (const severity of ['INFO', 'WARN', 'ERROR']) logger.authEvent('LOGIN_FAILED', { ip: '203.0.113.7' }, severity);

    expect(lines).toHaveLength(7);
    for (const line of lines) {
      expect(line).toContain('[IP]');
      expect(line).not.toContain('203.0.113.7');
    }
    for (const [, line] of file.mock.calls) expect(line).toContain('203.0.113.7');
    expect(file).toHaveBeenCalled();
  });
});
