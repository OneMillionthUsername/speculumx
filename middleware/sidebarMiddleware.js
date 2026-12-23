import { DatabaseService } from '../databases/mariaDB.js';
import cardController from '../controllers/cardController.js';
import categoryController from '../controllers/categoryController.js';
import logger from '../utils/logger.js';

// Requests that never render a public page: APIs, files, and the admin pages, which use the full width
const NO_SIDEBAR = /^\/(api|auth|assets|vendor|upload|comments|cards|card-image|admin|createPost|debug|health)(\/|$)|^\/blogpost\/(admin|update)(\/|$)|\.[a-z0-9]+$/i;

const parsePage = (value) => Math.max(1, parseInt(value, 10) || 1);

const orFallback = (promise, fallback, what) => promise.catch(err => {
  logger.error(`[SIDEBAR] Error loading ${what}: ${err && err.message}`);
  return fallback;
});

/**
 * Data for the sidebar of themes that have one (config/themes.js `sidebar`), as `res.locals.sidebar`.
 * The sidebar is an extra: when a query fails, that part is empty and the page still renders.
 *
 * @param {() => boolean} isDatabaseReady
 */
export default function createSidebarMiddleware(isDatabaseReady) {
  return async function sidebarMiddleware(req, res, next) {
    const theme = res.locals.theme;
    if (!theme?.sidebar || req.method !== 'GET' || NO_SIDEBAR.test(req.path)) return next();

    const sidebar = { categories: [], categoryByPost: {}, cards: [], cardsPage: 1, cardsTotalPages: 1, cardsLinkParams: '' };
    res.locals.sidebar = sidebar;
    if (!isDatabaseReady()) return next();

    // The links for older cards lead to the home page, which keeps its own page number
    if (req.path === '/') {
      sidebar.cardsPage = parsePage(req.query.cardsPage);
      const page = parsePage(req.query.page);
      if (page > 1) sidebar.cardsLinkParams = `&page=${page}`;
    }

    const [index, categories, { cards, total }] = await Promise.all([
      orFallback(DatabaseService.getPublishedPostIndex(), [], 'posts'),
      orFallback(categoryController.getAllCategories(), [], 'categories'),
      orFallback(cardController.getCardsPaginated(sidebar.cardsPage, theme.cardsPerPage), { cards: [], total: 0 }, 'cards'),
    ]);

    const byId = new Map(categories.map(c => [Number(c.id), { name: c.name, slug: c.slug, count: 0 }]));
    for (const post of index) {
      const category = post.category_id === null || post.category_id === undefined ? null : byId.get(Number(post.category_id));
      if (!category) continue;
      category.count += 1;
      sidebar.categoryByPost[post.id] = category;
    }
    sidebar.categories = [...byId.values()].filter(c => c.count > 0);
    sidebar.cards = cards;
    sidebar.cardsTotalPages = Math.max(1, Math.ceil(total / theme.cardsPerPage));
    return next();
  };
}
