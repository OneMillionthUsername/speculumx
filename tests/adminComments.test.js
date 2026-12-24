/** @jest-environment node */
import { describe, it, expect, jest, beforeAll, beforeEach, afterAll } from '@jest/globals';
import path from 'path';
import express from 'express';
import { JSDOM } from 'jsdom';

// Admin list of all comments (/comments/manage): search, order, pages, edit and delete.

const mockQuery = jest.fn();
let user = null;
const passThrough = (req, res, next) => next();

jest.unstable_mockModule('mariadb', () => ({
  createPool: () => ({
    getConnection: async () => ({ query: mockQuery, release: () => {} }),
    end: async () => {},
  }),
}));
jest.unstable_mockModule('../utils/logger.js', () => ({
  default: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
}));
jest.unstable_mockModule('../services/contactMailService.js', () => ({ default: {} }));
jest.unstable_mockModule('../utils/csrf.js', () => ({ default: (req, res, next) => { req.csrfToken = () => 'token'; next(); } }));
jest.unstable_mockModule('../utils/limiters.js', () => ({ commentLimiter: passThrough, strictLimiter: passThrough }));
jest.unstable_mockModule('../middleware/authMiddleware.js', () => ({
  authenticateToken: (req, res, next) => (user ? next() : res.status(401).end()),
  requireAdmin: (req, res, next) => (user === 'admin' ? next() : res.status(403).end()),
}));

const { initializeDatabase, closeDatabase } = await import('../databases/mariaDB.js');
const { default: commentsRouter } = await import('../routes/commentsRoutes.js');
const request = (await import('supertest')).default;

const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(process.cwd(), 'views'));
app.use(express.urlencoded({ extended: false }));
app.use('/comments', commentsRouter);

const row = (over = {}) => ({
  id: 5n, postId: 2n, username: 'Zoe', text: 'Ein Text', created_at: new Date('2026-12-20T10:00:00'), approved: 1, published: 1, postTitle: 'Spinoza', ...over,
});

function answer({ count = 1, rows = [row()] } = {}) {
  mockQuery.mockImplementation(async sql => (sql.includes('COUNT(*)') ? [{ count: BigInt(count) }] : rows));
}

const listCall = () => mockQuery.mock.calls.find(([sql]) => sql.includes('ORDER BY'));

async function open(url = '/comments/manage') {
  const res = await request(app).get(url).expect(200);
  return new JSDOM(res.text).window.document;
}

beforeAll(async () => { await initializeDatabase(); });
afterAll(async () => { await closeDatabase(); });
beforeEach(() => {
  mockQuery.mockReset();
  user = 'admin';
});

describe('access', () => {
  it.each([[null, 401], ['reader', 403]])('refuses %s', async (who, status) => {
    user = who;
    await request(app).get('/comments/manage').expect(status);
    await request(app).post('/comments/manage/2/5/update').type('form').send({ text: 'x' }).expect(status);
    await request(app).post('/comments/manage/2/5/delete').expect(status);
    expect(mockQuery).not.toHaveBeenCalled();
  });
});

describe('list', () => {
  it('shows name, date, post and text, and marks a comment the blog hides', async () => {
    answer({ count: 2, rows: [row(), row({ id: 6n, published: 0 })] });
    const doc = await open();
    const [shown, hidden] = doc.querySelectorAll('.admin-comment');
    expect(shown.textContent).toMatch(/20\.12\.2026[\s\S]*Zoe[\s\S]*Spinoza[\s\S]*Ein Text/);
    expect(shown.textContent).not.toContain('nicht sichtbar');
    expect(hidden.textContent).toContain('Im Blog nicht sichtbar');
  });

  it('escapes what readers wrote, also where a search term is marked', async () => {
    answer({ rows: [row({ username: '"><img src=x>', text: '\n<script>alert(1)</script></textarea>' })] });
    const doc = await open('/comments/manage?q=alert');
    const item = doc.querySelector('.admin-comment');
    expect(item.querySelector('script, img')).toBeNull();
    expect(item.querySelector('mark').textContent).toBe('alert');
    expect(item.querySelector('textarea').value).toBe('\n<script>alert(1)</script></textarea>');
    expect(item.querySelector('input[name="username"]').value).toBe('"><img src=x>');
  });

  it.each([
    ['', 'c.created_at DESC'],
    ['?sort=oldest', 'c.created_at ASC'],
    ['?sort=name-asc', 'c.username ASC'],
    ['?sort=name-desc', 'c.username DESC'],
    ['?sort=id;DROP', 'c.created_at DESC'],
    ['?sort=constructor', 'c.created_at DESC'],
  ])('order for "%s"', async (query, order) => {
    answer();
    await open(`/comments/manage${query}`);
    expect(listCall()[0]).toContain(`ORDER BY ${order}`);
  });

  it('searches name, text and post title for every term, with escaped wildcards', async () => {
    answer();
    await open('/comments/manage?q=50%25+zoe');
    const [sql, params] = listCall();
    expect(sql.match(/c\.username LIKE \? ESCAPE '\|' OR c\.text LIKE \? ESCAPE '\|' OR p\.title LIKE \? ESCAPE '\|'/g)).toHaveLength(2);
    expect(params).toEqual(['%50|%%', '%50|%%', '%50|%%', '%zoe%', '%zoe%', '%zoe%', 20, 0]);
  });

  it('shows the last page when the requested one no longer exists, and keeps search and order in the links', async () => {
    answer({ count: 21 });
    const doc = await open('/comments/manage?q=zoe&sort=oldest&page=9');
    expect(listCall()[1].slice(-2)).toEqual([20, 20]);
    expect(doc.querySelector('.page-item a').getAttribute('href')).toBe('/comments/manage?page=1&q=zoe&sort=oldest');
    expect(doc.querySelector('form[action*="/delete"]').getAttribute('action')).toBe('/comments/manage/2/5/delete?q=zoe&sort=oldest&page=2');
  });
});

describe('edit and delete', () => {
  it('saves name and text and returns to the comment in the same list', async () => {
    mockQuery.mockResolvedValue({ affectedRows: 1 });
    const res = await request(app).post('/comments/manage/2/5/update?q=zoe&page=2').type('form').send({ username: '  ', text: ' a\r\nb ' }).expect(303);
    expect(mockQuery.mock.calls[0][1]).toEqual(['Anonym', 'a\nb', 5, 2]);
    expect(res.headers.location).toBe('/comments/manage?q=zoe&page=2&status=saved#comment-5');
  });

  it.each([['empty', { text: '  ' }], ['too long', { text: 'x'.repeat(1001) }], ['name too long', { text: 'x', username: 'x'.repeat(51) }]])('does not save: %s', async (_name, body) => {
    const res = await request(app).post('/comments/manage/2/5/update').type('form').send(body).expect(303);
    expect(res.headers.location).toContain('status=invalid');
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('deletes the comment and reports one that is already gone', async () => {
    mockQuery.mockResolvedValueOnce({ affectedRows: 1 }).mockResolvedValueOnce({ affectedRows: 0 });
    const first = await request(app).post('/comments/manage/2/5/delete?sort=oldest').expect(303);
    expect(first.headers.location).toBe('/comments/manage?sort=oldest&status=deleted');
    const second = await request(app).post('/comments/manage/2/5/delete').expect(303);
    expect(second.headers.location).toBe('/comments/manage?status=error');
  });
});
