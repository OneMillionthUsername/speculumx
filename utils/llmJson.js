/**
 * Parses the JSON object in an LLM answer; models sometimes wrap it in a code fence or add a sentence.
 * @param {string} text
 * @returns {any}
 * @throws {Error} When the answer contains no JSON.
 */
export function extractJson(text) {
  const cleaned = String(text).replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end <= start) throw new Error('LLM answer contains no JSON');
    return JSON.parse(cleaned.slice(start, end + 1));
  }
}
