/** @jest-environment node */
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import express from 'express';

const passThrough = (req, res, next) => next();
// Even with a key for Claude the assistant has to stay with Gemini, which is free
jest.unstable_mockModule('../config/config.js', () => ({ IS_PRODUCTION: false, ANTHROPIC_API_KEY: 'paid', GEMINI_API_KEY: 'test-gemini-key' }));
const requireAdmin = jest.fn(passThrough);
jest.unstable_mockModule('../middleware/authMiddleware.js', () => ({
  authenticateToken: passThrough,
  requireAdmin: (req, res, next) => requireAdmin(req, res, next),
}));
jest.unstable_mockModule('../utils/csrf.js', () => ({ default: passThrough }));
jest.unstable_mockModule('../utils/logger.js', () => ({
  default: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
}));
const generateContent = jest.fn();
jest.unstable_mockModule('@google/genai', () => ({ GoogleGenAI: class { models = { generateContent }; } }));

const { default: aiRouter } = await import('../routes/aiRoutes.js');
const { MAX_REWRITE_LENGTH } = await import('../services/editorAssistantService.js');
const request = (await import('supertest')).default;

const app = express();
app.use(express.json({ limit: '2mb' }));
app.use('/api/ai', aiRouter);
const post = body => request(app).post('/api/ai/assist').send(body);
const ask = (text, rest = {}) => post({ messages: [{ role: 'user', text }], ...rest });
const answers = value => generateContent.mockResolvedValue({ text: typeof value === 'string' ? value : JSON.stringify(value) });

beforeEach(() => {
  generateContent.mockReset();
  requireAdmin.mockImplementation(passThrough);
});

describe('POST /api/ai/assist', () => {
  it('gives the model the post, the marked passage and the conversation', async () => {
    answers({ answer: 'Gekürzt.', html: '<p>Kurz.</p>', place: 'replace' });
    const res = await post({
      title: 'Die Stoa', tags: 'Ethik', html: '<p>Lang.</p>', selection: 'Lang.',
      messages: [{ role: 'user', text: 'Hallo' }, { role: 'ai', text: 'Ja?' }, { role: 'user', text: 'Mach das kürzer' }],
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ answer: 'Gekürzt.', titles: [], tags: [], html: '<p>Kurz.</p>', place: 'replace' });
    const { contents } = generateContent.mock.calls[0][0];
    for (const part of ['Die Stoa', 'Ethik', '<p>Lang.</p>', '"markierung":"Lang."', 'Mach das kürzer', 'Ja?']) expect(contents).toContain(part);
  });

  it('cleans titles and tags and ignores fields the model left empty', async () => {
    answers({ answer: null, titles: ['<b>Eins</b>', '', 'Zwei'], tags: ['#Ethik', 'Ethik', 'Stoa'], html: null, place: '' });
    expect((await ask('Titel und Tags')).body).toEqual({ answer: '', titles: ['Eins', 'Zwei'], tags: ['Ethik', 'Stoa'], html: '', place: 'cursor' });
  });

  it('never replaces a post of which the model has only seen the beginning', async () => {
    answers({ answer: 'Fertig.', html: '<p>Anfang</p>', place: 'replace' });
    const html = 'wort '.repeat(MAX_REWRITE_LENGTH / 5 + 1);
    const whole = await ask('Korrigiere', { html });
    expect(whole.body.html).toBe('');
    expect(whole.body.answer).toMatch(/Markiere einen Abschnitt/);
    expect((await ask('Korrigiere', { html, selection: 'wort' })).body.html).toBe('<p>Anfang</p>');
  });

  it('is only for the admin', async () => {
    requireAdmin.mockImplementation((req, res) => res.status(403).json({ error: 'no' }));
    expect((await ask('Hallo')).status).toBe(403);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it.each([
    ['no message', { messages: [] }],
    ['an answer as the last message', { messages: [{ role: 'ai', text: 'x' }] }],
    ['a message that is too long', { messages: [{ role: 'user', text: 'x'.repeat(4001) }] }],
  ])('rejects %s without asking the model', async (_name, body) => {
    expect((await post(body)).status).toBe(400);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('says so when the free quota of all models is used up', async () => {
    generateContent.mockRejectedValue(Object.assign(new Error('RESOURCE_EXHAUSTED'), { status: 429 }));
    const res = await ask('Hallo');
    expect(res.status).toBe(429);
    expect(res.body.error).toMatch(/Kontingent/);
  });

  it.each(['kein JSON', '{}'])('asks to try again after a useless answer (%s)', async (text) => {
    answers(text);
    expect((await ask('Hallo')).status).toBe(503);
  });
});
