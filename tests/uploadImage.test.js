/** @jest-environment node */
import express from 'express';
import request from 'supertest';
import sharp from 'sharp';
import { describe, it, expect } from '@jest/globals';
import { imageUpload } from '../middleware/uploadMiddleware.js';
import { validateMediaUpload } from '../middleware/validationMiddleware.js';
import { optimizeUploadImage, UploadImageError } from '../utils/uploadImage.js';

const plain = (width, height, background = 'red') => sharp({ create: { width, height, channels: 3, background } });
const animation = async (width, height, count) => {
  const frames = await Promise.all(Array.from({ length: count }, (_, i) => plain(width, height, { r: i * 40, g: 0, b: 0 }).png().toBuffer()));
  return sharp(frames, { join: { animated: true } }).gif().toBuffer();
};

describe('uploaded images', () => {
  it('scales down to 1600 px and stores WebP', async () => {
    const { data, width, height } = await optimizeUploadImage(await plain(2000, 1000).jpeg().toBuffer());
    expect([width, height]).toEqual([1600, 800]);
    expect((await sharp(data).metadata()).format).toBe('webp');
  });

  it('reads AVIF', async () => {
    const { width, height } = await optimizeUploadImage(await plain(60, 40).avif({ effort: 0 }).toBuffer());
    expect([width, height]).toEqual([60, 40]);
  });

  it('keeps the frames of an animated GIF', async () => {
    const { data, width, height } = await optimizeUploadImage(await animation(60, 40, 3));
    expect([width, height]).toEqual([60, 40]);
    expect((await sharp(data).metadata()).pages).toBe(3);
  });

  it('refuses an animation that is too large', async () => {
    await expect(optimizeUploadImage(await animation(60, 40, 3), { maxAnimationPixels: 7000 })).rejects.toThrow(UploadImageError);
  });
});

describe('accepted files', () => {
  const app = express();
  app.post('/', imageUpload.single('image'), validateMediaUpload, (req, res) => res.json({ mime: req.detectedFileType.mime }));
  app.use((error, _req, res, _next) => res.status(400).json({ error: error.message }));
  const send = (buffer, filename, contentType) => request(app).post('/').attach('image', buffer, { filename, contentType });

  it.each([
    ['gif', 'image/gif', 'bild.gif'],
    ['avif', 'image/avif', 'bild.avif'],
    ['jpeg', 'image/jpeg', 'bild.jfif'],
  ])('takes %s', async (format, mime, name) => {
    const res = await send(await plain(20, 20).toFormat(format).toBuffer(), name, mime);
    expect(res.body).toEqual({ mime });
  });

  it('refuses a file that only claims to be an image', async () => {
    expect((await send(Buffer.from('<svg></svg>'), 'bild.gif', 'image/gif')).status).toBe(400);
  });
});
