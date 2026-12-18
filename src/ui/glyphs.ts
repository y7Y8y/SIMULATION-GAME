/** Glyphes SVG dessinés — jamais d'emoji (standard permanent, D18).
 *  CLÉS posées dans `icon` (src/sim/objects.ts) + icônes des besoins. */

import type { NeedKey } from '../sim/needs';

export const GLYPH_ATTRS =
  'viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"';
export const GLYPHS: Record<string, string> = {
  repas: `<svg ${GLYPH_ATTRS}><circle cx="8" cy="8" r="5.4"/><circle cx="8" cy="8" r="2.7"/></svg>`,
  encas: `<svg ${GLYPH_ATTRS}><path d="M2.6 12.6h10.8L8 3.4z"/><path d="M4.9 9.6h6.2"/></svg>`,
  lit: `<svg ${GLYPH_ATTRS}><path d="M2.6 12.6V5.6M2.6 9.8h10.8v2.8M13.4 9.8v2.8M4.2 9.8V8h3v1.8"/></svg>`,
  douche: `<svg ${GLYPH_ATTRS}><path d="M8 2.4v1.8M4.6 7.6Q8 3.4 11.4 7.6M4.6 7.6h6.8M6.2 9.8v1.5M8 10.2v1.8M9.8 9.8v1.5"/></svg>`,
  wc: `<svg ${GLYPH_ATTRS}><path d="M8 2.8c2.7 3.4 4.1 5.6 4.1 7.4a4.1 4.1 0 0 1-8.2 0c0-1.8 1.4-4 4.1-7.4z"/></svg>`,
  tv: `<svg ${GLYPH_ATTRS}><rect x="2.4" y="3.8" width="11.2" height="7.2" rx="1.2"/><path d="M6 13.4h4"/></svg>`,
  chaise: `<svg ${GLYPH_ATTRS}><path d="M4.6 3.6v9.2M4.6 8.6h6.8M11.4 8.6v4.2"/></svg>`,
  deplacement: `<svg ${GLYPH_ATTRS}><path d="M4.5 11.5 11.5 4.5M6.2 4.5h5.3v5.3"/></svg>`,
  eclair: `<svg ${GLYPH_ATTRS}><path d="M9.2 1.8 3.4 9h3.6L6.8 14.2 12.6 7H9z"/></svg>`,
  chat: `<svg ${GLYPH_ATTRS}><path d="M3 4.2h10v6.4H7.4L4.4 13v-2.4H3z"/></svg>`,
  rire: `<svg ${GLYPH_ATTRS}><circle cx="8" cy="8" r="6"/><path d="M5.4 9.2Q8 11.4 10.6 9.2"/><circle cx="5.9" cy="6.4" r=".55"/><circle cx="10.1" cy="6.4" r=".55"/></svg>`,
  etoile: `<svg ${GLYPH_ATTRS}><path d="M8 2.2l1.7 3.5 3.9.5-2.8 2.7.7 3.8L8 11.2l-3.5 1.5.7-3.8-2.8-2.7 3.9-.5z"/></svg>`,
  coeur: `<svg ${GLYPH_ATTRS}><path d="M8 13.2S2.6 10.1 2.6 6.4A2.9 2.9 0 0 1 8 4.8a2.9 2.9 0 0 1 5.4 1.6c0 3.7-5.4 6.8-5.4 6.8z"/></svg>`,
  fleches: `<svg ${GLYPH_ATTRS}><path d="M5.6 4.4 2.6 7.9l3 3.5M10.4 4.4l3 3.5-3 3.5"/></svg>`,
  /* Onglet Méchant (remplace « <> » — spec carte sociale). */
  rage: `<svg ${GLYPH_ATTRS}><circle cx="8" cy="8" r="6"/><path d="M5.1 6.1l2.3 1.3M10.9 6.1L8.6 7.4"/><path d="M5.6 10.9Q8 8.7 10.4 10.9"/></svg>`,
  /* Onglet Farces + actions de farce (spec carte sociale). */
  farce: `<svg ${GLYPH_ATTRS}><path d="M4.6 9.6a2.4 2.4 0 1 1 1.1-4.5A3.1 3.1 0 0 1 11.9 6a2.3 2.3 0 0 1-.3 4.6z"/><path d="M13.4 11.6h1.4M13 13.3h1.1"/></svg>`,
  cadenas: `<svg ${GLYPH_ATTRS}><rect x="3.4" y="7" width="9.2" height="6.4" rx="1.2"/><path d="M5.6 7V5.2a2.4 2.4 0 0 1 4.8 0V7"/></svg>`,
  plante: `<svg ${GLYPH_ATTRS}><path d="M8 14V8M8 8c0-3 2.2-5.2 5.4-5.2C13.4 5.8 11.2 8 8 8zM8 10.4c0-2.2-1.7-3.8-4.2-3.8C3.8 8.8 5.6 10.4 8 10.4z"/></svg>`,
  potion: `<svg ${GLYPH_ATTRS}><path d="M6.3 2.6h3.4M7 2.6v3.7L4.1 11.1A1.7 1.7 0 0 0 5.6 13.6h4.8A1.7 1.7 0 0 0 11.9 11.1L9 6.3V2.6M5.7 9.7h4.6"/></svg>`,
};

/** Icône de chaque besoin (fiche : libellé + icône + barre). */
export const NEED_ICON: Record<NeedKey, string> = {
  faim: 'repas',
  vessie: 'wc',
  energie: 'eclair',
  social: 'chat',
  divertissement: 'tv',
  hygiene: 'douche',
};

