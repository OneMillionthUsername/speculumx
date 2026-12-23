/** @jest-environment node */
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import express from 'express';

// Claude configured, Gemini not
jest.unstable_mockModule('../config/config.js', () => ({ ANTHROPIC_API_KEY: 'k', GEMINI_API_KEY: 'your_gemini_api_key_here' }));
jest.unstable_mockModule('../middleware/authMiddleware.js', () => ({ authenticateToken: (_q, _s, next) => next(), requireAdmin: (_q, _s, next) => next() }));
jest.unstable_mockModule('../utils/csrf.js', () => ({ default: (_q, _s, next) => next() }));
jest.unstable_mockModule('../utils/logger.js', () => ({ default: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} } }));
const mockGoogleGenAI = jest.fn();
jest.unstable_mockModule('@google/genai', () => ({ GoogleGenAI: mockGoogleGenAI }));
const client = { id: 'claude' };
const mockGenerate = jest.fn();
jest.unstable_mockModule('../services/claudeService.js', () => ({ createClaudeClient: () => client, generateWithClaude: mockGenerate }));

const { default: aiRouter } = await import('../routes/aiRoutes.js');
const request = (await import('supertest')).default;
const app = express().use(express.json()).use('/api/ai', aiRouter);
const post = (body) => request(app).post('/api/ai/generate').send(body);

describe('POST /api/ai/generate (Claude)', () => {
  beforeEach(() => mockGenerate.mockReset());

  it('answers with Claude and ignores a Gemini model from a cached old script', async () => {
    mockGenerate.mockResolvedValue({ text: 'Verbessert', model: 'claude-opus-5-6' });
    const res = await post({ prompt: 'Text', systemInstruction: 'Lektor', model: 'gemini-3.8-flash' });
    expect(res.body).toEqual({ success: true, data: { text: 'Verbessert', model: 'claude-opus-5-6' } });
    expect(mockGenerate).toHaveBeenCalledWith(client, { prompt: 'Text', system: 'Lektor', timeoutMs: 90_000 });
  });

  it.each([
    [401, 'invalid x-api-key', 502, /authentication/],
    [400, 'Your credit balance is too low to access the Anthropic API', 502, /credit/],
    [429, 'rate limit for this model', 429, /quota/],
    [404, 'model: claude-x', 400, /Model not found/],
    [500, 'model overloaded', 500, /Internal server error/],
  ])('maps a %i (%s) without trying an unconfigured Gemini', async (status, message, expected, text) => {
    mockGenerate.mockRejectedValue(Object.assign(new Error(message), { status }));
    const res = await post({ prompt: 'Text' });
    expect(res.status).toBe(expected);
    expect(res.body.error).toMatch(text);
    expect(mockGoogleGenAI).not.toHaveBeenCalled();
  });
});
