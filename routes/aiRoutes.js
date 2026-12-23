import express from 'express';
import logger from '../utils/logger.js';
import { GoogleGenAI } from '@google/genai';
import { GEMINI_API_KEY } from '../config/config.js';
import { authenticateToken, requireAdmin } from '../middleware/authMiddleware.js';
import csrfProtection from '../utils/csrf.js';
import { DEFAULT_GEMINI_MODEL, FALLBACK_GEMINI_MODELS } from '../config/aiModels.js';
import { describeError, isRetryableGeminiError } from '../utils/llmErrors.js';
import { createClaudeClient, generateWithClaude } from '../services/claudeService.js';

/**
 * AI helper routes (protected admin-only endpoints).
 *
 * Primary: Anthropic Claude (services/claudeService.js), when ANTHROPIC_API_KEY is set
 * Fallback: Google Gemini via @google/genai, free tier (model chain in config/aiModels.js)
 */
const router = express.Router();

const anthropic = createClaudeClient();
const genAI = (GEMINI_API_KEY && GEMINI_API_KEY !== 'your_gemini_api_key_here') ? new GoogleGenAI({ apiKey: GEMINI_API_KEY }) : null;

// Someone waits in front of the editor, so give up earlier than the card digest does
const CLAUDE_TIMEOUT_MS = 90_000;

async function tryGemini(prompt, systemInstruction, preferredModel) {
  // The full default chain always follows the requested model, so a client
  // with an outdated cached script still reaches the current models
  const candidates = [...new Set([
    preferredModel || DEFAULT_GEMINI_MODEL,
    DEFAULT_GEMINI_MODEL,
    ...FALLBACK_GEMINI_MODELS,
  ])];
  let lastError;
  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    try {
      const response = await genAI.models.generateContent({
        model,
        contents: prompt,
        ...(systemInstruction && { config: { systemInstruction } }),
      });
      // `text` is undefined when the answer was blocked or had no text part;
      // report that as an error instead of handing the editor an empty string
      if (!response.text) {
        const reason = response.promptFeedback?.blockReason || response.candidates?.[0]?.finishReason || 'no text';
        throw new Error(`Gemini returned no text (${reason})`);
      }
      return { text: response.text, model };
    } catch (err) {
      lastError = err;
      const hasNext = i < candidates.length - 1;
      // Quota, transient 5xx, timeout or dropped connection: the next model may still answer
      if (!isRetryableGeminiError(err) || !hasNext) throw err;
      logger.warn('Gemini model unavailable, trying next', { failedModel: model, nextModel: candidates[i + 1], error: describeError(err) });
    }
  }
  throw lastError;
}

// The status decides where there is one; messages are only consulted for errors without a status
function toClientError(err) {
  const message = String(err.message || '');
  const has = (text) => !err.status && message.includes(text);
  if ([401, 403].includes(err.status) || has('API key')) {
    return { statusCode: 502, errorMessage: 'API authentication failed - check API key configuration' };
  }
  if (err.status === 402 || /credit balance/i.test(message)) {
    return { statusCode: 502, errorMessage: 'API credit exhausted - check the billing of the AI provider' };
  }
  if (err.status === 429 || has('quota')) {
    return { statusCode: 429, errorMessage: 'API quota exceeded - please try again later' };
  }
  if (err.status === 404) {
    return { statusCode: 400, errorMessage: 'Model not found or unavailable' };
  }
  return { statusCode: 500, errorMessage: 'Internal server error' };
}

// POST /api/ai/generate
router.post('/generate', csrfProtection, authenticateToken, requireAdmin, async (req, res) => {
  try {
    const { prompt, systemInstruction, model } = req.body || {};

    if (!prompt || typeof prompt !== 'string' || prompt.length > 20000) {
      return res.status(400).json({ success: false, error: 'Invalid prompt. Must be a string with max 20000 characters.' });
    }

    let aiResult;

    if (!anthropic && !genAI) {
      return res.status(503).json({ success: false, error: 'No AI provider configured - set ANTHROPIC_API_KEY' });
    }

    if (anthropic) {
      try {
        aiResult = await generateWithClaude(anthropic, {
          prompt,
          system: typeof systemInstruction === 'string' ? systemInstruction : undefined,
          timeoutMs: CLAUDE_TIMEOUT_MS,
        });
      } catch (claudeErr) {
        if (!genAI) throw claudeErr;
        logger.warn('Claude failed, falling back to Gemini', { error: describeError(claudeErr) });
      }
    }

    // Gemini fallback
    if (!aiResult) {
      const preferredGeminiModel = (typeof model === 'string' && model.trim() && !model.startsWith('claude'))
        ? model.trim()
        : DEFAULT_GEMINI_MODEL;
      aiResult = await tryGemini(prompt, systemInstruction, preferredGeminiModel);
      logger.debug('AI request served by Gemini', { model: aiResult.model });
    }

    return res.json({ success: true, data: { text: aiResult.text, model: aiResult.model } });
  } catch (err) {
    logger.error('AI generate route error', {
      error: describeError(err),
      status: err.status || err.statusCode,
      stack: err.stack,
    });

    const { statusCode, errorMessage } = toClientError(err);
    return res.status(statusCode).json({ success: false, error: errorMessage });
  }
});

export default router;
