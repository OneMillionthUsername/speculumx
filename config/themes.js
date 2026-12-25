/**
 * Theme registry.
 *
 * A theme bundles everything that differs between two looks of the blog:
 * web fonts, stylesheets, extra scripts and the navbar partial (plus, optionally, a sidebar and a footer). views/layout.ejs reads the
 * active theme from `res.locals.theme` and renders only what the registry lists, so the
 * views themselves stay theme-agnostic.
 *
 * Add a theme: put its CSS below public/assets/css/themes/<id>/, add an entry to THEMES and
 * select it with BLOG_THEME=<id>.
 * Add a backdrop to an existing theme: add a [data-backdrop="<id>"] block to that theme's
 * backdrops.css and list the id in its `backdrops`. A backdrop that uses a photograph carries a
 * `credit: { author, license, url }`, which the footer shows (see scripts/import-backdrop-photos.mjs).
 *
 * Optional fields:
 *   sidebar, footer  partials; a theme with a sidebar gets its data from middleware/sidebarMiddleware.js
 *   postsOnHome      the home page is the complete, paginated post list; /posts leads there and the archive
 *                    is an index of all posts by year
 *   cardsPerPage     cards shown at a time in the sidebar
 *   darkMode         the theme's CSS has a [data-scheme="dark"] block; views/layout.ejs sets the attribute
 */

const FONTS_RADICAL = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:ital,wght@0,300;0,400;0,500;1,300&family=Cormorant+Garamond:ital,wght@0,300;0,600;1,300&display=swap';

// Fraunces ships "SOFT" (rounded terminals) and "WONK" axes; DM Mono is used for small UI labels.
const FONTS_SOFT = 'https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT,WONK@0,9..144,300..700,0..100,0..1;1,9..144,300..700,0..100,0..1&family=DM+Mono:wght@400;500&display=swap';

export const THEMES = Object.freeze({
  // Bordered boxes on a solid colour, after the CSS layouts of the early 2000s. System fonts only.
  // It fills the variables of the soft theme, so the editor's design elements and the admin pages are shared.
  boxes: Object.freeze({
    id: 'boxes',
    label: 'Kästen',
    fontsUrl: null,
    colorScheme: 'light dark',
    darkMode: true,
    stylesheets: Object.freeze([
      '/assets/css/themes/boxes/tokens.css',
      '/assets/css/themes/boxes/base.css',
      '/assets/css/themes/soft/content.css',
      '/assets/css/themes/soft/admin.css',
      '/assets/css/themes/boxes/pages.css',
      '/assets/css/themes/boxes/clippy.css',
    ]),
    scripts: Object.freeze(['/assets/js/themes/soft/navigation.js', '/assets/js/themes/boxes/scheme.js', '/assets/js/themes/boxes/visitors.js']),
    navbar: 'partials/boxes/navbar',
    sidebar: 'partials/boxes/sidebar',
    footer: 'partials/boxes/footer',
    clippyScript: '/assets/js/themes/boxes/clippy.js', // only loaded for readers who may use him (config/clippy.js)
    postsOnHome: true,
    cardsPerPage: 3,
    prismStylesheet: null, // pages.css ships its own syntax colours
    tinymceContentCss: false,
    backdrops: Object.freeze([]),
    defaultBackdrop: null,
  }),

  // The original dark theme (public/assets/css/main.css). Kept unchanged; content.css only adds the
  // editor's design elements (side images, boxes, ornaments, …) in its look.
  radical: Object.freeze({
    id: 'radical',
    label: 'Radical',
    fontsUrl: FONTS_RADICAL,
    colorScheme: null, // unchanged look: no color-scheme meta, as before
    stylesheets: Object.freeze(['/assets/css/main.css', '/assets/css/content.css']),
    scripts: Object.freeze([]),
    navbar: 'partials/navbar',
    prismStylesheet: '/assets/css/prism-okaidia.min.css',
    tinymceContentCss: true,
    backdrops: Object.freeze([]),
    defaultBackdrop: null,
  }),

  // Soft, matte, light look after css_styles/farbpalette.html with exchangeable backdrops.
  soft: Object.freeze({
    id: 'soft',
    label: 'Soft',
    fontsUrl: FONTS_SOFT,
    colorScheme: 'light',
    stylesheets: Object.freeze([
      '/assets/css/themes/soft/tokens.css',
      '/assets/css/themes/soft/backdrops.css',
      '/assets/css/themes/soft/base.css',
      '/assets/css/themes/soft/components.css',
      '/assets/css/themes/soft/pages.css',
      '/assets/css/themes/soft/content.css',
      '/assets/css/themes/soft/admin.css',
    ]),
    scripts: Object.freeze(['/assets/js/themes/soft/navigation.js']),
    navbar: 'partials/navbarSoft',
    prismStylesheet: null, // pages.css ships its own muted syntax colours
    tinymceContentCss: false,
    backdrops: Object.freeze([
      // The herbst variants share one palette and differ by their photograph (Pexels License)
      Object.freeze({ id: 'herbst', label: 'Herbst – Allee', credit: Object.freeze({ author: 'Frans van Heerden', license: 'Pexels License', url: 'https://www.pexels.com/photo/empty-road-2054397/' }) }),
      Object.freeze({ id: 'herbst-himmel', label: 'Herbst – Straße unter blauem Himmel', credit: Object.freeze({ author: 'Tim Gouw', license: 'Pexels License', url: 'https://www.pexels.com/photo/street-road-near-green-and-yellow-trees-67517/' }) }),
      Object.freeze({ id: 'herbst-wald', label: 'Herbst – Waldweg im Licht', credit: Object.freeze({ author: 'Artem Saranin', license: 'Pexels License', url: 'https://www.pexels.com/photo/photo-of-a-pathway-in-a-forest-1496373/' }) }),
      Object.freeze({ id: 'herbst-baeume', label: 'Herbst – Gelber Laubgang', credit: Object.freeze({ author: 'Min An', license: 'Pexels License', url: 'https://www.pexels.com/photo/scenic-view-of-the-forest-during-sunrise-1006121/' }) }),
      Object.freeze({ id: 'winter', label: 'Winter' }),
      Object.freeze({ id: 'nebel', label: 'Nebel' }),
      Object.freeze({ id: 'fruehling', label: 'Frühling' }),
      Object.freeze({ id: 'sommer', label: 'Sommer' }),
    ]),
    defaultBackdrop: 'herbst',
  }),
});

export const DEFAULT_THEME = 'boxes';

// Spellings people are likely to put into an env file.
const BACKDROP_ALIASES = Object.freeze({
  'frühling': 'fruehling',
  'fruhling': 'fruehling',
  'herbst-allee': 'herbst',
  'herbst-bäume': 'herbst-baeume',
  'herbst-baume': 'herbst-baeume',
});

function normalize(value) {
  return String(value ?? '').trim().toLowerCase();
}

/**
 * Resolve the requested theme/backdrop to a registry entry. Unknown or empty values fall back to
 * the defaults; `warnings` lists what was replaced so the caller can log it once at startup.
 *
 * @param {string} [themeName]    value of BLOG_THEME
 * @param {string} [backdropName] value of BLOG_BACKDROP
 * @returns {{ id: string, label: string, fontsUrl: string|null, colorScheme: string|null, stylesheets: readonly string[],
 *   scripts: readonly string[], navbar: string, sidebar?: string, footer?: string, clippyScript?: string, postsOnHome?: boolean, darkMode?: boolean,
 *   cardsPerPage?: number, prismStylesheet: string|null,
 *   tinymceContentCss: boolean, backdrops: readonly {id: string, label: string}[],
 *   backdrop: string|null, photoCredit: { author: string, license: string, url: string }|null,
 *   warnings: string[] }}
 */
export function resolveTheme(themeName, backdropName) {
  const warnings = [];

  let themeId = normalize(themeName);
  if (!themeId) {
    themeId = DEFAULT_THEME;
  } else if (!Object.hasOwn(THEMES, themeId)) {
    warnings.push(`Unknown BLOG_THEME "${themeId}", using "${DEFAULT_THEME}". Available: ${Object.keys(THEMES).join(', ')}`);
    themeId = DEFAULT_THEME;
  }
  const theme = THEMES[themeId];

  let backdrop = null;
  if (theme.backdrops.length > 0) {
    const requested = normalize(backdropName);
    const candidate = BACKDROP_ALIASES[requested] || requested;
    if (!candidate) {
      backdrop = theme.defaultBackdrop;
    } else if (theme.backdrops.some(b => b.id === candidate)) {
      backdrop = candidate;
    } else {
      warnings.push(`Unknown BLOG_BACKDROP "${requested}" for theme "${themeId}", using "${theme.defaultBackdrop}". Available: ${theme.backdrops.map(b => b.id).join(', ')}`);
      backdrop = theme.defaultBackdrop;
    }
  }

  const chosen = theme.backdrops.find(b => b.id === backdrop);
  const photoCredit = chosen && chosen.credit ? chosen.credit : null;

  return Object.freeze({ ...theme, backdrop, photoCredit, warnings });
}
