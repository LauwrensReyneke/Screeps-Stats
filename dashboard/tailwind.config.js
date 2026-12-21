import colors from 'tailwindcss/colors';
import plugin from 'tailwindcss/plugin';

/**
 * Theming: every palette the app uses is a CSS variable, so light and dark are
 * one set of classes. In dark mode a shade takes its mirror's colour
 * (50 <-> 950, 100 <-> 900 ...): tinted backgrounds turn into dark tints and
 * dark text turns light. `white` is the elevated surface; `canvas` the page
 * behind it.
 *
 * The system is neutral first. `slate` is a cool-neutral grey (zinc-like)
 * with its own scale per mode, so hairlines, tracks and insets sit one step
 * off the surface. `indigo` is the one accent, a calm blue, used for focus,
 * selection and the primary action; it is mapped from Tailwind's blue so no
 * component needs a new class. `sky` (info) and `violet` (GCL focus) share
 * that accent: colour is for state (emerald / amber / rose) and focus only.
 */
const FAMILIES = ['slate', 'indigo', 'sky', 'emerald', 'amber', 'rose', 'violet', 'teal', 'orange', 'lime', 'cyan'];
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const MIRROR = { 50: 950, 100: 900, 200: 800, 300: 700, 400: 600, 500: 500, 600: 400, 700: 300, 800: 200, 900: 100, 950: 50 };

// Neutral greys. Light: 100 is an inset, 200 the hairline (about 8% ink on
// white), 500 secondary text. Dark: the same roles stepped for #111113.
const SLATE_LIGHT = {
  50: '#fafafa', 100: '#f4f4f5', 200: '#ebebed', 300: '#d9d9de', 400: '#a0a0a9', 500: '#6e6e78',
  600: '#52525b', 700: '#3f3f46', 800: '#27272a', 900: '#141416', 950: '#09090b',
};
const SLATE_DARK = {
  50: '#17171a', 100: '#1d1d21', 200: '#26262b', 300: '#38383f', 400: '#6c6c76', 500: '#93939c',
  600: '#b2b2ba', 700: '#cfcfd5', 800: '#e2e2e6', 900: '#f0f0f2', 950: '#fafafa',
};
const SURFACE = { light: { white: '#ffffff', canvas: '#fafafa' }, dark: { white: '#111113', canvas: '#09090b' } };

// The accent and the families that share it (see above).
const ALIAS = { indigo: 'blue', sky: 'blue', violet: 'blue' };
const source = (f) => colors[ALIAS[f] || f];

// Dark tints: a light tint (50-200) is the family's colour blended into the
// card surface, not its darkest shade, which made alert and limit boxes heavy
// blocks of colour.
const DARK_TINT = { 50: [600, 0.12], 100: [500, 0.2], 200: [500, 0.35] };

function blend(hex, baseHex, a) {
  const p = (h) => { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const [r1, g1, b1] = p(hex);
  const [r2, g2, b2] = p(baseHex);
  const m = (x, y) => Math.round(x * a + y * (1 - a)).toString(16).padStart(2, '0');
  return `#${m(r1, r2)}${m(g1, g2)}${m(b1, b2)}`;
}

const rgb = (hex) => {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};

function vars(dark) {
  const out = {};
  for (const f of FAMILIES) {
    for (const s of SHADES) {
      let hex;
      if (f === 'slate') hex = (dark ? SLATE_DARK : SLATE_LIGHT)[s];
      else if (!dark) hex = source(f)[s];
      else if (DARK_TINT[s]) hex = blend(source(f)[DARK_TINT[s][0]], SURFACE.dark.white, DARK_TINT[s][1]);
      else hex = source(f)[MIRROR[s]];
      out[`--c-${f}-${s}`] = rgb(hex);
    }
  }
  const surface = dark ? SURFACE.dark : SURFACE.light;
  out['--c-white'] = rgb(surface.white);
  out['--c-canvas'] = rgb(surface.canvas);
  return out;
}

const themed = Object.fromEntries(FAMILIES.map((f) => [
  f, Object.fromEntries(SHADES.map((s) => [s, `rgb(var(--c-${f}-${s}) / <alpha-value>)`])),
]));

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{vue,js}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono Variable"', '"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      // Inter reads heavier than Karla did: the weights every component
      // already names are stepped down a notch, so hierarchy comes from size
      // and ink, not from weight.
      // The type scale: seven steps, nothing under 11px. Components name a
      // step (text-2xs ... text-2xl), never a pixel size.
      //   2xs 11  captions, keys, axis notes
      //   xs  12  secondary text, table heads
      //   sm  13  body, table cells
      //   base 14 panel titles, emphasised body
      //   lg  16  view lead sentences, drawer title
      //   xl  22  view titles, tile figures
      //   2xl 28  KPI figures
      fontSize: {
        '2xs': ['11px', { lineHeight: '16px' }],
        xs: ['12px', { lineHeight: '16px' }],
        sm: ['13px', { lineHeight: '18px' }],
        base: ['14px', { lineHeight: '20px' }],
        lg: ['16px', { lineHeight: '22px' }],
        xl: ['22px', { lineHeight: '28px' }],
        '2xl': ['28px', { lineHeight: '32px' }],
      },
      fontWeight: {
        medium: '480',
        semibold: '540',
        bold: '590',
        extrabold: '640',
        black: '700',
      },
      // Tighter, consistent corners: controls 6px, rows 8px, surfaces 10px.
      borderRadius: {
        md: '0.375rem',
        lg: '0.5rem',
        xl: '0.625rem',
        '2xl': '0.75rem',
      },
      // Surfaces separate by tone and a hairline, not by shadow. Only what
      // floats above the page (menus, popovers, drawers) casts one.
      boxShadow: {
        sm: '0 1px 0 0 rgb(0 0 0 / 0.02)',
        DEFAULT: '0 1px 2px 0 rgb(0 0 0 / 0.04)',
        md: '0 4px 12px -4px rgb(0 0 0 / 0.08)',
        lg: '0 0 0 1px rgb(0 0 0 / 0.04), 0 8px 24px -8px rgb(0 0 0 / 0.14)',
        xl: '0 0 0 1px rgb(0 0 0 / 0.04), 0 16px 40px -12px rgb(0 0 0 / 0.18)',
        '2xl': '0 0 0 1px rgb(0 0 0 / 0.05), 0 24px 64px -16px rgb(0 0 0 / 0.28)',
      },
      colors: {
        ...themed,
        white: 'rgb(var(--c-white) / <alpha-value>)',
        canvas: 'rgb(var(--c-canvas) / <alpha-value>)',
        // Never themed: text on a coloured fill, the logo plate.
        ink: '#09090b',
        snow: '#ffffff',
      },
    },
  },
  plugins: [
    plugin(({ addBase }) => {
      addBase({ ':root': vars(false), '.dark': { ...vars(true), 'color-scheme': 'dark' } });
    }),
  ],
};
