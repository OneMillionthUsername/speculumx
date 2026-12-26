/** @jest-environment node */
import { describe, it, expect, jest, beforeAll, beforeEach, afterAll } from '@jest/globals';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const DatabaseService = { createCard: jest.fn(), updateCard: jest.fn() };
jest.unstable_mockModule('../databases/mariaDB.js', () => ({ DatabaseService }));
jest.unstable_mockModule('../utils/logger.js', () => ({
  default: { debug: () => {}, info: () => {}, warn: () => {}, error: () => {} },
}));
const safeFetch = jest.fn();
jest.unstable_mockModule('../utils/safeFetch.js', () => ({ safeFetch, bodyText: () => '' }));

const { isExternalImage, rehostCardImage, removeCardImageFiles } = await import('../services/cardImageService.js');
const { default: cardController } = await import('../controllers/cardController.js');
const { CardImageException, CardTextTooLongException } = await import('../models/customExceptions.js');

const URL_A = 'https://img.example.net/a?u=1&f=2';
const image = (width, height) => sharp({ create: { width, height, channels: 3, background: '#a4491b' } });
// Read as a buffer: sharp caches files by path, and the tests reuse the name
const metadata = file => sharp(fs.readFileSync(file)).metadata();

let mediaDir;
beforeAll(() => { mediaDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rehost-')); });
afterAll(() => { fs.rmSync(mediaDir, { recursive: true, force: true }); });
beforeEach(() => { jest.resetAllMocks(); });

const rehost = (body, options = {}) => rehostCardImage(URL_A, {
  download: async () => ({ status: 200, body }), mediaDir, mediaUrl: '/assets/media/cards', ...options,
});

describe('rehostCardImage', () => {
  it('keeps the aspect ratio, and the variants fill the frame of the home page', async () => {
    const link = await rehost(await image(1600, 900).jpeg().toBuffer());
    expect(link).toMatch(/^\/assets\/media\/cards\/ext-[0-9a-f]{12}\.webp$/);
    const stem = path.join(mediaDir, path.basename(link, '.webp'));
    expect(await metadata(`${stem}-344.webp`)).toMatchObject({ width: 551, height: 310, format: 'webp' });
    expect(await metadata(`${stem}-688.webp`)).toMatchObject({ width: 1102, height: 620 });
    expect(await metadata(`${stem}.webp`)).toMatchObject({ width: 1032, height: 581 });
    expect(await removeCardImageFiles(link, { mediaDir })).toBe(3);
  });

  it('does not enlarge small images', async () => {
    const link = await rehost(await image(200, 100).png().toBuffer());
    expect(await metadata(path.join(mediaDir, `${path.basename(link, '.webp')}-688.webp`))).toMatchObject({ width: 200, height: 100 });
  });

  it('accepts SVG and keeps animations', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="red"/></svg>');
    const link = await rehost(svg);
    const file = path.join(mediaDir, path.basename(link));
    expect((await metadata(file)).format).toBe('webp');

    const frames = await Promise.all(['#f00', '#00f'].map(background => sharp({ create: { width: 400, height: 300, channels: 3, background } }).png().toBuffer()));
    await rehost(await sharp(frames, { join: { animated: true } }).gif().toBuffer());
    expect((await metadata(file)).pages).toBe(2);
  });

  it('rejects error pages and files that are no image', async () => {
    await expect(rehost(Buffer.from('<html></html>'))).rejects.toThrow(CardImageException);
    await expect(rehostCardImage(URL_A, { mediaDir, download: async () => ({ status: 404 }) })).rejects.toThrow('HTTP 404');
  });

  it('leaves local paths alone', async () => {
    expect(isExternalImage('/assets/img/card-default.webp')).toBe(false);
    expect(isExternalImage('HTTPS://img.example.net/a.png')).toBe(true);
    expect(await rehostCardImage('/assets/img/card-default.webp')).toBe('/assets/img/card-default.webp');
    expect(safeFetch).not.toHaveBeenCalled();
  });
});

describe('saving a card whose image cannot be loaded', () => {
  const card = { title: 'T', link: 'https://example.org/a', img_link: URL_A };

  it('fails with its own error and does not store the external URL', async () => {
    safeFetch.mockResolvedValue({ status: 403, body: Buffer.alloc(0) });
    await expect(cardController.createCard(card)).rejects.toThrow(CardImageException);
    await expect(cardController.updateCard(3, card)).rejects.toThrow(CardImageException);
    expect(DatabaseService.createCard).not.toHaveBeenCalled();
    expect(DatabaseService.updateCard).not.toHaveBeenCalled();
  });
});

describe('saving a card with a text that is too long', () => {
  const card = { title: 'T', link: 'https://example.org/a', img_link: '/assets/img/card-default.webp' };

  it('names the field, also when only the database finds it too long', async () => {
    const long = { ...card, subtitle: 'x'.repeat(501) };
    await expect(cardController.createCard(long)).rejects.toMatchObject({ name: 'CardTextTooLongException', field: 'subtitle' });
    await expect(cardController.updateCard(3, long)).rejects.toThrow(CardTextTooLongException);
    expect(DatabaseService.createCard).not.toHaveBeenCalled();

    DatabaseService.createCard.mockRejectedValue(new Error('Error in createCard: (conn:1, no: 1406) Data too long for column \'link\' at row 1'));
    await expect(cardController.createCard(card)).rejects.toMatchObject({ field: 'link' });
  });
});
