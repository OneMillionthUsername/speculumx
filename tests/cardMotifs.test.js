/** @jest-environment node */
import { describe, it, expect } from '@jest/globals';
import express from 'express';
import request from 'supertest';
import { MOTIFS, chooseMotif, drawMotif, motifLink, motifOf } from '../public/assets/js/shared/cardMotifs.js';
import cardImageRouter from '../routes/cardImageRoutes.js';
import { Card } from '../models/cardModel.js';
import { resolveCardImage } from '../services/cardImageService.js';

describe('drawn card images', () => {
  it.each([
    ['Python 3.15 mit neuen Datentypen', 'schlange'],
    ['Claude Leak', 'schloss'],
    ['OpenAI stellt neues Flaggschiffmodell vor', 'rakete'],
    ['Google Gemma', 'roboter'],
    ['Emotion Concepts in LLMs', 'gehirn'],
    ['Unreal Tournament 2004', 'gamepad'],
    ['Kants Ethik', 'tempel'],
    ['Bier in Wien', 'weltkugel'], // "ki", "ai" and "code" only count as whole words
  ])('%s -> %s', (title, motif) => expect(chooseMotif(title)).toBe(motif));

  it('looks at the link only when the title says nothing', () => {
    expect(chooseMotif('Etwas', 'https://x.com/a/status/1')).toBe('sprechblase');
    expect(chooseMotif('Claude Leak', 'https://x.com/a/status/1')).toBe('schloss');
  });

  it('draws every motif as a plain SVG', () => {
    for (const { id } of MOTIFS) {
      const svg = drawMotif(id, '12345678');
      expect(svg).toMatch(/^<svg [^>]+>(<path fill="#[0-9a-f]{6}" d="[MHhvz0-9 -]+"\/>)+<\/svg>$/);
    }
  });

  it('gives the same title the same image and accepts only known motifs', () => {
    const card = { title: 'Google Gemma', link: 'https://example.org' };
    expect(motifLink(card)).toBe(motifLink(card));
    expect(motifLink(card)).not.toBe(motifLink({ ...card, title: 'Google Gemma 2' }));
    expect(motifLink(card, 'buch')).toMatch(/^\/card-image\/buch\/[0-9a-f]{8}$/);
    expect(motifLink(card, 'constructor')).toBe(motifLink(card));
    expect(motifOf(motifLink(card))).toBe('roboter');
    expect(motifOf('/assets/media/cards/up-1.webp')).toBeNull();
    expect(Card.validate({ ...card, img_link: motifLink(card) }).error).toBeUndefined();
  });

  it('answers with the image, or 404', async () => {
    const app = express().use('/card-image', cardImageRouter);
    const res = await request(app).get('/card-image/rakete/12345678').expect(200).expect('Content-Type', /image\/svg\+xml/);
    expect(res.headers['cache-control']).toContain('max-age=86400');
    for (const path of ['einhorn/12345678', 'constructor/12345678', 'rakete/1', 'rakete/1234567g']) await request(app).get(`/card-image/${path}`).expect(404);
  });

  it('is the last source of the weekly digest', async () => {
    const image = await resolveCardImage({ pageUrl: 'https://example.org', title: 'Google Gemma' }, { options: {} });
    expect(image).toMatchObject({ source: 'default', img_link: expect.stringMatching(/^\/card-image\/roboter\//) });
  });
});
