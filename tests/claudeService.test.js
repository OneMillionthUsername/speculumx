/** @jest-environment node */
import http from 'node:http';
import Anthropic from '@anthropic-ai/sdk';
import { describe, it, expect, jest, beforeAll, afterAll, beforeEach } from '@jest/globals';

const logger = { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() };
jest.unstable_mockModule('../utils/logger.js', () => ({ default: logger }));
jest.unstable_mockModule('../config/config.js', () => ({ ANTHROPIC_API_KEY: '' }));
const { createClaudeClient, generateWithClaude } = await import('../services/claudeService.js');

// The real SDK against a local server, so the test sees what would go over the wire
describe('claudeService', () => {
  let server;
  let client;
  let requests;
  let answers;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      let raw = '';
      req.on('data', chunk => { raw += chunk; });
      req.on('end', () => {
        requests.push({ url: req.url, headers: req.headers, body: JSON.parse(raw) });
        const { status = 200, body } = answers.shift();
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(body));
      });
    });
    await new Promise(resolve => { server.listen(0, '127.0.0.1', resolve); });
    client = new Anthropic({ apiKey: 'test-key', baseURL: `http://127.0.0.1:${server.address().port}`, maxRetries: 0 });
  });
  afterAll(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  beforeEach(() => { requests = []; answers = []; logger.info.mockClear(); });

  const message = (over = {}) => ({
    id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-6', stop_reason: 'end_turn',
    content: [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: 'Hallo ' }, { type: 'text', text: 'Welt' }],
    usage: { input_tokens: 12, output_tokens: 34 }, ...over,
  });

  it('sends the documented request and joins the text blocks without the thinking', async () => {
    answers.push({ body: message() });
    const result = await generateWithClaude(client, { prompt: 'Text', system: 'Du bist Lektor.', timeoutMs: 5000 });

    expect(result).toEqual({ text: 'Hallo Welt', model: 'claude-opus-5-6' });
    const [{ url, headers, body }] = requests;
    expect(url).toMatch(/^\/v1\/messages/);
    expect(headers.authorization).toBe('Bearer test-key');
    expect(headers['anthropic-beta']).toBe('server-side-fallback-2026-07-01');
    expect(body).toEqual({
      model: 'claude-opus-5-6', max_tokens: 16000, system: 'Du bist Lektor.',
      messages: [{ role: 'user', content: 'Text' }], output_config: { effort: 'low' }, fallbacks: 'default',
    });
    expect(logger.info).toHaveBeenCalledWith(expect.stringMatching(/claude-opus-5-6 answered in [\d.]+ s \(input 12, output 34 tokens\)/));
  });

  it('leaves the system prompt out when there is none', async () => {
    answers.push({ body: message() });
    await generateWithClaude(client, { prompt: 'Text' });
    expect(requests[0].body).not.toHaveProperty('system');
  });

  it.each([
    ['a refusal', { stop_reason: 'refusal', stop_details: { type: 'refusal', category: 'cyber' }, content: [] }, /refusal, cyber/],
    ['a cut-off answer', { stop_reason: 'max_tokens' }, /max_tokens/],
    ['an empty answer', { content: [] }, /no text/],
  ])('rejects %s', async (_name, over, expected) => {
    answers.push({ body: message(over) });
    await expect(generateWithClaude(client, { prompt: 'Text' })).rejects.toThrow(expected);
  });

  it('keeps the status of an API error', async () => {
    answers.push({ status: 401, body: { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } } });
    await expect(generateWithClaude(client, { prompt: 'Text' })).rejects.toMatchObject({ status: 401 });
  });

  it('creates no client without a key', () => {
    expect(createClaudeClient()).toBeNull();
  });
});
