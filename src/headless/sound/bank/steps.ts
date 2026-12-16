// One step on each kind of ground: a file of what a body does of its own. Each
// asks for six, because a walk made of one step played over and over is heard
// at once for what it is.

import { family } from './family'

export const STEPS = family('people', {
  'footstep-gravel': {
    title: 'Step on gravel',
    about: 'A boot comes down on gravel and rolls over it.',
    tags: ['footstep', 'step', 'walk', 'gravel', 'stones', 'path', 'boot', 'crunch', 'outdoor'],
    layers: {
      step: { kind: 'walking', ground: 'gravel', shoe: 'boot', weight: 0.8, scuff: 0.3 },
    },
    variations: 6,
  },

  'footstep-wood': {
    title: 'Step on wood',
    about: 'A hard shoe on the boards of a wooden floor.',
    tags: ['footstep', 'step', 'walk', 'wood', 'floor', 'boards', 'indoor', 'house'],
    layers: {
      step: { kind: 'walking', ground: 'wood', shoe: 'hard', weight: 0.65, scuff: 0.03 },
    },
    space: { name: 'living room', wet: 0.03 },
    variations: 6,
  },

  'footstep-stone': {
    title: 'Step on stone',
    about: 'A boot on paving stones, as in a street at night.',
    tags: ['footstep', 'step', 'walk', 'stone', 'concrete', 'pavement', 'street', 'boot', 'city'],
    layers: {
      step: { kind: 'walking', ground: 'stone', shoe: 'boot', weight: 0.7, scuff: 0.3 },
    },
    space: { name: 'outdoors', wet: 0.1 },
    variations: 6,
  },

  'footstep-grass': {
    title: 'Step on grass',
    about: 'A soft shoe pressed into long grass.',
    tags: ['footstep', 'step', 'walk', 'grass', 'meadow', 'garden', 'soft', 'outdoor'],
    layers: {
      step: { kind: 'walking', ground: 'grass', shoe: 'soft', weight: 0.8, scuff: 0.3 },
    },
    variations: 6,
  },

  'footstep-snow': {
    title: 'Step in snow',
    about: 'A boot packs down fresh, dry snow, which creaks under it.',
    tags: ['footstep', 'step', 'walk', 'snow', 'winter', 'cold', 'boot', 'crunch', 'outdoor'],
    layers: {
      step: {
        kind: 'walking',
        ground: 'snow',
        shoe: 'boot',
        weight: 0.4,
        scuff: 0.2,
        highCut: 7000,
      },
    },
    variations: 6,
  },

  'footstep-mud': {
    title: 'Step in mud',
    about: 'A boot sinks into wet mud and is sucked out of it again.',
    tags: ['footstep', 'step', 'walk', 'mud', 'wet', 'squelch', 'swamp', 'boot', 'outdoor'],
    layers: {
      step: { kind: 'walking', ground: 'mud', shoe: 'boot', weight: 0.6, scuff: 0.3 },
    },
    space: { name: 'outdoors', wet: 0.05 },
    variations: 6,
  },

  'footstep-metal': {
    title: 'Step on metal',
    about: 'A step on a metal grating, which rings and rattles in its frame.',
    tags: ['footstep', 'step', 'walk', 'metal', 'grating', 'stairs', 'ship', 'factory'],
    layers: {
      step: { kind: 'walking', ground: 'metal', shoe: 'soft', weight: 0.3, scuff: 0.15 },
    },
    space: { name: 'corridor', wet: 0.03 },
    variations: 6,
  },

  'footstep-leaves': {
    title: 'Step in leaves',
    about: 'A boot in dry autumn leaves, with a twig or two under them.',
    tags: ['footstep', 'step', 'walk', 'leaves', 'forest', 'autumn', 'twig', 'rustle', 'outdoor'],
    layers: {
      step: {
        kind: 'walking',
        ground: 'leaves',
        shoe: 'boot',
        weight: 0.6,
        scuff: 0.2,
        highCut: 9000,
      },
      twigs: {
        kind: 'scattered',
        material: 'wood',
        size: 0.1,
        density: [0.3, 0.5, 0.1],
        hardness: 1,
        ring: 0.1,
        at: 0.05,
        seconds: 0.25,
        level: -8,
      },
    },
    variations: 6,
  },

  'footstep-water': {
    title: 'Step in water',
    about: 'A foot comes down in shallow water and splashes.',
    tags: ['footstep', 'step', 'walk', 'water', 'puddle', 'splash', 'wet', 'stream'],
    layers: {
      step: { kind: 'walking', ground: 'water', shoe: 'soft', weight: 0.4, scuff: 0 },
    },
    space: { name: 'outdoors', wet: 0.05 },
    variations: 6,
  },
})
