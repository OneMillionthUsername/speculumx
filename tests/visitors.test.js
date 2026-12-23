/** @jest-environment node */
import fs from 'fs';
import path from 'path';
import { describe, it, expect } from '@jest/globals';
import { CHANCE, DELAY_SECONDS, pickVisit, planWalk } from '../public/assets/js/themes/boxes/visitors.js';
import { PETS, SCENE_HEIGHT, SCENE_WIDTH } from '../public/assets/js/themes/boxes/pets.js';
import { THEMES } from '../config/themes.js';

const sequence = (...values) => () => values.shift();

describe('pickVisit', () => {
  it('lets somebody in only below the chance, after a delay', () => {
    expect(pickVisit({ random: sequence(CHANCE) })).toBeNull();
    expect(pickVisit({ random: sequence(0, 0, 0) })).toEqual({ kind: 'katze', delay: DELAY_SECONDS[0] });
    expect(pickVisit({ random: sequence(CHANCE - 0.001, 0.99, 1) })).toEqual({ kind: 'dino', delay: DELAY_SECONDS[1] });
  });

  it('stays away with reduced motion, unless called by name', () => {
    expect(pickVisit({ reducedMotion: true, random: () => 0 })).toBeNull();
    expect(pickVisit({ hash: '#dino', reducedMotion: true })).toMatchObject({ kind: 'dino' });
    expect(pickVisit({ hash: '#Katze', random: () => 1 })).toMatchObject({ kind: 'katze' });
    expect(pickVisit({ hash: '#fundstuecke', random: () => 1 })).toBeNull();
  });
});

describe.each(Object.entries(PETS))('%s', (_kind, pet) => {
  it('has five actions with different names', () => {
    expect(new Set(pet.actions.map(a => a.name)).size).toBe(5);
  });

  it('draws every frame of the walk and of all actions', () => {
    const frames = [];
    for (let t = 0; t < 2; t += 0.05) frames.push(pet.walk(t));
    for (const action of pet.actions) for (let t = 0; t < action.seconds; t += 0.05) frames.push(action.frame(t));
    for (const { d } of frames) {
      expect(d).toHaveLength(SCENE_WIDTH * SCENE_HEIGHT);
      const colours = d.filter(Boolean);
      expect(colours.length).toBeGreaterThan(150);
      expect(colours.every(c => /^#[0-9a-f]{6}$/.test(c))).toBe(true);
    }
  });

  it.each([170, 460, 1200])('comes from the right and leaves on the right of a header %i pixels wide', (width) => {
    for (const action of pet.actions) {
      const legs = planWalk(pet, action, width, () => 0.5);
      expect(legs[0].from).toBeGreaterThan(width);
      expect(legs.at(-1).to).toBeGreaterThan(width);
      legs.slice(1).forEach((leg, i) => {
        expect(leg.from).toBe(legs[i].to);
        expect(leg.start).toBeCloseTo(legs[i].start + legs[i].seconds);
      });
      const acting = legs.find(l => l.action);
      expect(acting.from).toBeGreaterThan(0);
      expect(acting.to).toBeLessThan(width);
      expect(legs.at(-1).start + legs.at(-1).seconds).toBeLessThan(45);
    }
  });
});

it('is loaded by the boxes theme only, stores nothing, and its files exist', () => {
  const src = '/assets/js/themes/boxes/visitors.js';
  expect(THEMES.boxes.scripts).toContain(src);
  expect(THEMES.soft.scripts).not.toContain(src);
  for (const script of THEMES.boxes.scripts) expect(fs.existsSync(path.resolve('public', `.${script}`))).toBe(true);
  expect(fs.readFileSync(path.resolve('public', `.${src}`), 'utf8')).not.toMatch(/localStorage|sessionStorage|document\.cookie/);
});
