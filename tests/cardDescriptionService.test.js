/** @jest-environment node */
import { describe, it, expect, jest } from '@jest/globals';

const { default: _config, ...config } = await import('../config/config.js');
jest.unstable_mockModule('../utils/logger.js', () => ({
  default: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
}));
const claude = jest.fn();
jest.unstable_mockModule('@anthropic-ai/sdk', () => ({ default: class { messages = { create: claude }; } }));
const generateContent = jest.fn();
jest.unstable_mockModule('@google/genai', () => ({ GoogleGenAI: class { models = { generateContent }; } }));
jest.unstable_mockModule('../config/config.js', () => ({ ...config, ANTHROPIC_API_KEY: 'paid', GEMINI_API_KEY: 'free' }));

const { CardDescriptionError, describeCard, extractPageContent } = await import('../services/cardDescriptionService.js');

const html = `<html><head><title>Seite &amp; Titel</title><meta property="og:description" content="Kurz gesagt."></head>
  <body><nav>Menü</nav><main><h1>Neon</h1><p>Ein <i>neues</i> Modell mit offenen Gewichten.</p><!-- alt <b>weg</b> --><script>track()</script></main><footer>Impressum</footer></body></html>`;
const page = (body = html, over = {}) => async () => ({ status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, body: Buffer.from(body), ...over });
const llm = (text) => ({ generateText: jest.fn(async () => ({ text, model: 'gemini-test' })) });
const link = 'https://www.example.org/a?b=1';

describe('extractPageContent', () => {
  it('keeps the article and drops menus, scripts and footers', () => {
    expect(extractPageContent(html)).toEqual({
      title: 'Seite & Titel', description: 'Kurz gesagt.', text: 'Neon Ein neues Modell mit offenen Gewichten.',
    });
  });
});

describe('describeCard', () => {
  it('sends the page to the model and ends the text with the source', async () => {
    const model = llm('```json\n{"subtitle":"Ein <b>offenes</b> Modell."}\n```');
    await expect(describeCard({ link, title: 'Neon' }, { fetchPage: page(), llm: model }))
      .resolves.toEqual({ subtitle: 'Ein offenes Modell. (Quelle: example.org)', model: 'gemini-test' });
    const { prompt } = model.generateText.mock.calls[0][0];
    expect(prompt).toContain('Titel der Card: Neon');
    expect(prompt).toContain('offenen Gewichten');
  });

  it('never exceeds the length of the database field', async () => {
    const { subtitle } = await describeCard({ link }, { fetchPage: page(), llm: llm(JSON.stringify({ subtitle: 'Wort '.repeat(200) })) });
    expect(subtitle.length).toBeLessThanOrEqual(500);
    expect(subtitle).toMatch(/… \(Quelle: example\.org\)$/);
  });

  it.each([
    ['an unreachable page', async () => { throw new Error('Blocked non-public address'); }, /nicht erreichbar/],
    ['an error status', page(html, { status: 403 }), /HTTP 403/],
    ['a file', page(html, { headers: { 'content-type': 'application/pdf' } }), /Datei/],
    ['a page without text', page('<html><body><script>app()</script></body></html>'), /kein lesbarer Text/],
  ])('explains %s without asking the model', async (_name, fetchPage, message) => {
    const model = llm('{"subtitle":"x"}');
    const error = await describeCard({ link }, { fetchPage, llm: model }).catch(e => e);
    expect(error).toBeInstanceOf(CardDescriptionError);
    expect(error.message).toMatch(message);
    expect(model.generateText).not.toHaveBeenCalled();
  });

  it('reports a page the model found empty', async () => {
    await expect(describeCard({ link }, { fetchPage: page(), llm: llm('{"subtitle":""}') })).rejects.toBeInstanceOf(CardDescriptionError);
  });

  it('uses Gemini only, even when a Claude key is configured', async () => {
    generateContent.mockResolvedValue({ text: '{"subtitle":"Kostenlos."}' });
    const { subtitle } = await describeCard({ link }, { fetchPage: page() });
    expect(subtitle).toBe('Kostenlos. (Quelle: example.org)');
    expect(claude).not.toHaveBeenCalled();
  });
});
