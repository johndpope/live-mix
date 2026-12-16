// Weapons without powder: a blade, an arrow and a whip. A file of the impacts
// of its own. Two of the three are heard before they arrive, by the air they
// cut.

import { family } from './family'

export const WEAPONS = family('impacts', {
  'sword-clash': {
    title: 'Swords clash',
    about: 'Two blades meet, ring, and slide along each other.',
    tags: ['sword', 'blade', 'clash', 'metal', 'fight', 'knight', 'duel', 'weapon'],
    layers: {
      blade: {
        kind: 'struck',
        material: 'metal',
        size: 0.5,
        hardness: 0.8,
        hollow: 0.7,
        ring: 0.35,
      },
      other: {
        kind: 'struck',
        material: 'metal',
        size: 0.35,
        hardness: 1,
        hollow: 0.2,
        ring: 0.5,
        at: 0.01,
        level: -6,
      },
      slide: {
        kind: 'rubbed',
        material: 'metal',
        size: 0.4,
        speed: [0.9, 0.6, 0.2],
        pressure: 0.5,
        stick: 0,
        roughness: 0.6,
        ring: 0.8,
        at: 0.03,
        seconds: 0.35,
        level: -10,
      },
    },
    space: { name: 'living room', wet: 0.15 },
  },

  'arrow-hit': {
    title: 'Arrow hits',
    about: 'An arrow comes in, sticks in a wooden target, and its shaft goes on shaking.',
    tags: ['arrow', 'hit', 'target', 'bow', 'archery', 'wood', 'weapon', 'medieval'],
    layers: {
      flight: {
        kind: 'blown',
        speed: [0.5, 0.8, 1],
        pitch: [3000, 1500],
        whistle: 0,
        brightness: 0.6,
        gust: 0,
        rush: 0,
        seconds: 0.25,
        fade: [0.12, 0.005],
      },
      wood: {
        kind: 'struck',
        material: 'wood',
        size: 0.55,
        hardness: 0.4,
        hollow: 0,
        ring: 0.35,
        at: 0.25,
        level: -3,
      },
      point: {
        kind: 'burst',
        size: 0.02,
        hardness: 0.6,
        rumble: 0,
        crackle: 0,
        at: 0.25,
        level: -14,
      },
      shaft: {
        kind: 'tone',
        wave: 'triangle',
        pitch: [130, 120],
        brightness: 0.5,
        flutter: 1,
        flutterRate: 30,
        pluck: 0.5,
        at: 0.26,
        seconds: 0.5,
        level: -10,
      },
    },
    space: { name: 'outdoors', wet: 0.05 },
  },

  'whip-crack': {
    title: 'Whip cracks',
    about: 'A whip is swung, and its tip breaks the sound barrier.',
    tags: ['whip', 'crack', 'lash', 'snap', 'circus', 'cowboy', 'fast', 'loud'],
    layers: {
      lash: {
        kind: 'blown',
        speed: [0.2, 0.6, 1],
        pitch: [200, 500, 1000],
        whistle: 0.6,
        brightness: 0.2,
        gust: 0,
        rush: 0.2,
        seconds: 0.3,
        level: -16,
        fade: [0.2, 0.005],
      },
      crack: { kind: 'burst', size: 0.12, hardness: 0.75, rumble: 0, crackle: 0.6, at: 0.3 },
    },
    space: 'street',
  },
})
