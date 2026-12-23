import Anthropic from '@anthropic-ai/sdk';
import logger from '../utils/logger.js';
import { ANTHROPIC_API_KEY } from '../config/config.js';
import { CLAUDE_EFFORT, CLAUDE_MAX_TOKENS, CLAUDE_MODEL } from '../config/aiModels.js';

/**
 * Text generation with Anthropic Claude, shared by the admin editor (routes/aiRoutes.js) and the
 * weekly card digest (services/llmService.js). Active as soon as ANTHROPIC_API_KEY is set (paid).
 */

// One retry on top of the first attempt; the SDK only repeats overloads, 429s, 5xx and dropped connections
const MAX_RETRIES = 1;

/** @returns {Anthropic|null} null when no key is configured */
export function createClaudeClient() {
  return ANTHROPIC_API_KEY ? new Anthropic({ apiKey: ANTHROPIC_API_KEY, maxRetries: MAX_RETRIES }) : null;
}

/**
 * @param {Anthropic} client
 * @param {Object} request
 * @param {string} request.prompt
 * @param {string} [request.system]
 * @param {number} [request.timeoutMs] - Limit per attempt; 0 or missing = the SDK's own limit.
 * @returns {Promise<{text: string, model: string}>} `model` is the one that wrote the answer.
 * @throws {Error} API errors of the SDK (with `status`), or when the answer is missing or incomplete.
 */
export async function generateWithClaude(client, { prompt, system, timeoutMs }) {
  const started = Date.now();
  // Thinking is always on for this model and is controlled by the effort; sampling parameters do not exist.
  // `fallbacks`: a request that a safety classifier declines by mistake is answered by another Claude model.
  const message = await client.beta.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: CLAUDE_MAX_TOKENS,
    ...(system && { system }),
    messages: [{ role: 'user', content: prompt }],
    output_config: { effort: CLAUDE_EFFORT },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
  }, timeoutMs > 0 ? { timeout: timeoutMs } : undefined);

  // A refused or cut-off answer must not end up in a post
  if (message.stop_reason !== 'end_turn') {
    const category = message.stop_details?.category ? `, ${message.stop_details.category}` : '';
    throw new Error(`Claude gave no complete answer (${message.stop_reason}${category})`);
  }
  const text = message.content.filter(block => block.type === 'text').map(block => block.text).join('');
  if (!text) throw new Error('Claude returned no text');

  const { input_tokens: input, output_tokens: output } = message.usage ?? {};
  logger.info(`AI: ${message.model} answered in ${((Date.now() - started) / 1000).toFixed(1)} s (input ${input ?? '?'}, output ${output ?? '?'} tokens)`);
  return { text, model: message.model };
}
