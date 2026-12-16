// What goes off: shots, blasts and the low blow under the cut of a film. A file
// of the transitions of its own.

import { family } from './family'

export const BLASTS = family('transitions', {
  'sub-drop': {
    title: 'Sub drop',
    about: 'A very low tone falls away under everything.',
    tags: ['sub', 'drop', 'bass', 'low', 'deep', 'fall', 'trailer', 'impact'],
    seconds: 2.8,
    layers: {
      sub: {
        kind: 'tone',
        wave: 'sine',
        pitch: [110, 58, 43, 36, 31],
        brightness: 0.72,
        level: [0, -1, -6, -14],
        fade: [0.004, 0.8],
      },
      knock: { kind: 'burst', size: 0.75, hardness: 0.3, rumble: 0.6, crackle: 0 },
    },
  },

  boom: {
    title: 'Boom',
    about: 'One huge low boom, as in the trailer of a film.',
    tags: ['boom', 'impact', 'hit', 'low', 'trailer', 'big', 'cinematic', 'deep'],
    layers: {
      hit: { kind: 'burst', size: 0.9, hardness: 0.35, rumble: 0.7, crackle: 0.05 },
      drum: {
        kind: 'struck',
        material: 'skin',
        size: 0.95,
        hardness: 0.35,
        ring: 0.8,
        bend: 0.3,
        level: -2,
      },
      sub: {
        kind: 'tone',
        wave: 'sine',
        pitch: [70, 42, 36],
        seconds: 2.2,
        brightness: 0.7,
        level: [0, -4, -20],
        fade: [0.004, 1],
      },
    },
    space: { name: 'cathedral', wet: 0.25 },
  },

  explosion: {
    title: 'Explosion',
    about:
      'A large explosion close by: the blast, what it tears, the roll that comes back, and stones that fall.',
    tags: ['explosion', 'blast', 'bomb', 'boom', 'war', 'fire', 'loud'],
    layers: {
      blast: { kind: 'burst', size: 0.64, hardness: 0.48, rumble: 0.74, crackle: 0.37 },
      tear: { kind: 'burst', size: 0.64, hardness: 0.87, rumble: 0.5, crackle: 0.81, level: -1.8 },
      roll: {
        kind: 'burst',
        size: 0.68,
        hardness: 0.3,
        rumble: 0.89,
        crackle: 0.2,
        distance: 0.4,
        at: 0.17,
        level: -2.5,
      },
      parts: {
        kind: 'scattered',
        material: 'stone',
        size: 0.4,
        density: [0.7, 0.5, 0.2],
        hardness: 0.6,
        ring: 0.1,
        clumps: 0.6,
        at: 0.4,
        seconds: 2,
        level: -14,
        fade: [0.2, 1],
      },
    },
    space: 'outdoors',
  },

  'explosion-distant': {
    title: 'Distant explosion',
    about: 'An explosion far away: a dull blow, and a roll that takes its time.',
    tags: ['explosion', 'distant', 'far', 'bomb', 'war', 'rumble', 'dull'],
    layers: {
      blow: { kind: 'burst', size: 0.9, hardness: 0.6, rumble: 0.6, crackle: 0, distance: 0.65 },
      roll: {
        kind: 'burst',
        size: 0.95,
        hardness: 0.2,
        rumble: 0.8,
        crackle: 0,
        distance: 0.8,
        at: 0.7,
        level: -5,
      },
    },
    space: { name: 'canyon', wet: 0.3 },
    level: -5,
  },

  gunshot: {
    title: 'Gunshot',
    about: 'One shot of a rifle in the open, and its echo.',
    tags: ['gun', 'shot', 'gunshot', 'rifle', 'fire', 'war', 'western', 'loud'],
    layers: {
      shot: { kind: 'burst', size: 0.31, hardness: 0.8, rumble: 0.31, crackle: 0.41 },
      body: { kind: 'burst', size: 0.7, hardness: 0.86, rumble: 0.32, crackle: 0.1, level: -15 },
      bolt: {
        kind: 'struck',
        material: 'metal',
        size: 0.28,
        hardness: 0.9,
        ring: 0.05,
        at: 0.2,
        level: -20,
      },
      echo: {
        kind: 'burst',
        size: 0.49,
        hardness: 0.6,
        rumble: 0.4,
        crackle: 0,
        distance: 0.58,
        at: 0.3,
        level: -14,
      },
    },
    space: { name: 'outdoors', wet: 0.42 },
  },

  cannon: {
    title: 'Cannon',
    about: 'An old cannon is fired from the wall of a fort.',
    tags: ['cannon', 'shot', 'fire', 'war', 'fort', 'ship', 'pirate', 'loud'],
    layers: {
      shot: { kind: 'burst', size: 0.85, hardness: 0.65, rumble: 0.5, crackle: 0.15 },
      echo: {
        kind: 'burst',
        size: 0.8,
        hardness: 0.4,
        rumble: 0.6,
        crackle: 0,
        distance: 0.6,
        at: 0.6,
        level: -13,
      },
    },
    space: { name: 'canyon', wet: 0.3 },
  },
})
