/** @jest-environment node */
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import express from 'express';

const passThrough = (req, res, next) => next();
jest.unstable_mockModule('../utils/logger.js', () => ({
  default: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
}));
jest.unstable_mockModule('../databases/mariaDB.js', () => ({ DatabaseService: {} }));
jest.unstable_mockModule('../utils/csrf.js', () => ({ default: passThrough }));

const { canUseClippy, clippyKind, parseClippyMode } = await import('../config/clippy.js');
const service = await import('../services/clippyService.js');
const { askClippy, ClippyTiredError, createDailyBudget, findOpenPost } = service;

const index = [{ id: 7, slug: 'stoa', title: 'Die Stoa' }, { id: 9, slug: 'neon', title: 'Neon <i>heute</i>' }];
const posts = {
  getPostIndex: async () => index,
  getPostBySlug: jest.fn(),
};
const llm = answer => ({ generateText: jest.fn(async () => ({ text: JSON.stringify(answer), model: 'test' })) });
const budget = { take: () => true };
const question = [{ role: 'user', text: 'Worum geht es?' }];

beforeEach(() => {
  jest.clearAllMocks();
  posts.getPostBySlug.mockImplementation(async slug => ({ slug, content: '<p>Zenon lehrte in einer <b>Säulenhalle</b>.</p>' }));
});

describe('who may use Karl Klammer', () => {
  it('is only the admin, unless the setting says otherwise', () => {
    expect(parseClippyMode(undefined)).toBe('admin');
    expect(parseClippyMode('PUBLIC ')).toBe('public');
    expect(parseClippyMode('yes')).toBe('admin');
    expect([canUseClippy(false, 'admin'), canUseClippy(true, 'admin')]).toEqual([false, true]);
    expect([canUseClippy(false, 'public'), canUseClippy(true, 'off')]).toEqual([true, false]);
  });

  it('leaves readers a fixed greeting while only the admin may chat', () => {
    expect([clippyKind(false, 'admin'), clippyKind(true, 'admin'), clippyKind(false, 'public')]).toEqual(['hello', 'chat', 'chat']);
    expect([clippyKind(false, 'off'), clippyKind(true, 'off')]).toEqual(['', '']);
  });
});

describe('askClippy', () => {
  it('gives the model the titles and the text of the open post', async () => {
    const model = llm({ answer: 'Um Zenon.', posts: [] });
    await expect(askClippy({ messages: question, path: '/blogpost/stoa' }, { llm: model, posts, budget }))
      .resolves.toEqual({ answer: 'Um Zenon.', posts: [] });
    const { prompt } = model.generateText.mock.calls[0][0];
    expect(prompt).toContain('Zenon lehrte in einer Säulenhalle');
    expect(prompt).toContain('Neon heute');
    expect(prompt).toContain('Worum geht es?');
  });

  it('only links to posts that exist', async () => {
    const model = llm({ answer: 'Lies das.', posts: [9, '9', 404, 'https://evil.example', { id: 7 }] });
    const { posts: links } = await askClippy({ messages: question, path: '/' }, { llm: model, posts, budget });
    expect(links).toEqual([{ title: 'Neon heute', url: '/blogpost/neon' }]);
    expect(posts.getPostBySlug).not.toHaveBeenCalled();
  });

  it('rejects an answer of the wrong shape', async () => {
    await expect(askClippy({ messages: question }, { llm: llm({ text: 'x' }), posts, budget })).rejects.toThrow(/wrong shape/);
  });

  it('stops at the daily limit without asking the model, and starts again the next day', async () => {
    let day = '2026-12-25';
    const small = createDailyBudget(1, () => day);
    const model = llm({ answer: 'Ja.' });
    await askClippy({ messages: question }, { llm: model, posts, budget: small });
    await expect(askClippy({ messages: question }, { llm: model, posts, budget: small })).rejects.toThrow(ClippyTiredError);
    expect(model.generateText).toHaveBeenCalledTimes(1);
    day = '2026-12-26';
    expect(small.take()).toBe(true);
  });
});

describe('findOpenPost', () => {
  it('knows posts by slug and id', () => {
    expect(findOpenPost(index, '/blogpost/stoa')?.id).toBe(7);
    expect(findOpenPost(index, '/blogpost/id/9')?.id).toBe(9);
    expect(findOpenPost(index, '/blogpost/archive')).toBeNull();
    expect(findOpenPost(index, '/')).toBeNull();
  });
});

describe('POST /api/clippy', () => {
  const ask = jest.fn();
  let request;
  let app;
  let isAdmin;

  beforeEach(async () => {
    isAdmin = true;
    if (app) return;
    jest.unstable_mockModule('../services/clippyService.js', () => ({ ...service, askClippy: ask }));
    jest.resetModules();
    const { default: router } = await import('../routes/clippyRoutes.js');
    request = (await import('supertest')).default;
    app = express();
    app.set('trust proxy', 1);
    app.use(express.json(), (req, res, next) => { res.locals.isAdmin = isAdmin; next(); });
    app.use('/api/clippy', router);
  });
  const post = (body, ip = '203.0.113.50') => request(app).post('/api/clippy').set('X-Forwarded-For', ip).send(body);

  it('hands over what the reader typed, without the HTML escapes of the input middleware', async () => {
    ask.mockResolvedValue({ answer: 'Ja.', posts: [] });
    const res = await post({ path: '/', messages: [{ role: 'user', text: 'Was heißt &quot;a &lt; b&quot;?' }] }).expect(200);
    expect(res.body).toEqual({ answer: 'Ja.', posts: [] });
    expect(ask).toHaveBeenCalledWith({ path: '/', messages: [{ role: 'user', text: 'Was heißt "a < b"?' }] });
  });

  it.each([
    ['no messages', {}],
    ['a question that is too long', { messages: [{ role: 'user', text: 'a'.repeat(501) }] }],
    ['an unknown role', { messages: [{ role: 'system', text: 'x' }] }],
    ['no question at the end', { messages: [{ role: 'clippy', text: 'x' }] }],
    ['a text that is no text', { messages: [{ role: 'user', text: { a: 1 } }] }],
  ])('refuses %s', async (_name, body) => {
    await post(body, '203.0.113.51').expect(400);
    expect(ask).not.toHaveBeenCalled();
  });

  it('is closed for readers while only the admin may use it', async () => {
    isAdmin = false;
    await post({ messages: question }, '203.0.113.52').expect(404);
    expect(ask).not.toHaveBeenCalled();
  });

  it('answers failures in the words of Karl, without details', async () => {
    ask.mockRejectedValueOnce(new Error('secret detail'));
    const failed = await post({ messages: question }, '203.0.113.53').expect(503);
    expect(failed.body.error).toMatch(/Mir fällt gerade nichts ein/);
    ask.mockRejectedValueOnce(new ClippyTiredError());
    await post({ messages: question }, '203.0.113.53').expect(429);
  });

  it('allows 15 questions per reader in a quarter of an hour', async () => {
    ask.mockResolvedValue({ answer: 'Ja.', posts: [] });
    for (let i = 0; i < 15; i++) await post({ messages: question }, '203.0.113.54').expect(200);
    const res = await post({ messages: question }, '203.0.113.54').expect(429);
    expect(res.body.error).toMatch(/So viele Fragen/);
  });
});
