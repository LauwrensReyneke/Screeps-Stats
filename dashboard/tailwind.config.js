import colors from 'tailwindcss/colors';
import plugin from 'tailwindcss/plugin';

/**
 * Theming: every palette the app uses is a CSS variable, so light and dark are
 * one set of classes. In dark mode a shade takes its mirror's colour
 * (50 <-> 950, 100 <-> 900 ...): tinted backgrounds turn into dark tints and
 * dark text turns light. Slate has its own dark scale, tuned so tracks,
 * borders and insets stay visible on the dark card surface. `white` is the
 * card surface; `canvas` the page behind the cards.
 */
const FAMILIES = ['slate', 'indigo', 'sky', 'emerald', 'amber', 'rose', 'violet', 'teal', 'orange', 'lime', 'cyan'];
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const MIRROR = { 50: 950, 100: 900, 200: 800, 300: 700, 400: 600, 500: 500, 600: 400, 700: 300, 800: 200, 900: 100, 950: 50 };

const SLATE_DARK = {
  50: '#0c1426', 100: '#1b2537', 200: '#2a3549', 300: '#3d4a60', 400: '#66748a', 500: '#94a1b5',
  600: '#b6c1d1', 700: '#d3dbe6', 800: '#e5eaf1', 900: '#f1f4f8', 950: '#ffffff',
};
const SURFACE = { light: { white: '#ffffff', canvas: '#f4f6f9' }, dark: { white: '#111a2c', canvas: '#0a1020' } };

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
      if (!dark) hex = colors[f][s];
      else if (f === 'slate') hex = SLATE_DARK[s];
      else if (DARK_TINT[s]) hex = blend(colors[f][DARK_TINT[s][0]], SURFACE.dark.white, DARK_TINT[s][1]);
      else hex = colors[f][MIRROR[s]];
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
        sans: ['"Karla Variable"', 'Karla', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        ...themed,
        white: 'rgb(var(--c-white) / <alpha-value>)',
        canvas: 'rgb(var(--c-canvas) / <alpha-value>)',
        // Never themed: text on a coloured fill, the logo plate.
        ink: '#0f172a',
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
