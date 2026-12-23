// Easter egg of the "boxes" theme: now and then a pixel cat or a pixel dino strolls through the yellow header,
// does one thing that is typical for its kind, and leaves again.
//
// Nothing is stored in the browser, so there is no "pause" after a visit: the chance per page view is simply low.
// Adding #katze or #dino to the address sends one of them at once.

export const CHANCE = 0.08; // per page view: about 22 % for a visit of three pages
export const DELAY_SECONDS = [10, 40];

const KINDS = ['katze', 'dino'];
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

async function visit(header, kind) {
  const { PETS, SCENE_WIDTH, SCENE_HEIGHT, FEET } = await import('./pets.js');
  const pet = PETS[kind];
  const action = pet.actions[Math.floor(Math.random() * pet.actions.length)];

  // Whole sprite pixels only; the dino may reach into the gap above a low header
  const scale = Math.min(3, Math.max(2, Math.floor((header.clientHeight + 10) / SCENE_HEIGHT)));
  const canvas = document.createElement('canvas');
  canvas.className = 'visitor';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = Math.floor(header.clientWidth / scale);
  canvas.height = SCENE_HEIGHT;
  canvas.style.width = `${canvas.width * scale}px`;
  canvas.style.height = `${canvas.height * scale}px`;
  const context = canvas.getContext('2d');
  header.append(canvas);

  const draw = (scene, x, mirrored) => {
    context.clearRect(0, 0, canvas.width, canvas.height);
    scene.d.forEach((colour, i) => {
      if (!colour) return;
      const column = i % SCENE_WIDTH;
      context.fillStyle = colour;
      context.fillRect(Math.round(x) + (mirrored ? FEET - column : column - FEET), Math.floor(i / SCENE_WIDTH), 1, 1);
    });
  };

  const legs = planWalk(pet, action, canvas.width);
  const last = legs[legs.length - 1];
  let begin = null;
  let drawn = 0;
  const leave = () => {
    window.removeEventListener('resize', leave);
    canvas.remove();
  };
  window.addEventListener('resize', leave); // the header has another size now

  const frame = (now) => {
    if (!canvas.isConnected) return;
    begin ??= now;
    const time = (now - begin) / 1000;
    if (time >= last.start + last.seconds) {
      leave();
      return;
    }
    if (now - drawn >= FRAME_MS) {
      drawn = now;
      const leg = legs.findLast(l => time >= l.start) || legs[0];
      const passed = time - leg.start;
      if (leg.action) draw(action.frame(Math.min(passed, action.seconds - 0.01)), leg.from, false);
      else draw(pet.walk(passed), leg.from + (leg.to - leg.from) * (passed / leg.seconds), leg.to < leg.from);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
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
    setTimeout(() => whenVisible(header, () => { visit(header, kind).catch(() => {}); }), delay * 1000);
  };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const planned = pickVisit({ hash: window.location.hash, reducedMotion });
  if (planned) come(planned);
  window.addEventListener('hashchange', () => {
    const called = pickVisit({ hash: window.location.hash, reducedMotion: true }); // only when called by name
    if (called && !header.querySelector('.visitor')) come(called);
  });
}

if (typeof document !== 'undefined') init();
