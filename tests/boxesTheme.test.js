/** @jest-environment node */
import fs from 'fs';
import path from 'path';
import ejs from 'ejs';
import { JSDOM } from 'jsdom';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';

const mockDb = {
  getPublishedPostIndex: jest.fn(),
  getPublishedPostsForHome: jest.fn(),
  getPublishedPostsCount: jest.fn(),
  getAllCategories: jest.fn(),
  getCardsPaginated: jest.fn(),
  getPublishedCardsCount: jest.fn(),
};
jest.unstable_mockModule('../databases/mariaDB.js', () => ({ DatabaseService: mockDb }));

const { resolveTheme } = await import('../config/themes.js');
const { default: createSidebarMiddleware } = await import('../middleware/sidebarMiddleware.js');
const { default: staticPageController } = await import('../controllers/staticPageController.js');

const theme = resolveTheme('boxes', '');
const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

function render(view, data = {}) {
  const file = path.join(root, 'views', `${view}.ejs`);
  const html = ejs.render(fs.readFileSync(file, 'utf8'), { nonce: 'n', csrfToken: 't', isAdmin: false, currentPath: '/', theme, ...data }, { filename: file });
  return new JSDOM(html).window.document;
}

const date = new Date('2026-05-04T10:00:00Z');
const post = (n, over = {}) => ({ id: n, slug: `post-${n}`, title: `Beitrag ${n}`, author: 'D.M.', views: n, created_at: date, updated_at: date, excerpt: 'Ein Teaser.', content: '<p>Text</p>', tags: ['ethik'], ...over });
const card = (n) => ({ id: n, title: `Card ${n}`, subtitle: 'Sub', link: 'https://example.org/', img_link: `/assets/uploads/cards/c${n}.webp`, published: true });
const ethics = { name: 'Ethik', slug: 'ethik', count: 2 };
const sidebar = { categories: [ethics], categoryByPost: { 1: ethics }, cards: [card(1), card(2)], cardsPage: 1, cardsTotalPages: 2, cardsLinkParams: '' };

beforeEach(() => {
  jest.clearAllMocks();
  mockDb.getPublishedPostIndex.mockResolvedValue([]);
  mockDb.getPublishedPostsForHome.mockResolvedValue([]);
  mockDb.getPublishedPostsCount.mockResolvedValue(0);
  mockDb.getAllCategories.mockResolvedValue([]);
  mockDb.getCardsPaginated.mockResolvedValue([]);
  mockDb.getPublishedCardsCount.mockResolvedValue(0);
});

describe('layout', () => {
  it('has a short menu, the sidebar and no web fonts', () => {
    const doc = render('layout', { body: '<h1>Blog</h1>', assetVersion: '9', sidebar });
    const menu = [...doc.querySelectorAll('.site-nav > a')];
    expect(menu.map(a => [a.textContent, a.getAttribute('href')])).toEqual([['Blog', '/'], ['Archiv', '/blogpost/archive'], ['Kontakt', '/about']]);
    expect(menu[0].getAttribute('aria-current')).toBe('page');
    expect(doc.querySelector('.brand').textContent).toBe('Sub specie aeternitatis');
    expect(doc.querySelector('.page > main#main')).not.toBeNull();
    expect(doc.querySelector('.page > .site-sidebar')).not.toBeNull();
    expect(doc.documentElement.innerHTML).not.toContain('fonts.googleapis.com');
    expect(doc.documentElement.innerHTML).not.toContain('main.css');
  });

  it('uses the full width without sidebar data (admin pages) and offers Admin and Logout', () => {
    const doc = render('layout', { body: '', isAdmin: true, currentPath: '/cards/manage' });
    expect(doc.querySelector('.page--wide')).not.toBeNull();
    expect(doc.querySelector('.site-sidebar')).toBeNull();
    expect(doc.querySelector('.site-nav a[href="/admin"]').getAttribute('aria-current')).toBe('true');
    expect(doc.querySelector('#admin-logout-form input[name="_csrf"]').value).toBe('t');
  });

  it('only references stylesheets and partials that exist', () => {
    for (const href of theme.stylesheets) expect(fs.existsSync(path.join(root, 'public', href))).toBe(true);
    for (const partial of [theme.navbar, theme.sidebar, theme.footer]) expect(fs.existsSync(path.join(root, 'views', `${partial}.ejs`))).toBe(true);
  });
});

describe('sidebar', () => {
  it('shows each card with image, title and subtitle, and pages through them', () => {
    const doc = render('partials/boxes/sidebar', { sidebar: { ...sidebar, cardsPage: 2, cardsTotalPages: 3, cardsLinkParams: '&page=4' } });
    const first = doc.querySelector('.find-card');
    expect(first.getAttribute('href')).toBe('https://example.org/');
    expect(first.querySelector('img').getAttribute('src')).toBe('/assets/uploads/cards/c1-344.webp');
    expect(first.textContent).toMatch(/Card 1\s+Sub/);
    expect([...doc.querySelectorAll('.find-pages a')].map(a => a.getAttribute('href'))).toEqual(['/?cardsPage=1&page=4#fundstuecke', '/?cardsPage=3&page=4#fundstuecke']);
  });

  it('uses external images as they are and leaves empty sections out', () => {
    const external = { ...card(1), img_link: 'https://img.example.net/y.jpg' };
    const doc = render('partials/boxes/sidebar', { sidebar: { ...sidebar, categories: [], cards: [external], cardsTotalPages: 1 } });
    expect(doc.querySelector('img').getAttribute('src')).toBe('https://img.example.net/y.jpg');
    expect(doc.querySelector('img').hasAttribute('srcset')).toBe(false);
    expect([...doc.querySelectorAll('h2')].map(h => h.textContent)).toEqual(['Fundstücke', 'Über diesen Blog']);
    expect(doc.querySelector('.find-pages')).toBeNull();
  });
});

describe('pages', () => {
  const pages = {
    index: { posts: [post(1), post(2)], total: 2, pagination: null, sidebar },
    listCurrentPosts: { posts: [post(1)], category: 'ethik', pagination: null, sidebar },
    archiv: { posts: [post(1)], archiveYears: [2026], pagination: null },
    readPost: { post: post(1), comments: [], commentCount: 0, commentStatus: null, commentMessage: null },
    mostReadPosts: { posts: [post(1)] },
    about: {},
  };
  it.each(Object.entries(pages))('%s has one h1 and no skipped heading levels', (view, data) => {
    const levels = [...render(view, data).querySelectorAll('h1,h2,h3,h4,h5,h6')].map(h => Number(h.tagName[1]));
    expect(levels.filter(l => l === 1)).toHaveLength(1);
    levels.forEach((level, i) => { if (i > 0) expect(level).toBeLessThanOrEqual(levels[i - 1] + 1); });
  });

  it('lists the posts in the given order with date, category and teaser, without a ranking', () => {
    const doc = render('index', pages.index);
    expect([...doc.querySelectorAll('.post-link')].map(a => a.getAttribute('href'))).toEqual(['/blogpost/post-1', '/blogpost/post-2']);
    expect(doc.querySelector('.list-count').textContent).toBe('2 Beiträge');
    expect(doc.querySelector('.blog-post-card time').getAttribute('datetime')).toBe(date.toISOString());
    expect(doc.querySelectorAll('.post-category a')).toHaveLength(1); // post 2 has no category
    expect(doc.querySelector('.lead-post, #popular-posts')).toBeNull();
  });

  it('names a category page after the category and escapes a tag', () => {
    expect(render('listCurrentPosts', pages.listCurrentPosts).querySelector('h1').textContent).toBe('Ethik');
    const doc = render('listCurrentPosts', { posts: [], activeTag: '<b>x</b>', pagination: null, sidebar });
    expect(doc.querySelector('h1').textContent).toBe('Tag: <b>x</b>');
    expect(doc.querySelector('h1 b')).toBeNull();
  });

  it('groups the archive by year', () => {
    const posts = [post(3), post(2, { created_at: new Date('2025-06-01T10:00:00Z') }), post(1, { created_at: new Date('2025-02-01T10:00:00Z') })];
    const doc = render('archiv', { posts, archiveYears: [2026, 2025], pagination: null });
    expect([...doc.querySelectorAll('.archive-index section')].map(s => [s.querySelector('h2').textContent, s.querySelectorAll('li').length])).toEqual([['2026', 1], ['2025', 2]]);
  });
});

function createRes(locals = {}) {
  const res = { locals: { theme, ...locals } };
  for (const name of ['set', 'status', 'render', 'send', 'redirect']) res[name] = jest.fn(() => res);
  return res;
}
const createReq = (over = {}) => ({ method: 'GET', path: '/', ip: '127.0.0.1', query: {}, get: () => undefined, csrfToken: () => 't', ...over });

describe('sidebar middleware', () => {
  const run = async (req, locals, ready = true) => {
    const res = createRes(locals);
    const next = jest.fn();
    await createSidebarMiddleware(() => ready)(createReq(req), res, next);
    expect(next).toHaveBeenCalledWith();
    return res.locals.sidebar;
  };

  it('counts posts per category, keeps categories without a description and drops empty ones', async () => {
    mockDb.getAllCategories.mockResolvedValue([{ id: 1, name: 'Ethik', slug: 'ethik', description: null }, { id: 2, name: 'Leer', slug: 'leer', description: '' }]);
    mockDb.getPublishedPostIndex.mockResolvedValue([{ id: 5, category_id: 1 }, { id: 6, category_id: 1 }, { id: 7, category_id: null }]);
    const result = await run();
    expect(result.categories).toEqual([{ name: 'Ethik', slug: 'ethik', count: 2 }]);
    expect(Object.keys(result.categoryByPost)).toEqual(['5', '6']);
  });

  it('loads the requested page of cards, three at a time, on the home page only', async () => {
    mockDb.getCardsPaginated.mockResolvedValue([card(1)]);
    mockDb.getPublishedCardsCount.mockResolvedValue(7);
    const home = await run({ query: { cardsPage: '3', page: '2' } });
    expect(mockDb.getCardsPaginated).toHaveBeenLastCalledWith(3, 6);
    expect(home).toEqual(expect.objectContaining({ cardsPage: 3, cardsTotalPages: 3, cardsLinkParams: '&page=2' }));

    await run({ path: '/about', query: { cardsPage: '3' } });
    expect(mockDb.getCardsPaginated).toHaveBeenLastCalledWith(3, 0);
  });

  it('never fails the page when a query fails or the database is not ready', async () => {
    mockDb.getPublishedPostIndex.mockRejectedValue(new Error('down'));
    mockDb.getCardsPaginated.mockRejectedValue(new Error('down'));
    expect(await run()).toEqual(expect.objectContaining({ categories: [], cards: [], cardsTotalPages: 1 }));
    mockDb.getPublishedPostIndex.mockClear();
    expect(await run({}, {}, false)).toEqual(expect.objectContaining({ cards: [] }));
    expect(mockDb.getPublishedPostIndex).not.toHaveBeenCalled();
  });

  it.each(['/admin', '/createPost', '/cards/manage', '/blogpost/admin/drafts', '/blogpost/update/3', '/api/cards', '/assets/css/x.css', '/sitemap.xml'])('skips %s', async (p) => {
    expect(await run({ path: p })).toBeUndefined();
  });

  it('skips other themes', async () => {
    expect(await run({}, { theme: resolveTheme('soft', '') })).toBeUndefined();
  });
});

describe('home page with the full post list', () => {
  it('renders the requested page of all posts, in the order of the database', async () => {
    mockDb.getPublishedPostsForHome.mockResolvedValue([10, 11].map(i => ({ id: i, slug: `p-${i}`, title: `A &amp; ${i}`, excerpt_source: '<p>Text</p>', created_at: date })));
    mockDb.getPublishedPostsCount.mockResolvedValue(12);
    const res = createRes();
    await staticPageController.showHomePage(createReq({ query: { page: '2' } }), res);
    expect(mockDb.getPublishedPostsForHome).toHaveBeenCalledWith({ limit: 10, offset: 10 });
    const [view, data] = res.render.mock.calls[0];
    expect(view).toBe('index');
    expect(data).toEqual(expect.objectContaining({ total: 12, pagination: expect.objectContaining({ currentPage: 2, totalPages: 2, baseUrl: '/' }) }));
    expect(data.posts.map(p => p.slug)).toEqual(['p-10', 'p-11']);
    expect(data.posts[0]).toEqual(expect.objectContaining({ title: 'A & 10', excerpt: 'Text' }));
  });

  it('renders without any posts, and returns 404 beyond the last page of posts or cards', async () => {
    const empty = createRes();
    await staticPageController.showHomePage(createReq(), empty);
    expect(empty.status).not.toHaveBeenCalled();
    expect(empty.render).toHaveBeenCalledWith('index', expect.objectContaining({ posts: [], total: 0 }));

    for (const [query, locals] of [[{ page: '2' }, {}], [{}, { sidebar: { cardsPage: 5, cardsTotalPages: 2 } }]]) {
      const res = createRes(locals);
      await staticPageController.showHomePage(createReq({ query }), res);
      expect(res.status).toHaveBeenCalledWith(404);
      expect(res.render).toHaveBeenCalledWith('notFound', expect.any(Object));
    }
  });

  it('leads /posts to the home page, temporarily', async () => {
    const res = createRes();
    await staticPageController.showPostsPage(createReq({ path: '/posts' }), res);
    expect(res.redirect).toHaveBeenCalledWith(302, '/');
  });
});

it('styles only links as tags, because Prism uses the class "tag" inside code blocks', () => {
  for (const css of ['themes/boxes/base.css', 'themes/boxes/pages.css', 'themes/soft/components.css', 'themes/soft/pages.css', 'main.css']) {
    const rules = read(`public/assets/css/${css}`).replace(/\/\*[\s\S]*?\*\//g, '');
    expect(rules).not.toMatch(/(^|[\s,>])\.tag(?=[\s,:{.])/m);
  }
});

it('offers the login in the footer to visitors only', () => {
  const login = (isAdmin) => render('partials/boxes/footer', { isAdmin }).querySelector('.site-footer[data-login] [data-action="show-admin-login"]');
  expect(login(false).textContent).toBe('Login');
  expect(login(true)).toBeNull();
});

it('keeps the toggle of the floating menu at the bottom, below its options (common.js appends it last)', () => {
  expect(read('public/assets/css/themes/boxes/base.css')).toMatch(/\.floating-menu \{[^}]*flex-direction: column;/);
});

it('lets clicks through the floating menu where it only holds the closed options', () => {
  for (const file of ['themes/boxes/base.css', 'themes/soft/components.css', 'main.css']) {
    const css = read(`public/assets/css/${file}`);
    expect(css).toMatch(/\.floating-menu \{[^}]*pointer-events: none;/);
    expect(css).toMatch(/\.menu-toggle, \.menu-option \{[^}]*pointer-events: auto;/);
  }
});

it('keeps a place in the footer for the floating menu, which stays at the bottom there', () => {
  expect(read('views/partials/boxes/footer.ejs')).toContain('data-holds-menu');
  expect(read('public/assets/js/common.js')).toContain('.site-footer:not([data-holds-menu])');
});

it('breaks long web addresses in excerpts, so the page is never wider than a phone', () => {
  expect(read('public/assets/css/themes/boxes/base.css')).toMatch(/\.post-excerpt, \.search-snippet \{[^}]*overflow-wrap: break-word;/);
});

describe('dark mode', () => {
  it('is prepared before the first paint, only in themes that have it', () => {
    const script = (id) => render('layout', { body: '', assetVersion: '9', theme: resolveTheme(id, '') }).querySelector('head script').textContent;
    expect(script('boxes')).toContain('dataset.scheme = scheme');
    expect(script('soft')).not.toContain('scheme');
    expect(script('radical')).not.toContain('scheme');
  });
});

describe('colours', () => {
  const css = read('public/assets/css/themes/boxes/tokens.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const [lightBlock, darkBlock] = [/^:root \{([\s\S]*?)\n\}/m, /^:root\[data-scheme="dark"\] \{([\s\S]*?)\n\}/m].map(r => r.exec(css)[1]);
  const colours = (block) => Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6});/gi)].map(m => [m[1], m[2]]));
  const light = colours(lightBlock);
  const schemes = { light, dark: { ...light, ...colours(darkBlock) } };
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const pairs = [
    ['--text', '--surface'], ['--text-dim', '--surface'], ['--text-faint', '--surface-sunken'], ['--accent', '--surface'], ['--accent', '--quote'],
    ['--text', '--quote'], ['--text', '--box-head'], ['--head-ink', '--head'], ['--hover-ink', '--hover'], ['--invert-ink', '--invert'],
    ['--danger', '--surface'], ['--success', '--surface'], ['--tone-1', '--surface'], ['--tone-2', '--surface'], ['--tone-3', '--surface'], ['--tone-4', '--surface'],
    ['--code-comment', '--surface'], ['--code-tag', '--surface'], ['--code-string', '--surface'], ['--code-keyword', '--surface'], ['--code-name', '--surface'],
  ];

  it.each(Object.entries(schemes))('are readable in the %s scheme, with visible lines', (_name, tokens) => {
    const failures = pairs.map(([fg, bg]) => [fg, bg, contrast(tokens[fg], tokens[bg])]).filter(([, , ratio]) => ratio < 4.5);
    expect(failures).toEqual([]);
    expect(contrast(tokens['--line'], tokens['--surface'])).toBeGreaterThanOrEqual(3);
  });

  it('live in tokens.css only, so both schemes cover the whole page', () => {
    for (const file of ['base', 'pages']) expect(read(`public/assets/css/themes/boxes/${file}.css`)).not.toMatch(/#[0-9a-f]{3,8}\b(?=[;\s,)])/i);
  });
});

describe('editor in full screen', () => {
  it('lifts the backdrop filter of the form section, which would shift the full-screen editor', () => {
    const css = read('public/assets/css/themes/soft/admin.css');
    expect(css).toMatch(/\.tox-fullscreen \.create-form-section \{[^}]*[^-]backdrop-filter: none/);
  });
});
