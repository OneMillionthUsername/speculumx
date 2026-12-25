// Easter egg of the "boxes" theme: now and then a pixel cat or a pixel dino strolls through the yellow header,
// does one thing that is typical for its kind, and leaves again. Or a ghost flies across the window.
//
// Nothing is stored in the browser, so there is no "pause" after a visit: every page view draws lots anew.
// Adding #katze, #dino or #geist to the address sends one of them at once.

export const CHANCE = 0.25; // per page view: about 58 % for a visit of three pages
export const DELAY_SECONDS = [2, 3];

const KINDS = ['katze', 'dino', 'geist'];
const FRAME_MS = 45; // the figures move in steps, more frames would not show

/**
 * Decides whether somebody comes on this page view.
 * @param {{ hash?: string, reducedMotion?: boolean, random?: () => number }} [options]
 * @returns {{ kind: string, delay: number }|null} delay in seconds
 */
export function pickVisit({ hash = '', reducedMotion = false, random = Math.random } = {}) {
  const called = hash.replace('#', '').toLowerCase();
  if (KINDS.includes(called)) return { kind: called, delay: 0.5 };
  if (reducedMotion || random() >= CHANCE) return null;
  const [min, max] = DELAY_SECONDS;
  return { kind: KINDS[Math.floor(random() * KINDS.length)], delay: min + random() * (max - min) };
}

/**
 * The way through the header: in from the right, a few steps back, the action, out again.
 * @param {{ speed: number }} pet
 * @param {{ seconds: number, shift?: number }} action
 * @param {number} width header width in sprite pixels
 * @param {() => number} [random]
 * @returns {Array<{ start: number, seconds: number, from: number, to: number, action: boolean }>}
 */
export function planWalk(pet, action, width, random = Math.random) {
  const far = width * (width > 300 ? 0.66 : 0.4) + random() * width * 0.1; // right of the title where there is room
  const stage = Math.min(far + width * 0.12 + 12, width - 62);
  const stops = [
    { from: width + 30, to: far },
    { from: far, to: stage },
    { from: stage, to: stage + (action.shift || 0), action: true },
    { from: stage + (action.shift || 0), to: width + 45 },
  ];
  let start = 0;
  return stops.map(({ from, to, action: acting = false }) => {
    const seconds = acting ? action.seconds : Math.abs(to - from) / pet.speed;
    const leg = { start, seconds, from, to, action: acting };
    start += seconds;
    return leg;
  });
}

/**
 * The way of the ghost across the window: a wavy line at reading height, with a stop on the way for its act.
 * @param {{ width: number, height: number, size: number, act: string, random?: () => number }} options pixels
 * @returns {{ seconds: number, mirrored: boolean, at: (time: number) => { x: number, y: number, acting: boolean } }}
 *   x and y are the centre of the ghost
 */
export function planFlight({ width, height, size, act, random = Math.random }) {
  const mirrored = random() < 0.5; // from the right
  const flight = Math.min(8, Math.max(4.5, width / 220)); // seconds without the stop
  const pause = act === 'looping' ? 1.4 : 2;
  const stop = flight * (0.4 + random() * 0.15);
  const level = height * (0.3 + random() * 0.3);
  const wave = Math.min(height * 0.08, 45);
  return {
    seconds: flight + pause,
    mirrored,
    at(time) {
      const acting = time >= stop && time < stop + pause;
      const flown = time < stop ? time : Math.max(stop, time - pause);
      const way = -size + (width + 2 * size) * (flown / flight);
      let x = way;
      let y = level + Math.sin(flown * 2.2) * wave;
      if (acting && act === 'looping') {
        const angle = ((time - stop) / pause) * 2 * Math.PI;
        const radius = Math.min(80, height * 0.15);
        x += Math.sin(angle) * radius;
        y += (Math.cos(angle) - 1) * radius;
      } else if (acting) {
        y += Math.sin((time - stop) * 5) * 4;
      }
      return { x: mirrored ? width - x : x, y, acting };
    },
  };
}

function createCanvas(width, height, scale) {
  const canvas = document.createElement('canvas');
  canvas.className = 'visitor';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = width;
  canvas.height = height;
  canvas.style.width = `${width * scale}px`;
  canvas.style.height = `${height * scale}px`;
  return canvas;
}

/**
 * Takes the title apart, so that the letters in the way can be trodden flat. Only the lowest line is within reach.
 * @param {HTMLElement} title
 * @param {number} ground lower edge of the header, in the window
 * @returns {{ press: (from: number, to: number) => void, restore: () => void }} from and to in the window
 */
function loosenLetters(title, ground) {
  const text = title.textContent;
  const parts = text.split(/(\s+)/).map((word) => {
    if (!word.trim()) return word;
    const box = document.createElement('span'); // keeps the word in one line
    box.className = 'brand-word';
    box.append(...Array.from(word, (letter) => {
      const span = document.createElement('span');
      span.className = 'brand-letter';
      span.textContent = letter;
      return span;
    }));
    return box;
  });
  title.replaceChildren(...parts);
  const letters = Array.from(title.querySelectorAll('.brand-letter'), (span) => {
    const { left, right, bottom } = span.getBoundingClientRect();
    return { span, left, right, bottom };
  });
  const lowest = Math.max(...letters.map(l => l.bottom));
  const reachable = letters.filter(l => l.bottom > lowest - 5);
  title.style.setProperty('--fall', `${Math.round(ground - lowest)}px`);
  return {
    press(from, to) {
      for (const { span, left, right } of reachable) span.classList.toggle('is-flat', right > from && left < to);
    },
    restore() {
      title.style.removeProperty('--fall');
      title.textContent = text;
    },
  };
}

/** Calls draw(time) until the time is up or the window changes its size, then removes the canvas and calls done(). */
function perform(canvas, seconds, draw, done = () => {}) {
  let begin = null;
  let drawn = 0;
  const leave = () => {
    window.removeEventListener('resize', leave);
    canvas.remove();
    done();
  };
  window.addEventListener('resize', leave);
  const frame = (now) => {
    if (!canvas.isConnected) return;
    begin ??= now;
    const time = (now - begin) / 1000;
    if (time >= seconds) {
      leave();
      return;
    }
    if (now - drawn >= FRAME_MS) {
      drawn = now;
      draw(time);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** Cat and dino: a walk along the lower edge of the header */
async function walk(header, kind) {
  const { PETS, SCENE_WIDTH, SCENE_HEIGHT, FEET } = await import('./pets.js');
  if (header.querySelector('.visitor')) return; // one at a time, they would share the letters
  const pet = PETS[kind];
  const action = pet.actions[Math.floor(Math.random() * pet.actions.length)];

  // Whole sprite pixels only; the dino may reach into the gap above a low header
  const scale = Math.min(3, Math.max(2, Math.floor((header.clientHeight + 10) / SCENE_HEIGHT)));
  const canvas = createCanvas(Math.floor(header.clientWidth / scale), SCENE_HEIGHT, scale);
  const context = canvas.getContext('2d');
  header.append(canvas);

  const legs = planWalk(pet, action, canvas.width);
  const last = legs[legs.length - 1];

  // Where the title leaves no room beside it, the animal walks in front and treads the letters flat
  const title = header.querySelector('.brand');
  const edge = canvas.getBoundingClientRect();
  const nearest = edge.left + (Math.min(...legs.map(l => l.to)) - FEET) * scale;
  const letters = title && nearest < title.getBoundingClientRect().right ? loosenLetters(title, edge.bottom) : null;
  if (letters) canvas.classList.add('visitor--front');

  const draw = (scene, x, mirrored) => {
    context.clearRect(0, 0, canvas.width, canvas.height);
    let from = Infinity;
    let to = -Infinity;
    scene.d.forEach((colour, i) => {
      if (!colour) return;
      const column = i % SCENE_WIDTH;
      context.fillStyle = colour;
      const left = Math.round(x) + (mirrored ? FEET - column : column - FEET);
      const row = Math.floor(i / SCENE_WIDTH);
      context.fillRect(left, row, 1, 1);
      if (row < SCENE_HEIGHT / 2) return; // what flies above does not tread on anything
      from = Math.min(from, left);
      to = Math.max(to, left + 1);
    });
    letters?.press(edge.left + from * scale, edge.left + to * scale);
  };

  perform(canvas, last.start + last.seconds, (time) => {
    const leg = legs.findLast(l => time >= l.start) || legs[0];
    const passed = time - leg.start;
    if (leg.action) draw(action.frame(Math.min(passed, action.seconds - 0.01)), leg.from, false);
    else draw(pet.walk(passed), leg.from + (leg.to - leg.from) * (passed / leg.seconds), leg.to < leg.from);
  }, () => letters?.restore());
}

/** The ghost: once across the window */
async function fly() {
  const { ghostFrame, GHOST_ACTS, SCENE_WIDTH, SCENE_HEIGHT } = await import('./pets.js');
  const act = GHOST_ACTS[Math.floor(Math.random() * GHOST_ACTS.length)];
  const scale = window.innerWidth < 760 ? 2 : 4;
  const canvas = createCanvas(SCENE_WIDTH, SCENE_HEIGHT, scale);
  canvas.classList.add('visitor--flying');
  const context = canvas.getContext('2d');
  document.body.append(canvas);

  const flight = planFlight({ width: document.documentElement.clientWidth, height: window.innerHeight, size: 25 * scale, act });
  const colours = getComputedStyle(document.documentElement);
  perform(canvas, flight.seconds, (time) => {
    const { x, y, acting } = flight.at(time);
    // The sheet has the colour of the page's boxes and the ink that of the text: white by day, black by night
    const dye = {
      '#ffffff': colours.getPropertyValue('--surface').trim(),
      '#cccccc': colours.getPropertyValue('--box-head').trim(), // folds
      '#000000': colours.getPropertyValue('--text').trim(),
    };
    context.clearRect(0, 0, canvas.width, canvas.height);
    ghostFrame(time, { act: act === 'katze' || acting ? act : null, mirrored: flight.mirrored }).d.forEach((colour, i) => {
      if (!colour) return;
      const column = i % SCENE_WIDTH;
      context.fillStyle = dye[colour] || colour;
      context.fillRect(flight.mirrored ? SCENE_WIDTH - 1 - column : column, Math.floor(i / SCENE_WIDTH), 1, 1);
    });
    const middle = 33.5 * scale; // the ghost stands left of the middle of its scene
    const left = x - (flight.mirrored ? SCENE_WIDTH * scale - middle : middle);
    canvas.style.transform = `translate(${Math.round(left)}px, ${Math.round(y - (SCENE_HEIGHT / 2) * scale)}px)`;
  });
}

/** Starts the visit once the header can be seen, so nobody performs above a reader who has scrolled down. */
function whenVisible(header, start) {
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    start();
  }, { threshold: 0.6 });
  observer.observe(header);
}

function init() {
  const header = document.querySelector('.page:not(.page--wide) > .site-header'); // not on admin pages
  if (!header) return;
  const come = ({ kind, delay }) => {
    setTimeout(() => {
      if (kind === 'geist') fly().catch(() => {});
      else whenVisible(header, () => { walk(header, kind).catch(() => {}); });
    }, delay * 1000);
  };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const planned = pickVisit({ hash: window.location.hash, reducedMotion });
  if (planned) come(planned);
  window.addEventListener('hashchange', () => {
    const called = pickVisit({ hash: window.location.hash, reducedMotion: true }); // only when called by name
    if (called && !document.querySelector('.visitor')) come(called);
  });
}

if (typeof document !== 'undefined') init();
