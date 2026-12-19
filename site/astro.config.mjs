// @ts-check
import { defineConfig, fontProviders } from 'astro/config';
import pruneUnusedAssets from './integrations/prune-unused-assets.mjs';

// Диапазоны символов Inter (из @fontsource-variable/inter/wght.css)
const CYRILLIC = 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116';
const LATIN =
  'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';

// Стрелки ← ↑ → ↗ и др.: в наборах fontsource их нет — свой поднабор из Inter 4.1 (inter-ui, pyftsubset: стрелки + ≈ ≠ ≤ ≥)
const ARROWS = 'U+2190-21FF,U+2248,U+2260,U+2264-2265';
/** @param {'normal' | 'italic'} style */
const arrowsVariant = (style) => ({
  src: /** @type {[string]} */ ([`./src/assets/fonts/inter-arrows${style === 'italic' ? '-italic' : ''}-wght.woff2`]),
  weight: '100 900',
  style,
  unicodeRange: /** @type {[string]} */ ([ARROWS]),
  display: /** @type {const} */ ('swap'),
});

/** @param {'cyrillic' | 'latin'} subset @param {'normal' | 'italic'} style */
const interFile = (subset, style) => `@fontsource-variable/inter/files/inter-${subset}-wght-${style}.woff2`;

/** @param {'cyrillic' | 'latin'} subset @param {string} range @param {'normal' | 'italic'} style */
const interVariant = (subset, range, style) => ({
  src: /** @type {[string]} */ ([interFile(subset, style)]),
  weight: '100 900',
  style,
  unicodeRange: /** @type {[string]} */ ([range]),
  display: /** @type {const} */ ('swap'),
});

// docs/SEO_SPEC.md §1.4: без слэша в конце, страницы — файлы /services.html (nginx: try_files $uri.html)
export default defineConfig({
  site: 'https://julierez.ru',
  output: 'static',
  devToolbar: { enabled: false },
  integrations: [pruneUnusedAssets()],
  trailingSlash: 'never',
  build: {
    format: 'file',
  },
  // /practice — отдельного экрана нет (SEO_SPEC §1.2); на сервере — 301 в nginx
  redirects: {
    '/practice': '/approach#practice',
  },
  // Этап Б сжатия (SEO_SPEC §6.2, §6.6): качество по форматам, mozjpeg
  image: {
    service: {
      entrypoint: 'astro/assets/services/sharp',
      config: {
        avif: { quality: 52 },
        webp: { quality: 78 },
        jpeg: { quality: 80, mozjpeg: true },
        png: { compressionLevel: 9 },
      },
    },
  },
  // Картинки берутся из ../assets-optimized (вне site/).
  // /api в dev — на локальный Symfony (api/README.md); на сервере его проксирует nginx.
  vite: {
    server: {
      fs: { allow: ['..'] },
      // /api — форма заявки; на проде то же делает nginx. Короткие ссылки /{slug} в dev не проксируются — проверять на API напрямую (:8000).
      proxy: Object.fromEntries(['/api'].map((path) => [path, process.env.API_DEV_URL ?? 'http://127.0.0.1:8000'])),
    },
  },
  // Inter self-hosted, вариативный (Thin…Bold + курсив), кириллица + латиница.
  // Astro сам генерирует @font-face, метрики fallback (size-adjust и т. п.) и preload.
  fonts: [
    {
      provider: fontProviders.local(),
      name: 'Inter',
      cssVariable: '--font-inter',
      fallbacks: ['sans-serif'],
      options: {
        variants: [
          interVariant('cyrillic', CYRILLIC, 'normal'),
          interVariant('latin', LATIN, 'normal'),
          interVariant('cyrillic', CYRILLIC, 'italic'),
          interVariant('latin', LATIN, 'italic'),
          arrowsVariant('normal'),
          arrowsVariant('italic'),
        ],
      },
    },
  ],
});
