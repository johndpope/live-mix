// What calls or warns from far away: a file of the machines of its own. A
// horn is not a tone but air let through in puffs, and that is how these are
// made.

import { family } from './family'

export const HORNS = family('machines', {
  'train-horn': {
    title: 'Train horn',
    about: 'A train blows its horn before a crossing.',
    tags: ['train', 'horn', 'warning', 'crossing', 'railway', 'signal', 'loud', 'vehicle'],
    layers: {
      low: {
        kind: 'humming',
        pitch: 311,
        strokes: 0.4,
        roughness: 0.05,
        brightness: 0.8,
        air: 0.3,
        wobble: 0.02,
        body: 0.2,
        seconds: 1.9,
        fade: [0.06, 0.25],
        level: -7,
      },
      middle: {
        kind: 'humming',
        pitch: 370,
        strokes: 0.4,
        roughness: 0.05,
        brightness: 0.8,
        air: 0.3,
        wobble: 0.02,
        body: 0.2,
        seconds: 1.87,
        at: 0.02,
        fade: [0.08, 0.25],
      },
      high: {
        kind: 'humming',
        pitch: 466,
        strokes: 0.4,
        roughness: 0.05,
        brightness: 0.8,
        air: 0.3,
        wobble: 0.02,
        body: 0.2,
        seconds: 1.88,
        at: 0.01,
        fade: [0.07, 0.25],
      },
    },
    space: { name: 'outdoors', wet: 0.3 },
  },

  foghorn: {
    title: 'Foghorn',
    about: 'A foghorn calls twice over the water.',
    tags: [
      'foghorn',
      'ship',
      'horn',
      'mist',
      'fog',
      'harbour',
      'harbor',
      'sea',
      'lighthouse',
      'warning',
    ],
    layers: {
      horn: {
        kind: 'humming',
        pitch: 120,
        strokes: 0,
        roughness: 0.05,
        brightness: 0.4,
        air: 0.05,
        wobble: 0.02,
        body: 0.2,
        seconds: 2.4,
        fade: [0.2, 0.5],
        repeat: { times: 2, every: 3.6, vary: 0 },
      },
    },
    space: { name: 'canyon', wet: 0.3 },
    level: -3,
  },

  siren: {
    title: 'Siren',
    about: 'A siren wails up and down through the streets.',
    tags: ['siren', 'police', 'ambulance', 'emergency', 'alarm', 'street', 'city', 'warning'],
    seconds: 6,
    layers: {
      siren: {
        kind: 'tone',
        wave: 'saw',
        pitch: [620, 900, 1250, 1400, 1250, 900, 650, 900, 1250, 1400, 1250, 900, 620],
        brightness: 0.6,
        voices: 0.1,
        fade: [0.15, 0.3],
      },
    },
    space: { name: 'street', wet: 0.25 },
    level: -4,
  },
})
