/** Direction artistique — palette unifiée du jeu (docs/03 §8).
 *  Style : stylisé chaleureux, saturé maîtrisé, type « jeu vidéo soigné » —
 *  jamais des couleurs au hasard (règle du projet §5). */

export const PALETTE = {
  // Nature
  grass: 0x7cb773,
  grassDeep: 0x639a5c,
  field: 0x6fa565,
  leaf: 0x4f9152,
  leafLight: 0x63ab5d,
  leafDeep: 0x3f7d46,
  trunk: 0x7a5a3a,
  stone: 0xd9c7a3,
  rock: 0x9aa0a6,

  // Maison
  wall: 0xf4ead9,
  wallTrim: 0xe3d4bd,
  roof: 0xc96a4e,
  roofDeep: 0xa8543c,
  door: 0x8a5a3b,
  glass: 0x2f4468,
  windowGlow: 0xffd9a0,

  // Bois / clôture
  wood: 0xb08a5f,
  woodDeep: 0x8a6b47,
  fence: 0xd8c49e,

  // Personnage
  skin: 0xf2c9a0,
  hair: 0x3a2c25,
  shirt: 0x5b8cff,
  pants: 0x3e4c63,
  shoes: 0x2b2f38,
  eye: 0x26221f,

  // Ciel
  skyDayTop: 0x5f9be0,
  skyDayBottom: 0xb9d5f0,
  skyDuskTop: 0x404e86,
  skyDuskBottom: 0xf0a668,
  skyNightTop: 0x070b18,
  skyNightBottom: 0x1c2748,

  // UI
  accent: 0x5b8cff,
} as const;
