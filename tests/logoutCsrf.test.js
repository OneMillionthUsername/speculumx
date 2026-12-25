/** @jest-environment node */
import { describe, it, expect, jest } from '@jest/globals';
import express from 'express';
import cookieParser from 'cookie-parser';

jest.unstable_mockModule('../controllers/adminController.js', () => ({ default: {} }));
jest.unstable_mockModule('../utils/logger.js', () => ({
  default: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {}, auth: () => {}, authEvent: () => {} },
}));

const { default: authRouter } = await import('../routes/authRoutes.js');
const { default: csrfProtection } = await import('../utils/csrf.js');
const { AUTH_COOKIE_NAME } = await import('../services/authService.js');
const request = (await import('supertest')).default;

function buildApp() {
  const app = express();
  app.use(cookieParser());
  app.use(express.urlencoded({ extended: false }));
  app.get('/page', csrfProtection, (req, res) => res.json({ token: req.csrfToken() }));
  app.use('/auth', authRouter);
  app.use((err, req, res, _next) => res.status(err.code === 'EBADCSRFTOKEN' ? 403 : 500).end());
  return app;
}

function logout(agent, body) {
  return agent.post('/auth/logout').set('Accept', 'text/html').type('form').send(body);
}

describe('POST /auth/logout', () => {
  it('logs out with the token of the page', async () => {
    const agent = request.agent(buildApp());
    const { body } = await agent.get('/page');

    const res = await logout(agent, { _csrf: body.token });

    expect(res.status).toBe(303);
    expect(res.headers.location).toBe('/');
    expect(res.headers['set-cookie'].join()).toContain(`${AUTH_COOKIE_NAME}=;`);
  });

  // With an expiry, the browser drops the cookie while the page is still open and its forms fail with 403
  it('gives the CSRF cookie no expiry', async () => {
    const res = await request(buildApp()).get('/page');
    const cookie = res.headers['set-cookie'].find((value) => value.startsWith('_csrf='));

    expect(cookie).toBeDefined();
    expect(cookie).not.toMatch(/max-age|expires/i);
  });

  it('still rejects a request without a token', async () => {
    const agent = request.agent(buildApp());
    await agent.get('/page');

    expect((await logout(agent, {})).status).toBe(403);
  });
});
