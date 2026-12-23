/** @jest-environment node */
import fs from 'fs';
import path from 'path';
import { describe, it, expect } from '@jest/globals';
import { CHANCE, DELAY_SECONDS, pickVisit, planFlight, planWalk } from '../public/assets/js/themes/boxes/visitors.js';
import { GHOST_ACTS, ghostFrame, PETS, SCENE_HEIGHT, SCENE_WIDTH } from '../public/assets/js/themes/boxes/pets.js';
import { THEMES } from '../config/themes.js';

const sequence = (...values) => () => values.shift();

describe('pickVisit', () => {
  it('lets somebody in only below the chance, after a delay', () => {
    expect(pickVisit({ random: sequence(CHANCE) })).toBeNull();
    expect(pickVisit({ random: sequence(0, 0, 0) })).toEqual({ kind: 'katze', delay: DELAY_SECONDS[0] });
    expect(pickVisit({ random: sequence(CHANCE - 0.001, 0.99, 1) })).toEqual({ kind: 'geist', delay: DELAY_SECONDS[1] });
    expect(pickVisit({ random: sequence(0, 0.5, 0) })).toMatchObject({ kind: 'dino' });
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

describe('geist', () => {
  it('draws every frame of every act, and writes legibly in both directions', () => {
    for (const act of [null, ...GHOST_ACTS]) {
      for (let t = 0; t < 3; t += 0.05) {
        const { d } = ghostFrame(t, { act });
        expect(d.filter(Boolean).length).toBeGreaterThan(300);
        expect(d.filter(Boolean).every(c => /^#[0-9a-f]{6}$/.test(c))).toBe(true);
      }
    }
    const row = (mirrored) => ghostFrame(0, { act: 'buh', mirrored }).d.slice(8 * SCENE_WIDTH, 9 * SCENE_WIDTH).slice(48).map(c => (c === '#000000' ? '#' : '.')).join('');
    const word = row(false).replace(/^\.+|\.+$/g, '');
    expect(row(true).replace(/^\.+|\.+$/g, '')).toBe([...word].reverse().join(''));
  });

  it.each([[375, 700], [1440, 900], [2560, 1300]])('crosses a window of %i x %i once and stays inside its height', (width, height) => {
    for (const act of GHOST_ACTS) {
      for (const side of [0, 0.9]) {
        const values = [side, 0.5, 0.5];
        const flight = planFlight({ width, height, size: 100, act, random: () => values.shift() });
        const [first, last] = [flight.at(0), flight.at(flight.seconds)];
        expect(Math.min(first.x, last.x)).toBeCloseTo(-100);
        expect(Math.max(first.x, last.x)).toBeCloseTo(width + 100);
        expect(first.x < last.x).toBe(!flight.mirrored);
        expect(flight.seconds).toBeLessThan(11);
        let before = first;
        for (let t = 0; t <= flight.seconds; t += 0.02) {
          const now = flight.at(t);
          expect(now.y).toBeGreaterThan(0);
          expect(now.y).toBeLessThan(height);
          expect(Math.abs(now.x - before.x)).toBeLessThan(width / 20); // no jumps
          before = now;
        }
      }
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
