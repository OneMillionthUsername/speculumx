import express from 'express';
import Joi from 'joi';
import { authenticateToken, requireAdmin } from '../middleware/authMiddleware.js';
import { requireJsonContent } from '../middleware/securityMiddleware.js';
import { assistEditor, MAX_MESSAGES, MAX_REQUEST_LENGTH } from '../services/editorAssistantService.js';
import csrfProtection from '../utils/csrf.js';
import { describeError } from '../utils/llmErrors.js';
import logger from '../utils/logger.js';

/**
 * POST /api/ai/assist → an answer of the AI assistant in the post editor (admin only):
 * { answer, titles, tags, html, place }, see services/editorAssistantService.js.
 * Errors carry a message for the window of the assistant.
 */
const router = express.Router();

const bodySchema = Joi.object({
  title: Joi.string().max(1000).allow('').default(''),
  tags: Joi.string().max(2000).allow('').default(''),
  html: Joi.string().allow('').default(''),
  selection: Joi.string().max(40_000).allow('').default(''),
  messages: Joi.array().min(1).max(MAX_MESSAGES).required().items(Joi.object({
    role: Joi.string().valid('user', 'ai').required(),
    text: Joi.string().trim().min(1).required()
      .when('role', { is: 'user', then: Joi.string().max(MAX_REQUEST_LENGTH), otherwise: Joi.string().max(20_000) }),
  })),
});

router.post('/assist', csrfProtection, authenticateToken, requireAdmin, requireJsonContent, async (req, res) => {
  const { error: invalid, value } = bodySchema.validate(req.body);
  if (invalid || value.messages.at(-1).role !== 'user') {
    const tooLong = invalid?.details[0].type === 'string.max';
    return res.status(400).json({ error: tooLong ? 'Das ist zu viel Text auf einmal. Bitte kürzer schreiben oder weniger markieren.' : 'Die Anfrage ist unvollständig.' });
  }
  try {
    return res.json(await assistEditor(value));
  } catch (error) {
    logger.error(`[AI] No answer in the editor: ${describeError(error)}`);
    if (error.status === 429) return res.status(429).json({ error: 'Das kostenlose Kontingent von Gemini ist gerade aufgebraucht. Bitte später noch einmal versuchen.' });
    return res.status(503).json({ error: 'Gemini hat nicht brauchbar geantwortet. Bitte noch einmal versuchen.' });
  }
});

export default router;
