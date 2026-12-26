import express from 'express';
import cardController from '../controllers/cardController.js';
import { strictLimiter } from '../utils/limiters.js';
import { authenticateToken, requireAdmin } from '../middleware/authMiddleware.js';
import { celebrate, Joi, Segments } from 'celebrate';
import csrfProtection from '../utils/csrf.js';
import { CardImageException, CardTextTooLongException } from '../models/customExceptions.js';
import logger from '../utils/logger.js';
import { applySsrNoCache, getSsrAdmin } from '../utils/utils.js';
import { imageUpload } from '../middleware/uploadMiddleware.js';
import { saveCardImage } from '../services/cardImageService.js';
import { CardDescriptionError, describeCard } from '../services/cardDescriptionService.js';
import { describeError } from '../utils/llmErrors.js';
import { MOTIFS, motifLink, motifOf } from '../public/assets/js/shared/cardMotifs.js';

/**
 * Routes for Cards (small discoverable items shown on the site).
 *
 * - `GET /create` renders the card creation form (admin only)
 * - `POST /create` creates a card via HTML form (admin only)
 * - `POST /:id/delete` deletes a card (admin only)
 *
 * After saving or deleting, the admin returns to the card list (/cards/manage); after an edit it scrolls
 * to the edited card (#card-<id>, views/adminCards.ejs).
 */
const cardRouter = express.Router();

// A card image is an external URL or a local path (the digest stores generated and re-hosted
// images under /assets/media/cards, the fallback under /assets/img). "//host" is not a local path.
const imgLinkSchema = Joi.alternatives().try(
  Joi.string().uri({ scheme: ['http', 'https'] }),
  Joi.string().pattern(/^\/[^/\0][^\0]*$/),
);

// ?error= after a failed save: 'image' (the image could not be loaded), 'long-<field>' (a text is too long)
// or '1' (anything else)
const ERROR_CODES = ['image', 'long-title', 'long-subtitle', 'long-link', 'long-img_link'];
const knownCode = code => (ERROR_CODES.includes(code) ? code : '1');
function errorCode(error) {
  if (error instanceof CardImageException) return 'image';
  return error instanceof CardTextTooLongException ? knownCode(`long-${error.field}`) : '1';
}
const readErrorCode = req => (req.query?.error ? knownCode(req.query.error) : null);

/**
 * The image of a submitted card form. `motif` is "auto", a motif id, "original" (the external image that was
 * replaced) or "own" (img_link). Without a usable choice the image is drawn, so a card always has one.
 */
function chosenImage({ title, link, motif, img_link: address }, card = null) {
  if (motif === 'original' && card?.img_original) return card.img_original;
  if ((motif === 'own' || !motif) && address) return address;
  return motifLink({ title, link }, motif);
}

const cardFormSchema = Joi.object({
  title: Joi.string().min(1).max(255).required(),
  // The length is checked by cardModel.js, so the form can name the reason. Browsers send line breaks as \r\n,
  // but count them as one character.
  subtitle: Joi.string().replace(/\r\n/g, '\n').allow('', null),
  link: Joi.string().uri({ scheme: ['http', 'https'] }).required(),
  motif: Joi.string().valid('auto', 'own', 'original', ...MOTIFS.map(m => m.id)).optional(),
  img_link: imgLinkSchema.allow('', null),
  published: Joi.any().optional(),
}).options({ allowUnknown: true }); // allowUnknown, da wir evtl. zusätzliche Felder wie _csrf haben

const describeSchema = Joi.object({
  title: Joi.string().max(255).allow(''),
  link: Joi.string().trim().uri({ scheme: ['http', 'https'] }).max(1000).required(),
}).options({ stripUnknown: true });

// GET /cards/manage - Alle Cards verwalten (Admin only)
cardRouter.get('/manage',
  strictLimiter,
  authenticateToken,
  requireAdmin,
  csrfProtection,
  async (req, res) => {
    const isAdmin = getSsrAdmin(res);
    const csrfToken = typeof req.csrfToken === 'function' ? req.csrfToken() : null;
    try {
      const cards = await cardController.getAllCardsAdmin();
      applySsrNoCache(res, { varyCookie: true });
      return res.render('adminCards', { isAdmin, csrfToken, cards });
    } catch (err) {
      logger.error('Error loading admin cards list:', err);
      applySsrNoCache(res, { varyCookie: true });
      return res.status(500).render('error', { message: 'Serverfehler beim Laden der Cards', isAdmin, csrfToken });
    }
  },
);

// GET /cards/create - Card erstellen (Admin only)
cardRouter.get('/create',
  strictLimiter,
  authenticateToken,
  requireAdmin,
  csrfProtection,
  (req, res) => {
    const isAdmin = getSsrAdmin(res);
    const csrfToken = typeof req.csrfToken === 'function' ? req.csrfToken() : null;
    const error = readErrorCode(req);
    applySsrNoCache(res, { varyCookie: true });
    return res.render('cardCreate', { isAdmin, csrfToken, error, motifs: MOTIFS, chosenMotif: 'auto' });
  },
);

// POST /cards/create - Neue Card erstellen (Admin only)
cardRouter.post('/create',
  strictLimiter,
  csrfProtection,
  celebrate({
    [Segments.BODY]: cardFormSchema,
  }),
  authenticateToken,
  requireAdmin,
  async (req, res) => {
    try {
      const published = req.body.published === 'on' || req.body.published === true;
      await cardController.createCard({ ...req.body, img_link: chosenImage(req.body), published });
      return res.redirect(303, '/cards/manage');
    } catch (error) {
      logger.error('Error creating card (SSR):', error);
      return res.redirect(303, `/cards/create?error=${errorCode(error)}`);
    }
  },
);

// POST /cards/image - Own image for a card, stored in the sizes the pages need (Admin only)
cardRouter.post('/image',
  strictLimiter,
  csrfProtection,
  authenticateToken,
  requireAdmin,
  (req, res, next) => imageUpload.single('image')(req, res, (error) => {
    if (error) return res.status(400).json({ error: error.message });
    return next();
  }),
  async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Kein Bild empfangen' });
    try {
      const img_link = await saveCardImage(req.file.buffer, { prefix: 'up', key: req.file.buffer, minWidth: 200, minHeight: 130 });
      return res.json({ img_link });
    } catch (error) {
      logger.error(`Error storing a card image: ${error.message}`);
      return res.status(400).json({ error: error.message });
    }
  },
);

// POST /cards/describe - Suggest a subtitle from the linked page; stores nothing (Admin only)
cardRouter.post('/describe',
  strictLimiter,
  csrfProtection,
  authenticateToken,
  requireAdmin,
  async (req, res) => {
    const { error, value } = describeSchema.validate(req.body ?? {});
    if (error) return res.status(400).json({ error: 'Bitte zuerst einen gültigen Link eintragen (https://…).' });
    try {
      const { subtitle } = await describeCard(value);
      return res.json({ subtitle });
    } catch (err) {
      logger.warn(`Card description failed for ${value.link}: ${describeError(err)}`);
      if (err instanceof CardDescriptionError) return res.status(422).json({ error: err.message });
      if (err.status === 429) return res.status(429).json({ error: 'Das kostenlose Gemini-Kontingent ist gerade aufgebraucht. Bitte später erneut versuchen.' });
      return res.status(502).json({ error: 'Gemini antwortet gerade nicht. Bitte später erneut versuchen.' });
    }
  },
);

// GET /cards/:id/edit - Card bearbeiten (Admin only)
cardRouter.get('/:id/edit',
  strictLimiter,
  authenticateToken,
  requireAdmin,
  csrfProtection,
  celebrate({
    [Segments.PARAMS]: Joi.object({
      id: Joi.number().integer().min(1).required(),
    }),
  }),
  async (req, res) => {
    const cardId = parseInt(req.params.id);
    const isAdmin = getSsrAdmin(res);
    const csrfToken = typeof req.csrfToken === 'function' ? req.csrfToken() : null;
    const error = readErrorCode(req);
    try {
      const card = await cardController.getCardById(cardId);
      applySsrNoCache(res, { varyCookie: true });
      // "auto" stays "auto", so the image follows when the title changes
      const drawn = motifOf(card.img_link);
      const chosenMotif = !drawn ? 'own' : (motifLink(card) === card.img_link ? 'auto' : drawn);
      return res.render('cardCreate', { isAdmin, csrfToken, card, formAction: `/cards/${cardId}/update`, error, motifs: MOTIFS, chosenMotif });
    } catch (err) {
      logger.error('Error loading card for edit:', err);
      return res.redirect(303, '/cards/manage');
    }
  },
);

// POST /cards/:id/update - Card aktualisieren (Admin only)
cardRouter.post('/:id/update',
  strictLimiter,
  csrfProtection,
  celebrate({
    [Segments.PARAMS]: Joi.object({
      id: Joi.number().integer().min(1).required(),
    }),
    [Segments.BODY]: cardFormSchema,
  }),
  authenticateToken,
  requireAdmin,
  async (req, res) => {
    const cardId = parseInt(req.params.id);
    try {
      const published = req.body.published === 'on' || req.body.published === true;
      const card = req.body.motif === 'original' ? await cardController.getCardById(cardId) : null;
      await cardController.updateCard(cardId, { ...req.body, img_link: chosenImage(req.body, card), published });
      return res.redirect(303, `/cards/manage#card-${cardId}`);
    } catch (err) {
      logger.error('Error updating card (SSR):', err);
      return res.redirect(303, `/cards/${cardId}/edit?error=${errorCode(err)}`);
    }
  },
);

// POST /cards/:id/delete - Card löschen (Admin only)
cardRouter.post('/:id/delete',
  strictLimiter,
  csrfProtection,
  celebrate({
    [Segments.PARAMS]: Joi.object({
      id: Joi.number().integer().min(1).required(),
    }),
  }),
  authenticateToken,
  requireAdmin,
  async (req, res) => {
    const cardId = parseInt(req.params.id);
    const wantsJson = req.headers.accept && req.headers.accept.includes('application/json');
    // Not the referring page: that is the edit page of the card that no longer exists
    const returnTo = '/cards/manage';

    try {
      await cardController.deleteCard(cardId);
      if (wantsJson) return res.json({ success: true, returnTo });
      return res.redirect(303, returnTo);
    } catch (error) {
      logger.error('Error deleting card (SSR):', error);
      if (wantsJson) return res.status(500).json({ error: 'Fehler beim Löschen der Card' });
      return res.redirect(303, returnTo);
    }
  },
);

export default cardRouter;
