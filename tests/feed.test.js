/** @jest-environment node */
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import express from 'express';
import { JSDOM } from 'jsdom';

// Importing the real app would start the whole server initialisation
const mockIsAppReady = jest.fn();
jest.unstable_mockModule('../app.js', () => ({ isAppReady: mockIsAppReady }));
const mockGetPosts = jest.fn();
jest.unstable_mockModule('../databases/mariaDB.js', () => ({ DatabaseService: { getPublishedPostsPaginated: mockGetPosts } }));

const { default: feedRouter } = await import('../routes/feedRoutes.js');
const request = (await import('supertest')).default;

const app = express().use('/', feedRouter);
const post = (over = {}) => ({
  id: 1, slug: 'erster-post', title: 'Erster Post', content: '<p>Hallo Welt</p>', tags: ['ethik'], author: 'D.M.', published: true,
  created_at: new Date('2026-01-01T10:00:00Z'), updated_at: new Date('2026-02-01T10:00:00Z'), ...over,
});
// The XML parser throws when the feed is not well-formed
const parse = (xml) => new JSDOM(xml, { contentType: 'application/xml' }).window.document;
const text = (node, name) => node.getElementsByTagName(name)[0]?.textContent;

async function item(over) {
  mockGetPosts.mockResolvedValue([post(over)]);
  const res = await request(app).get('/feed.xml');
  expect(res.status).toBe(200);
  return parse(res.text).querySelector('item');
}

beforeEach(() => {
  mockIsAppReady.mockReturnValue(true);
  mockGetPosts.mockReset();
});

describe('GET /feed.xml', () => {
  it('describes the blog and its newest posts, whatever host was asked', async () => {
    mockGetPosts.mockResolvedValue([post({ id: 2, slug: 'zweiter-post' }), post()]);
    const res = await request(app).get('/feed.xml').set('Host', 'evil.example');

    expect(res.headers['content-type']).toBe('application/rss+xml; charset=utf-8');
    expect(mockGetPosts).toHaveBeenCalledWith(20, 0);
    const doc = parse(res.text);
    expect(text(doc, 'title')).toBe('Sub specie aeternitatis');
    expect(doc.getElementsByTagName('atom:link')[0].getAttribute('href')).toBe('https://speculumx.at/feed.xml');
    expect(text(doc, 'lastBuildDate')).toBe('Sun, 01 Feb 2026 10:00:00 GMT');
    expect([...doc.querySelectorAll('item > guid')].map(g => g.textContent))
      .toEqual(['https://speculumx.at/blogpost/zweiter-post', 'https://speculumx.at/blogpost/erster-post']);
  });

  it('gives each post its link, date, author, tags, teaser and full text', async () => {
    const node = await item();
    expect(text(node, 'link')).toBe('https://speculumx.at/blogpost/erster-post');
    expect(text(node, 'pubDate')).toBe('Thu, 01 Jan 2026 10:00:00 GMT');
    expect(text(node, 'dc:creator')).toBe('D.M.');
    expect(text(node, 'category')).toBe('ethik');
    expect(text(node, 'description')).toBe('Hallo Welt...');
    expect(text(node, 'content:encoded')).toBe('<p>Hallo Welt</p>');
  });

  it('stays well-formed with special characters', async () => {
    const node = await item({ title: 'A &quot;B&quot; &amp; <C>\u0008', content: '<pre>a[b[0]]>1 &amp; 😀\u0000\uD800</pre>' });
    expect(text(node, 'title')).toBe('A "B" & <C>');
    expect(text(node, 'content:encoded')).toBe('<pre>a[b[0]]>1 &amp; 😀</pre>');
  });

  it('makes relative addresses absolute and leaves others and code samples alone', async () => {
    const content = '<img src="../../assets/media/a.webp"><a href="/about">x</a><a href="#n1">1</a>'
      + '<a href="https://example.org/?a=1&amp;b=2">y</a><a href="mailto:a@example.org">z</a><code>&lt;a href="/x"&gt;</code>';
    expect(text(await item({ content }), 'content:encoded')).toBe(
      '<img src="https://speculumx.at/assets/media/a.webp"><a href="https://speculumx.at/about">x</a>'
      + '<a href="https://speculumx.at/blogpost/erster-post#n1">1</a>'
      + '<a href="https://example.org/?a=1&amp;b=2">y</a><a href="mailto:a@example.org">z</a><code>&lt;a href="/x"&gt;</code>',
    );
  });

  it('answers 304 when the reader already has the current feed', async () => {
    mockGetPosts.mockResolvedValue([post()]);
    const { headers } = await request(app).get('/feed.xml');
    expect((await request(app).get('/feed.xml').set('If-None-Match', headers.etag)).status).toBe(304);
  });

  it('is valid without any posts', async () => {
    mockGetPosts.mockResolvedValue([]);
    expect(parse((await request(app).get('/feed.xml')).text).querySelectorAll('item')).toHaveLength(0);
  });

  it('answers with an error instead of an empty feed when the posts cannot be loaded', async () => {
    mockGetPosts.mockRejectedValue(new Error('db down'));
    expect((await request(app).get('/feed.xml')).status).toBe(500);
    mockIsAppReady.mockReturnValue(false);
    expect((await request(app).get('/feed.xml')).status).toBe(503);
  });
});
