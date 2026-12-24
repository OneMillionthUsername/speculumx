import express from 'express';
import { commentLimiter, strictLimiter } from '../utils/limiters.js';
import commentsController from '../controllers/commentController.js';
import { requireAdmin, authenticateToken } from '../middleware/authMiddleware.js';
import csrfProtection from '../utils/csrf.js';
import { celebrate, Joi, Segments } from 'celebrate';
import { getClientIp, getSafeRefererRedirect } from '../utils/requestUtils.js';
import logger from '../utils/logger.js';
import { applySsrNoCache, getSsrAdmin } from '../utils/utils.js';
import { normalizeQuery } from '../public/assets/js/shared/search.js';

/**
 * Routes for managing comments on posts.
 *
 * - `POST /:postId` creates a new comment via HTML form (CSRF-protected).
 * - `POST /:postId/:commentId/delete` deletes a comment (admin only, HTML form).
 * - `GET /manage` lists the comments of all posts (admin only): ?q= searches, ?sort= orders, ?page= pages.
 * - `POST /manage/:postId/:commentId/update` and `.../delete` change a comment from that list (admin only)
 *   and return to the same search, order and page.
 *
 * Validation and rate limiting are applied per-route. Controller errors
 * are expected to be thrown as exceptions and are handled by the route
 * level callers.
 */
const commentsRouter = express.Router();

function buildSafeRedirect(req, fallbackPath, status) {
  return getSafeRefererRedirect(req, fallbackPath, {
    query: status ? { comment: status } : {},
    hash: 'comments-section',
  });
}

const MANAGE_PATH = '/comments/manage';
const SORTS = ['newest', 'oldest', 'name-asc', 'name-desc'];
const MANAGE_MESSAGES = {
  saved: 'Der Kommentar wurde gespeichert.',
  deleted: 'Der Kommentar wurde gelöscht.',
  invalid: 'Nicht gespeichert: Der Text darf nicht leer sein und höchstens 1000 Zeichen haben, der Name höchstens 50.',
  error: 'Das hat nicht geklappt. Vielleicht gibt es den Kommentar nicht mehr.',
};

function readListState(req) {
  return {
    q: normalizeQuery(req.query?.q),
    sort: SORTS.includes(req.query?.sort) ? req.query.sort : SORTS[0],
    page: Math.min(Math.max(1, parseInt(req.query?.page) || 1), 100000),
  };
}

// Query string of the list ('' or '?…'); default values are left out
function listQuery({ q, sort, page }, extra = {}) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (sort && sort !== SORTS[0]) params.set('sort', sort);
  if (page > 1) params.set('page', page);
  for (const [key, value] of Object.entries(extra)) params.set(key, value);
  const text = params.toString();
  return text ? `?${text}` : '';
}

commentsRouter.get('/manage',
  strictLimiter,
  authenticateToken,
  requireAdmin,
  csrfProtection,
  async (req, res) => {
    const isAdmin = getSsrAdmin(res);
    const csrfToken = typeof req.csrfToken === 'function' ? req.csrfToken() : null;
    const status = Object.hasOwn(MANAGE_MESSAGES, String(req.query?.status)) ? String(req.query.status) : null;
    applySsrNoCache(res, { varyCookie: true });
    try {
      const { q, sort, page } = readListState(req);
      const { comments, terms, total, currentPage, totalPages } = await commentsController.getCommentsAdmin({ query: q, sort, page });
      return res.render('adminComments', {
        isAdmin,
        csrfToken,
        comments,
        terms,
        total,
        q,
        sort,
        sortLinks: SORTS.map(id => ({ id, href: MANAGE_PATH + listQuery({ q, sort: id }) })),
        listState: listQuery({ q, sort, page: currentPage }),
        status,
        message: status ? MANAGE_MESSAGES[status] : null,
        pagination: { currentPage, totalPages, baseUrl: MANAGE_PATH, extraParams: listQuery({ q, sort }).replace('?', '&') },
      });
    } catch (error) {
      logger.error(`Error loading admin comments list: ${error.message}`);
      return res.status(500).render('error', { message: 'Serverfehler beim Laden der Kommentare', isAdmin, csrfToken });
    }
  },
);

const manageParams = celebrate({
  [Segments.PARAMS]: Joi.object({
    postId: Joi.number().integer().min(1).required(),
    commentId: Joi.number().integer().min(1).required(),
  }),
});

commentsRouter.post('/manage/:postId/:commentId/update',
  strictLimiter,
  csrfProtection,
  manageParams,
  authenticateToken,
  requireAdmin,
  async (req, res) => {
    const commentId = Number(req.params.commentId);
    let status = 'saved';
    try {
      await commentsController.updateCommentRecord(Number(req.params.postId), commentId, req.body);
    } catch (error) {
      logger.error(`Error updating comment ${commentId}: ${error.message}`);
      status = error.details?.validationErrors ? 'invalid' : 'error';
    }
    return res.redirect(303, `${MANAGE_PATH}${listQuery(readListState(req), { status })}#comment-${commentId}`);
  },
);

commentsRouter.post('/manage/:postId/:commentId/delete',
  strictLimiter,
  csrfProtection,
  manageParams,
  authenticateToken,
  requireAdmin,
  async (req, res) => {
    const commentId = Number(req.params.commentId);
    let status = 'deleted';
    try {
      await commentsController.deleteCommentRecord(Number(req.params.postId), commentId);
    } catch (error) {
      logger.error(`Error deleting comment ${commentId}: ${error.message}`);
      status = 'error';
    }
    return res.redirect(303, MANAGE_PATH + listQuery(readListState(req), { status }));
  },
);

commentsRouter.post('/:postId',
  commentLimiter,
  csrfProtection,
  celebrate({
    [Segments.PARAMS]: Joi.object({
      postId: Joi.number().integer().min(1).required(),
    }),
    [Segments.BODY]: Joi.object({
      username: Joi.string().max(50).allow('', null),
      text: Joi.string().min(1).max(1000).required(),
      _csrf: Joi.string().optional(),
      website: Joi.string().allow('', null).optional(),
      formLoadedAt: Joi.string().allow('', null).optional(),
    }),
  }),
  async (req, res) => {
    const minSubmitDelayMs = 3000;
    const honeypot = String(req.body?.website || '').trim();
    const formLoadedAtRaw = String(req.body?.formLoadedAt || '').trim();
    const formLoadedAt = Number(formLoadedAtRaw);
    const now = Date.now();
    const ip = getClientIp(req);

    if (honeypot) {
      // Silent fake-success for bots that fill the honeypot field
      const redirectTarget = buildSafeRedirect(req, `/blogpost/id/${req.params.postId}`, 'ok');
      return res.redirect(303, redirectTarget);
    }

    const isInvalidTimestamp = !Number.isFinite(formLoadedAt) || formLoadedAt <= 0 || formLoadedAt > now;
    const isTooFast = !isInvalidTimestamp && (now - formLoadedAt < minSubmitDelayMs);

    if (isInvalidTimestamp || isTooFast) {
      logger.warn('[COMMENT] Bot timing check triggered', {
        ip,
        isInvalidTimestamp,
        elapsedMs: isInvalidTimestamp ? null : (now - formLoadedAt),
      });
      const redirectTarget = buildSafeRedirect(req, `/blogpost/id/${req.params.postId}`, 'error');
      return res.redirect(303, redirectTarget);
    }

    try {
      const postId = Number(req.params.postId);
      const created = await commentsController.createCommentRecord(postId, req.body);
      void commentsController.sendCommentNotification({ req, postId, comment: created?.comment });
      const redirectTarget = buildSafeRedirect(req, `/blogpost/id/${postId}`, 'ok');
      return res.redirect(303, redirectTarget);
    } catch (error) {
      console.error('Error creating comment (SSR):', error);
      const redirectTarget = buildSafeRedirect(req, `/blogpost/id/${req.params.postId}`, 'error');
      return res.redirect(303, redirectTarget);
    }
  },
);

commentsRouter.post('/:postId/:commentId/delete',
  strictLimiter,
  csrfProtection,
  celebrate({
    [Segments.PARAMS]: Joi.object({
      postId: Joi.number().integer().min(1).required(),
      commentId: Joi.number().integer().min(1).required(),
    }),
  }),
  authenticateToken,
  requireAdmin,
  async (req, res) => {
    try {
      const postId = Number(req.params.postId);
      const commentId = Number(req.params.commentId);
      await commentsController.deleteCommentRecord(postId, commentId);
      const redirectTarget = buildSafeRedirect(req, `/blogpost/id/${postId}`, 'deleted');
      return res.redirect(303, redirectTarget);
    } catch (error) {
      console.error('Error deleting comment (SSR):', error);
      const redirectTarget = buildSafeRedirect(req, `/blogpost/id/${req.params.postId}`, 'error');
      return res.redirect(303, redirectTarget);
    }
  },
);

export default commentsRouter;
