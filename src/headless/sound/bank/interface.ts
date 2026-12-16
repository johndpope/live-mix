// What an app says to whoever uses it: clicks, chimes and refusals. The ones a
// finger makes are small things that are struck, each part of them at its own
// moment. The ones that are played are in tune with each other, around C
// major, so that one app can use several. What games answer with and the
// devices that call for someone belong to the family too, each in a file of
// its own.

import { family } from './family'
import { GAMES } from './games'
import { SIGNALS } from './signals'

const SCREENS = family('interface', {
  'ui-click': {
    title: 'Click',
    about: 'A small button is pressed in and lets go again, as on a mouse.',
    tags: ['click', 'button', 'press', 'mouse', 'plastic', 'interface', 'menu'],
    layers: {
      leaf: { kind: 'struck', material: 'metal', size: 0.2, hardness: 1, ring: 0, level: -8 },
      cap: { kind: 'struck', material: 'plastic', size: 0.16, hardness: 1, ring: 0.2, at: 0.005 },
      case: {
        kind: 'struck',
        material: 'plastic',
        size: 0.3,
        hardness: 0.9,
        hollow: 0.4,
        ring: 0.1,
        at: 0.005,
        level: -8,
      },
      plate: {
        kind: 'struck',
        material: 'metal',
        size: 0.35,
        hardness: 0.9,
        ring: 0,
        at: 0.005,
        level: -10,
      },
      back: {
        kind: 'struck',
        material: 'metal',
        size: 0.17,
        hardness: 1,
        ring: 0,
        at: 0.09,
        level: -11,
      },
      up: {
        kind: 'struck',
        material: 'plastic',
        size: 0.12,
        hardness: 1,
        ring: 0.2,
        at: 0.094,
        level: -5,
      },
    },
    level: -4,
  },

  'ui-tick': {
    title: 'Tick',
    about: 'One light tick, as of a dial that turns by one step.',
    tags: ['tick', 'dial', 'step', 'scroll', 'metal', 'light', 'interface'],
    layers: {
      tooth: { kind: 'struck', material: 'metal', size: 0.2, hardness: 1, ring: 0 },
      stop: {
        kind: 'struck',
        material: 'metal',
        size: 0.14,
        hardness: 1,
        ring: 0,
        at: 0.011,
        level: -4,
      },
      knob: {
        kind: 'struck',
        material: 'wood',
        size: 0.25,
        hardness: 0.9,
        ring: 0.05,
        level: -8,
      },
      plate: {
        kind: 'struck',
        material: 'metal',
        size: 0.5,
        hardness: 0.9,
        ring: 0,
        level: -6,
      },
    },
    level: -8,
  },

  'ui-hover': {
    title: 'Hover',
    about: 'A soft dot of sound as the pointer passes over something.',
    tags: ['hover', 'pointer', 'soft', 'quiet', 'menu', 'interface'],
    layers: {
      dot: { kind: 'tone', wave: 'sine', pitch: ['G5', 'A5'], seconds: 0.06, pluck: 0.75 },
      touch: {
        kind: 'struck',
        material: 'wood',
        size: 0.15,
        hardness: 0.6,
        ring: 0.1,
        level: -9,
      },
    },
    level: -14,
  },

  'ui-confirm': {
    title: 'Confirm',
    about: 'Two bright notes going up: it worked.',
    tags: ['confirm', 'success', 'yes', 'correct', 'done', 'bell', 'notes', 'interface'],
    layers: {
      notes: {
        kind: 'played',
        sound: 'mallets',
        preset: 'Resonator bells',
        params: { decay: 0.25, damper: 0.6 },
        notes: 'G5:0.1 C6:0.4',
      },
      warmth: {
        kind: 'played',
        sound: 'mallets',
        preset: 'Soft marimba',
        notes: 'G4:0.1 C5:0.4',
        level: -6,
      },
      shine: { kind: 'tone', pitch: 'C7', metal: 0.3, pluck: 0.45, at: 0.1, level: -18 },
    },
  },

  'ui-cancel': {
    title: 'Cancel',
    about: 'Two soft notes going down: never mind.',
    tags: ['cancel', 'back', 'no', 'dismiss', 'bell', 'notes', 'interface'],
    layers: {
      notes: {
        kind: 'played',
        sound: 'mallets',
        preset: 'Resonator bells',
        params: { decay: 0.25, damper: 0.6 },
        notes: 'E5:0.1 A4:0.3',
      },
      warmth: {
        kind: 'played',
        sound: 'mallets',
        preset: 'Soft marimba',
        notes: 'E4:0.1 A3:0.3',
        level: -4,
      },
    },
  },

  'ui-error': {
    title: 'Error',
    about: 'A rough buzz, twice, out of a small loudspeaker: that cannot be done.',
    tags: ['error', 'wrong', 'refused', 'buzz', 'buzzer', 'fail', 'interface'],
    layers: {
      buzz: {
        kind: 'tone',
        wave: 'square',
        pitch: 'G3',
        brightness: 0.95,
        seconds: 0.18,
        repeat: { times: 2, every: 0.22, vary: 0 },
        lowCut: 500,
        highCut: 3500,
      },
      rub: {
        kind: 'tone',
        wave: 'square',
        pitch: 'G#3',
        brightness: 0.95,
        seconds: 0.18,
        repeat: { times: 2, every: 0.22, vary: 0 },
        lowCut: 500,
        highCut: 3500,
      },
    },
    level: -4,
  },

  'ui-open': {
    title: 'Open',
    about: 'A panel slides open: air going up, and a note that rises with it.',
    tags: ['open', 'panel', 'menu', 'slide', 'rise', 'air', 'interface'],
    layers: {
      air: {
        kind: 'tone',
        wave: 'noise',
        pitch: [500, 2600],
        brightness: [0.5, 0.85],
        seconds: 0.26,
        level: [-24, 0, -30],
        fade: [0.08, 0.1],
        lowCut: [300, 1500],
        width: 0.7,
      },
      note: {
        kind: 'tone',
        wave: 'triangle',
        pitch: ['C5', 'G5'],
        seconds: 0.2,
        brightness: 0.6,
        level: [-12, -3, -20],
        fade: [0.03, 0.08],
      },
      stop: {
        kind: 'struck',
        material: 'glass',
        size: 0.2,
        hardness: 0.7,
        ring: 0.3,
        at: 0.19,
        level: -14,
      },
    },
    level: -4,
  },

  'ui-close': {
    title: 'Close',
    about: 'A panel slides shut: air going down to a soft stop.',
    tags: ['close', 'panel', 'menu', 'slide', 'fall', 'air', 'interface'],
    layers: {
      air: {
        kind: 'tone',
        wave: 'noise',
        pitch: [2600, 400],
        brightness: [0.85, 0.45],
        seconds: 0.22,
        level: [-18, 0, -24],
        fade: [0.05, 0.08],
        lowCut: [1500, 250],
        width: 0.7,
      },
      note: {
        kind: 'tone',
        wave: 'triangle',
        pitch: ['G5', 'C5'],
        seconds: 0.18,
        brightness: 0.55,
        level: [-8, -3, -20],
        fade: [0.01, 0.06],
      },
      stop: {
        kind: 'struck',
        material: 'wood',
        size: 0.4,
        hardness: 0.35,
        hollow: 0.5,
        ring: 0.2,
        at: 0.17,
        level: -4,
      },
    },
    level: -4,
  },

  notification: {
    title: 'Notification',
    about: 'Three small bells say that something has come in.',
    tags: ['notification', 'message', 'alert', 'bell', 'chime', 'phone', 'interface'],
    layers: {
      bell: {
        kind: 'played',
        sound: 'fm-glass',
        preset: 'Glass bell',
        params: { decay: 1.2, release: 0.9 },
        notes: 'E6:0.13 C6:0.13 G6:0.5',
      },
      body: {
        kind: 'played',
        sound: 'mallets',
        preset: 'Still vibes',
        params: { decay: 0.6 },
        notes: 'E5:0.13 C5:0.13 G5:0.5',
        level: -6,
      },
      mallet: {
        kind: 'struck',
        material: 'wood',
        size: 0.16,
        hardness: 0.6,
        ring: 0.1,
        level: -16,
      },
    },
    space: { name: 'living room', wet: 0.12 },
  },

  'message-sent': {
    title: 'Message sent',
    about: 'A message leaves: a rush of air upward and a small pop at its end.',
    tags: ['message', 'send', 'sent', 'mail', 'whoosh', 'pop', 'interface'],
    layers: {
      rush: {
        kind: 'tone',
        wave: 'noise',
        pitch: [300, 900, 4000],
        brightness: [0.45, 0.65, 0.95],
        seconds: 0.5,
        level: [-30, -8, 0, -26],
        fade: [0.1, 0.06],
        lowCut: [200, 600, 2400],
        pan: [-0.5, 0.6],
        width: 0.6,
      },
      pop: { kind: 'tone', pitch: [420, 1250], seconds: 0.07, pluck: 0.7, at: 0.27, level: -6 },
    },
    level: -3,
  },

  'typing-key': {
    title: 'Key of a keyboard',
    about: 'One key of a computer keyboard is pressed to the bottom and comes up again.',
    tags: ['typing', 'keyboard', 'key', 'computer', 'plastic', 'office', 'press'],
    layers: {
      leaf: { kind: 'struck', material: 'metal', size: 0.2, hardness: 1, ring: 0, level: -10 },
      bottom: {
        kind: 'struck',
        material: 'plastic',
        size: 0.2,
        hardness: 1,
        ring: 0.3,
        rattle: 0.1,
        at: 0.01,
      },
      plate: {
        kind: 'struck',
        material: 'metal',
        size: 0.5,
        hardness: 0.8,
        ring: 0,
        at: 0.01,
        level: -6,
      },
      desk: {
        kind: 'struck',
        material: 'wood',
        size: 0.4,
        hardness: 0.85,
        hollow: 0.3,
        ring: 0.1,
        at: 0.01,
        level: -6,
      },
      up: {
        kind: 'struck',
        material: 'plastic',
        size: 0.15,
        hardness: 1,
        ring: 0.3,
        at: 0.1,
        level: -4,
      },
    },
    variations: 6,
    vary: 0.5,
    level: -4,
  },
})

export const INTERFACE = [...SCREENS, ...GAMES, ...SIGNALS]
