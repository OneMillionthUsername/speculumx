import express from 'express';
import Joi from 'joi';
import { canUseClippy } from '../config/clippy.js';
import { requireJsonContent } from '../middleware/securityMiddleware.js';
import { decodeHtmlEntities } from '../public/assets/js/shared/text.js';
import { askClippy, ClippyTiredError, MAX_MESSAGES, MAX_QUESTION_LENGTH } from '../services/clippyService.js';
import csrfProtection from '../utils/csrf.js';
import { clippyLimiter } from '../utils/limiters.js';
import { describeError } from '../utils/llmErrors.js';
import logger from '../utils/logger.js';

/**
 * POST /api/clippy → an answer of Karl Klammer: { answer, posts: [{ title, url }] }.
 * Errors carry a message that he can say in his balloon.
 */
const clippyRouter = express.Router();

const bodySchema = Joi.object({
  path: Joi.string().max(300).allow('').default(''),
  messages: Joi.array().min(1).max(MAX_MESSAGES).required().items(Joi.object({
    role: Joi.string().valid('user', 'clippy').required(),
    text: Joi.string().trim().min(1).required()
      .when('role', { is: 'user', then: Joi.string().max(MAX_QUESTION_LENGTH), otherwise: Joi.string().max(2000) }),
  })),
});

// The input middleware has escaped every string for HTML; the model gets what the reader typed
function readBody(body) {
  const messages = Array.isArray(body?.messages)
    ? body.messages.map(message => ({ role: message?.role, text: typeof message?.text === 'string' ? decodeHtmlEntities(message.text) : message?.text }))
    : body?.messages;
  const { error, value } = bodySchema.validate({ path: body?.path, messages });
  return error || value.messages.at(-1).role !== 'user' ? null : value;
}

const onlyWhereAllowed = (req, res, next) => (canUseClippy(res.locals.isAdmin)
  ? next()
  : res.status(404).json({ error: 'Karl Klammer hat gerade Pause.' }));

clippyRouter.post('/', onlyWhereAllowed, clippyLimiter, csrfProtection, requireJsonContent, async (req, res) => {
  const request = readBody(req.body);
  if (!request) {
    return res.status(400).json({ error: `Das habe ich nicht verstanden. Eine Frage darf höchstens ${MAX_QUESTION_LENGTH} Zeichen haben.` });
  }
  try {
    return res.json(await askClippy(request));
  } catch (error) {
    if (error instanceof ClippyTiredError) {
      logger.warn('[CLIPPY] Daily limit reached');
      return res.status(429).json({ error: 'Für heute bin ich ganz verbogen. Komm morgen wieder.' });
    }
    logger.error(`[CLIPPY] No answer: ${describeError(error)}`);
    return res.status(503).json({ error: 'Mir fällt gerade nichts ein. Versuch es in einer Minute noch einmal.' });
  }
});

export default clippyRouter;
