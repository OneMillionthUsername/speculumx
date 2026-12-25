/**
 * Karl Klammer, the paperclip of the floating menu, as a chatbot (services/clippyService.js).
 *
 * CLIPPY_CHAT decides who can talk to him:
 * - admin (default): only the signed-in admin; readers get a fixed greeting without AI
 * - public: every reader. Google's terms allow this for readers in the EEA, Switzerland and the UK only with
 *   the paid service of the Gemini API, so this needs a key of a project with billing.
 * - off: nobody, the button is gone
 */
const MODES = ['off', 'admin', 'public'];

export function parseClippyMode(value) {
  const mode = String(value ?? '').trim().toLowerCase();
  return MODES.includes(mode) ? mode : 'admin';
}

export const CLIPPY = Object.freeze({
  mode: parseClippyMode(process.env.CLIPPY_CHAT),
  // Answers per day for all readers together, counted in memory
  dailyLimit: Number(process.env.CLIPPY_DAILY_LIMIT) || 200,
  // Quotas are counted per model: the small models leave the ones of the cards and the editor alone
  geminiModels: Object.freeze(['gemini-3.5-flash-lite', 'gemini-3.5-flash']),
  timeoutMs: 15_000,
});

/** What the page offers: the chat, only the fixed greeting, or nothing. */
export function clippyKind(isAdmin, mode = CLIPPY.mode) {
  if (mode === 'off') return '';
  return canUseClippy(isAdmin, mode) ? 'chat' : 'hello';
}

export function canUseClippy(isAdmin, mode = CLIPPY.mode) {
  return mode === 'public' || (mode === 'admin' && Boolean(isAdmin));
}
