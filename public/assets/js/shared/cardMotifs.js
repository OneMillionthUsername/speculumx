/*
 * Pixel images for cards, drawn in code (ESM, shared by server and browser).
 *
 * A card needs no image file: its img_link is /card-image/<motif>/<seed>, and routes/cardImageRoutes.js answers
 * with an SVG. The motif follows from the title, the seed (a hash of the title) picks colours and pattern. Nothing
 * is stored and nothing is taken from other sites.
 */

const WIDTH = 48;
const HEIGHT = 32;
const INK = '#000000';
const WHITE = '#ffffff';

class Picture {
  constructor() { this.pixels = new Array(WIDTH * HEIGHT).fill(null); }

  // Any number of rectangles [x, y, width, height] in one colour
  fill(colour, ...rects) {
    for (const [x, y, w, h] of rects) {
      for (let j = Math.max(0, y); j < Math.min(HEIGHT, y + h); j++) {
        for (let i = Math.max(0, x); i < Math.min(WIDTH, x + w); i++) this.pixels[j * WIDTH + i] = colour;
      }
    }
    return this;
  }

  // A black line around everything drawn so far
  outline() {
    const before = this.pixels.slice();
    const at = (x, y) => (x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT ? before[y * WIDTH + x] : null);
    before.forEach((colour, i) => {
      const x = i % WIDTH;
      const y = Math.floor(i / WIDTH);
      if (!colour && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) this.pixels[i] = INK;
    });
    return this;
  }
}

/* eslint-disable indent */
const DRAWINGS = {
  roboter: (p, seed) => p
    .fill('#999999', [23, 5, 2, 4], [13, 13, 3, 5], [32, 13, 3, 5]).fill('#cccccc', [16, 9, 16, 12], [16, 23, 16, 5])
    .fill('#ff3300', [22, 3, 4, 3]).fill('#999999', [18, 22, 12, 7]).outline()
    .fill(WHITE, [19, 12, 4, 4], [25, 12, 4, 4]).fill(seed % 2 ? '#003399' : '#006600', [20 + seed % 2, 13, 2, 2], [26 + seed % 2, 13, 2, 2])
    .fill(INK, [19, 18, 1, 2], [21, 18, 1, 2], [23, 18, 1, 2], [25, 18, 1, 2], [27, 18, 1, 2]).fill('#ffcc33', [21, 24, 2, 2]).fill('#33cc66', [25, 24, 2, 2]),
  gehirn: (p) => p
    .fill('#ff99cc', [15, 8, 18, 14], [17, 6, 14, 2], [13, 11, 2, 8], [33, 11, 2, 8], [18, 22, 12, 2]).fill('#cc6699', [26, 24, 4, 4]).outline()
    .fill('#993366', [24, 6, 1, 16], [17, 10, 5, 1], [17, 10, 1, 4], [19, 15, 5, 1], [16, 18, 4, 1], [27, 10, 5, 1], [31, 10, 1, 4], [25, 15, 5, 1], [28, 18, 5, 1]),
  rakete: (p) => p
    .fill('#ff3300', [21, 4, 6, 3], [15, 16, 4, 7], [29, 16, 4, 7]).fill(WHITE, [19, 7, 10, 14]).fill('#999999', [20, 21, 8, 2])
    .fill('#ff9900', [21, 23, 6, 3]).fill('#ffcc33', [23, 26, 2, 3]).outline().fill('#3399ff', [22, 10, 4, 4]),
  schlange: (p) => p
    .fill('#3366cc', [14, 24, 22, 5], [32, 16, 4, 9]).fill('#ffcc33', [18, 16, 16, 4], [16, 9, 4, 10], [16, 5, 14, 5], [28, 6, 6, 6]).outline()
    .fill(INK, [30, 7, 2, 2]).fill('#ff3300', [34, 10, 4, 1], [37, 9, 1, 1]).fill('#99ccff', [16, 26, 2, 1], [20, 26, 2, 1], [24, 26, 2, 1], [28, 26, 2, 1]),
  computer: (p) => p
    .fill('#cccccc', [9, 4, 30, 19], [20, 23, 8, 3], [14, 26, 20, 3]).outline().fill('#003333', [12, 7, 24, 13])
    .fill('#33cc66', [14, 9, 3, 1], [18, 9, 8, 1], [16, 12, 10, 1], [16, 15, 6, 1], [14, 18, 3, 1]).fill('#ffcc33', [23, 15, 5, 1]).fill('#ff3300', [35, 21, 2, 1]),
  schloss: (p) => p
    .fill('#999999', [18, 4, 12, 3], [16, 6, 4, 9], [28, 6, 4, 9]).outline().fill('#ff9900', [13, 14, 22, 14]).outline()
    .fill(INK, [22, 18, 4, 4], [23, 22, 2, 3]).fill('#ffcc66', [14, 15, 20, 1]),
  tafel: (p) => p
    .fill('#336633', [7, 3, 34, 24]).fill('#996633', [7, 27, 34, 2]).outline()
    .fill(WHITE, [12, 8, 9, 1], [13, 9, 1, 1], [14, 10, 1, 1], [15, 11, 1, 1], [14, 12, 1, 1], [13, 13, 1, 1], [12, 14, 9, 1], [24, 11, 5, 1], [31, 8, 1, 7], [31, 8, 4, 1], [34, 8, 1, 4], [31, 11, 4, 1])
    .fill('#99cc99', [12, 20, 8, 1]).fill('#ffcc33', [25, 22, 2, 2], [28, 21, 2, 3], [31, 20, 2, 4], [34, 18, 2, 6]),
  atom: (p) => p
    .fill('#99ccff', [9, 14, 30, 2], [9, 12, 2, 6], [37, 12, 2, 6], [11, 10, 6, 2], [31, 10, 6, 2], [11, 18, 6, 2], [31, 18, 6, 2], [17, 8, 14, 2], [17, 20, 14, 2],
      [23, 2, 2, 26], [21, 3, 6, 2], [21, 25, 6, 2]).fill('#ff3300', [21, 12, 6, 6]).fill('#ffcc33', [9, 13, 4, 4], [35, 13, 4, 4], [22, 2, 4, 4]).outline().fill(WHITE, [22, 13, 2, 2]),
  buch: (p) => p
    .fill('#993300', [7, 8, 34, 19]).fill(WHITE, [9, 6, 14, 19]).fill('#eeeeee', [25, 6, 14, 19]).fill('#cccccc', [23, 8, 2, 18]).outline()
    .fill('#666666', [11, 9, 10, 1], [11, 12, 8, 1], [11, 15, 10, 1], [11, 18, 8, 1], [11, 21, 10, 1], [27, 9, 8, 1], [27, 12, 10, 1], [27, 15, 8, 1], [27, 18, 10, 1], [27, 21, 8, 1]),
  tempel: (p) => p
    .fill(WHITE, [23, 3, 2, 1], [21, 4, 6, 1], [19, 5, 10, 1], [17, 6, 14, 1], [15, 7, 18, 1], [13, 8, 22, 1], [9, 9, 30, 3], [11, 12, 4, 12], [18, 12, 4, 12], [26, 12, 4, 12], [33, 12, 4, 12])
    .fill('#cccccc', [13, 12, 1, 12], [20, 12, 1, 12], [28, 12, 1, 12], [35, 12, 1, 12], [8, 24, 32, 4]).outline(),
  sprechblase: (p) => p
    .fill(WHITE, [9, 4, 30, 16], [14, 20, 6, 3], [14, 23, 3, 3]).outline().fill('#666666', [13, 8, 22, 1], [13, 12, 18, 1], [13, 16, 12, 1]),
  gamepad: (p) => p
    .fill('#666699', [10, 11, 28, 11], [8, 14, 5, 12], [35, 14, 5, 12]).outline().fill(INK, [14, 15, 6, 2], [16, 13, 2, 6])
    .fill('#ff3300', [29, 15, 2, 2]).fill('#ffcc33', [33, 13, 2, 2]).fill('#33cc66', [33, 17, 2, 2]).fill('#3399ff', [37, 15, 2, 2]).fill(WHITE, [22, 16, 2, 1], [25, 16, 2, 1]),
  weltkugel: (p) => p
    .fill('#3399ff', [17, 5, 14, 2], [14, 7, 20, 3], [12, 10, 24, 12], [14, 22, 20, 3], [17, 25, 14, 2]).outline()
    .fill('#66cc33', [17, 8, 8, 5], [15, 12, 6, 5], [27, 12, 7, 7], [25, 19, 6, 4], [18, 20, 5, 3]),
};
/* eslint-enable indent */

/** Motifs in the order of the admin form. */
export const MOTIFS = Object.freeze([
  ['roboter', 'Roboter (KI)'], ['gehirn', 'Gehirn'], ['rakete', 'Rakete (Neuerscheinung)'], ['computer', 'Computer'], ['schlange', 'Schlange (Python)'],
  ['schloss', 'Schloss (Sicherheit)'], ['tafel', 'Tafel (Mathematik)'], ['atom', 'Atom (Wissenschaft)'], ['buch', 'Buch'], ['tempel', 'Tempel (Philosophie)'],
  ['sprechblase', 'Sprechblase'], ['gamepad', 'Gamepad'], ['weltkugel', 'Weltkugel'],
].map(([id, label]) => Object.freeze({ id, label })));

// First match wins: subjects come before "something new", and that before the many AI titles.
// \b does not know umlauts, so words are bounded by "no letter or digit".
const word = (words) => new RegExp(`(?<![\\p{L}\\d])(?:${words})(?![\\p{L}\\d])`, 'iu');
const RULES = [
  ['schlange', word('python')],
  ['schloss', /security|sicherheit|leck|hacker|hacking|exploit|malware|ransomware|passw|verschlüssel|encrypt|datenschutz/i],
  ['schloss', word('leaks?|leaked|cves?|breach|kritis|backdoor')],
  ['gamepad', /spiele|videospiel|nintendo|playstation|tournament/i],
  ['gamepad', word('games?|gaming|spiel|steam|xbox')],
  ['tafel', /mathe|equation|gleichung|statisti|geometr|algebra|embedding/i],
  ['tafel', word('math|beweis|proofs?')],
  ['gehirn', /emotion|cogniti|kogniti|bewusstsein|conscious|gehirn|neuro|psycholog/i],
  ['gehirn', word('brains?|agi|grounding')],
  ['tempel', /philosoph|ethik|ethic|platon|aristotel|nietzsche|sokrates|spinoza|hegel/i],
  ['tempel', word('kant|logik|moral')],
  ['atom', /physik|physic|quanten|quantum|teilchen|biolog|chemi|astronom|weltraum|nobel|forscher|wissenschaft/i],
  ['atom', word('science|nasa|esa|cern|space')],
  ['buch', /beginner|anfänger|tutorial|notebook|lernen|bücher/i],
  ['buch', word('buch|books?|paper|survey|kurs|course|learn|guide')],
  ['sprechblase', /manifest|interview|kommentar|debatte|politik|gesellschaft|meinung/i],
  ['rakete', /stellt .*vor(?![\p{L}])|präsentiert|veröffentlicht|introducing|launch|neues? .*modell/iu],
  ['rakete', word('release|released|neon|argon')],
  ['roboter', /openai|anthropic|chatgpt|deepmind|gemini|claude|gemma|mistral|künstliche intelligenz|artificial intelligence|machine learning/i],
  ['roboter', word('ki|ai|llms?|gpt|bots?|agents?|agenten')],
  ['computer', /software|programm|linux|javascript|typescript|github|browser|entwickl|compiler|datenbank|database/i],
  ['computer', word('code|coding|rust|java|css|html|web|server|open source|api|cpu|gpu')],
];

/** The motif that fits the title, or the globe. */
export function chooseMotif(title, link = '') {
  const text = String(title || '');
  const found = RULES.find(([, pattern]) => pattern.test(text));
  if (found) return found[0];
  return /^https?:\/\/(www\.)?(x|twitter|bsky|reddit|mastodon)\./i.test(link) ? 'sprechblase' : 'weltkugel';
}

// FNV-1a, 32 bit
function hash(text) {
  let h = 0x811c9dc5;
  for (const char of String(text)) {
    h ^= char.codePointAt(0);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const isMotif = (id) => Object.hasOwn(DRAWINGS, id);

/**
 * @param {{ title: string, link?: string }} card
 * @param {string} [motif] - A motif id; anything else lets the title decide.
 * @returns {string} The img_link of the card.
 */
export function motifLink({ title, link = '' }, motif = 'auto') {
  return `/card-image/${isMotif(motif) ? motif : chooseMotif(title, link)}/${hash(title).toString(16).padStart(8, '0')}`;
}

/** The motif of an img_link made by motifLink, or null for any other image. */
export function motifOf(imgLink) {
  const match = /^\/card-image\/([a-z]+)\/[0-9a-f]{8}$/.exec(String(imgLink || ''));
  return match && isMotif(match[1]) ? match[1] : null;
}

const GROUNDS = ['#669999', '#ffcc33', '#cc9966', '#6699cc', '#cc6666', '#99cc99', '#9999cc', '#ff9966'];
const PATTERNS = [
  (x, y) => (x + y) % 6 === 0,
  (x, y) => (x % 6 === 0 && y % 6 === 0) || (x % 6 === 3 && y % 6 === 3),
  (x, y) => y % 4 === 0,
  (x, y) => (Math.floor(x / 4) + Math.floor(y / 4)) % 2 === 0,
];
const darker = (hex) => `#${[1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.88).toString(16).padStart(2, '0')).join('')}`;

/**
 * @param {string} motif
 * @param {string} seed - Eight hex digits.
 * @returns {string|null} An SVG document, or null when there is no such image.
 */
export function drawMotif(motif, seed) {
  if (!isMotif(motif) || !/^[0-9a-f]{8}$/.test(seed)) return null;
  const number = parseInt(seed, 16);
  const ground = GROUNDS[number % GROUNDS.length];
  const shade = darker(ground);
  const pattern = PATTERNS[(number >>> 8) % PATTERNS.length];
  const { pixels } = DRAWINGS[motif](new Picture(), number >>> 16);

  // One path per colour, one rectangle per run of equal pixels
  const paths = {};
  for (let y = 0; y < HEIGHT; y++) {
    const colourAt = (x) => pixels[y * WIDTH + x] || (y > 27 || pattern(x, y) ? shade : ground);
    for (let x = 0, end; x < WIDTH; x = end) {
      const colour = colourAt(x);
      for (end = x + 1; end < WIDTH && colourAt(end) === colour; end++);
      if (colour !== ground) paths[colour] = `${paths[colour] || ''}M${x} ${y}h${end - x}v1h-${end - x}z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH * 20}" height="${HEIGHT * 20}" shape-rendering="crispEdges">`
    + `<path fill="${ground}" d="M0 0h${WIDTH}v${HEIGHT}H0z"/>`
    + `${Object.entries(paths).map(([colour, d]) => `<path fill="${colour}" d="${d}"/>`).join('')}</svg>`;
}
