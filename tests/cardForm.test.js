/** @jest-environment jsdom */
import fs from 'fs';
import path from 'path';
import ejs from 'ejs';
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import { MOTIFS } from '../public/assets/js/shared/cardMotifs.js';

const makeApiRequest = jest.fn();
jest.unstable_mockModule('../public/assets/js/api.js', () => ({ makeApiRequest }));
const { initializeCardForm } = await import('../public/assets/js/card-form.js');

const file = path.join(process.cwd(), 'views/cardCreate.ejs');
const el = (id) => document.getElementById(id);
const describeClick = async () => {
  el('card-describe-btn').click();
  await new Promise(resolve => setTimeout(resolve, 0));
};

beforeEach(() => {
  makeApiRequest.mockReset();
  const card = { id: 5, title: 'Neon', subtitle: 'Check it out', link: 'https://example.org/a', img_link: '/card-image/buch/1' };
  document.body.innerHTML = ejs.render(fs.readFileSync(file, 'utf8'), { isAdmin: true, card, motifs: MOTIFS, chosenMotif: 'auto', csrfToken: 't' });
  initializeCardForm();
});

describe('suggested subtitle in the card form', () => {
  it('fills the field and can bring the previous text back', async () => {
    expect(el('card-describe').hidden).toBe(false);
    makeApiRequest.mockResolvedValue({ success: true, data: { subtitle: 'Neuer Text' } });
    await describeClick();
    expect(makeApiRequest).toHaveBeenCalledWith('/cards/describe', { method: 'POST', body: JSON.stringify({ title: 'Neon', link: 'https://example.org/a' }) });
    expect(el('subtitle').value).toBe('Neuer Text');
    el('card-describe-undo').click();
    expect(el('subtitle').value).toBe('Check it out');
    expect(el('card-describe-undo').hidden).toBe(true);
  });

  it('keeps the text and shows the reason when it fails', async () => {
    makeApiRequest.mockResolvedValue({ success: false, error: 'HTTP 403' });
    await describeClick();
    expect(el('subtitle').value).toBe('Check it out');
    expect(el('card-describe-status').textContent).toContain('HTTP 403');
    expect(el('card-describe-btn').disabled).toBe(false);
  });

  it('asks for the link first', async () => {
    el('link').value = '';
    await describeClick();
    expect(makeApiRequest).not.toHaveBeenCalled();
    expect(el('card-describe-status').textContent).toContain('Link');
  });
});
