// Pieces with nothing wrong in how they are mixed, each of another kind. The
// report has to find no problem in any of them: one that is told of where
// there is none makes a model spoil what was good.

import { type JsonObject } from '../../core/json'

export const CLEAN_PIECES: Readonly<Record<string, JsonObject>> = {
  harbour: {
    title: 'Harbour at six',
    tempo: 84,
    key: 'D minor',
    parts: {
      keys: { sound: 'felt-piano', preset: 'Close and creaky', send: { hall: -12 } },
      bass: { sound: 'string-bass', level: -1 },
      drums: { sound: 'drum-kit', preset: 'Brushed' },
      pad: { sound: 'organ', effects: ['auto-filter'], send: { hall: -9 } },
    },
    spaces: { hall: { device: 'hall-reverb', preset: 'Dark hall' } },
    sections: {
      A: {
        bars: 4,
        chords: 'Dm9 | Bbmaj7 | F6 | C6/9',
        play: {
          keys: 'D4:1 F4:0.5 A4:0.5 C5:2 | D5:1.5 C5:0.5 A4:2 | [F4 A4 D5]:4 | r:1 G4:1 A4:2',
          bass: { follow: 'bass' },
          drums: { steps: { kick: 'x.....x.x.......', snare: '....x.......x...' } },
          pad: { follow: 'chords' },
        },
      },
      B: { like: 'A', chords: 'Gm9 | Dm9 | Bbmaj7 | A7', play: { drums: 'off' } },
    },
    form: 'A A B A',
  },
  glasshouse: {
    title: 'Glasshouse',
    tempo: 60,
    meter: '5/4',
    key: 'E major',
    parts: {
      pad: { sound: 'aurora', send: { deep: -10 } },
      low: { sound: 'deep-roots', level: -2 },
      bells: { sound: 'modal-bells', send: { deep: -8 }, pan: -0.3 },
      rain: { sound: 'outdoors' },
    },
    spaces: { deep: 'bloom-reverb' },
    sections: {
      A: {
        bars: 4,
        chords: 'Emaj9 | C#m7 | Amaj7 | B6',
        play: {
          pad: { follow: 'chords' },
          low: { hold: 'E2' },
          rain: { hold: true },
          bells: 'B4:2 G#5:3 | r:5 | E5:1 F#5:1 B5:3 | r:2 C#5:3',
        },
      },
      B: { like: 'A', chords: 'F#m9 | Amaj7 | Emaj9 | B6', play: { rain: 'off' } },
    },
    form: 'A B A',
  },
  station: {
    title: 'Night station',
    tempo: 126,
    key: 'A minor',
    parts: {
      drums: { sound: 'club-kit' },
      bass: { sound: 'acid-bass', duck: 'drums' },
      stabs: { sound: 'fm-glass', role: 'chords', send: { room: -14 } },
      lead: { sound: 'bent-blade', send: { echo: -12 } },
      air: { sound: 'common-air', role: 'pad', duck: 'drums' },
    },
    spaces: { room: 'plate-reverb', echo: 'tape-echo' },
    sections: {
      A: {
        bars: 8,
        chords: 'Am7 | Am7 | Fmaj7 | G | Am7 | Am7 | Dm7 | E7',
        play: {
          drums: {
            steps: {
              kick: 'x...x...x...x...',
              clap: '....x.......x...',
              'closed hat': '..x...x...x...x.',
            },
          },
          bass: { follow: 'bass', rhythm: '..x...x...x...x.' },
          stabs: { follow: 'chords', rhythm: '...x..x....x....' },
          air: { follow: 'chords' },
        },
      },
      B: {
        like: 'A',
        play: {
          lead: 'A4:1.5 C5:0.5 E5:2 | D5:1 C5:1 A4:2 | F4:1.5 A4:0.5 C5:2 | B4:4 | A4:1.5 C5:0.5 E5:2 | G5:1 E5:1 D5:2 | F5:1 E5:1 D5:2 | E5:4',
        },
      },
    },
    form: 'A B',
  },
  waltz: {
    title: 'Waltz for a small room',
    tempo: 138,
    meter: '3/4',
    key: 'G major',
    parts: {
      tune: { sound: 'flute', send: { room: -12 } },
      harp: { sound: 'harp', pan: 0.3, send: { room: -14 } },
      strings: { sound: 'chamber-strings', send: { room: -12 } },
      bass: { sound: 'string-bass' },
    },
    spaces: { room: 'hall-reverb' },
    sections: {
      A: {
        bars: 8,
        chords: 'G | D/F# | Em | Bm | C | G/B | Am7 | D7',
        play: {
          tune: 'D5:2 B4:1 | A4:2 F#4:1 | G4:1 B4:1 E5:1 | D5:3 | C5:2 E5:1 | D5:2 B4:1 | C5:1 B4:1 A4:1 | D5:3',
          harp: { follow: 'arp', every: 0.5 },
          strings: { follow: 'chords' },
          bass: { follow: 'bass' },
        },
      },
    },
    form: 'A A',
  },
  bedroom: {
    title: 'Late in the week',
    tempo: 76,
    key: 'Eb major',
    feel: { swing: 0.6 },
    parts: {
      keys: { sound: 'tine-piano', send: { plate: -14 } },
      bass: { sound: 'sub-bass' },
      drums: { sound: 'drum-kit' },
      guitar: { sound: 'guitar', role: 'lead', pan: 0.25, send: { plate: -10 } },
      dust: { sound: 'shortwave' },
    },
    spaces: { plate: 'plate-reverb' },
    sections: {
      A: {
        bars: 4,
        chords: 'Ebmaj9 | Cm9 | Fm9 | Bb13',
        play: {
          keys: { follow: 'chords', rhythm: 'x.....x...x.....' },
          bass: { follow: 'bass', rhythm: 'x......xx.......' },
          drums: {
            steps: { kick: 'x......xx.......', snare: '....x.......x..o', hat: 'x.x.x.x.x.x.x.x.' },
          },
          dust: { hold: true },
        },
      },
      B: {
        like: 'A',
        play: {
          guitar: 'G4:1 Bb4:1 F4:2 | Eb4:1.5 D4:0.5 C4:2 | Ab4:1 C5:1 G4:2 | F4:1 D4:1 Bb3:2',
        },
      },
    },
    form: 'A B A B',
  },
  arcade: {
    title: 'Second player',
    tempo: 150,
    key: 'C minor',
    parts: {
      lead: { sound: 'wavetable', role: 'lead' },
      arp: { sound: 'spun-wire', pan: -0.4 },
      bass: { sound: 'ladder-bass' },
      drums: { sound: 'glitch-kit', role: 'percussion' },
      beat: { sound: 'drum-kit' },
    },
    sections: {
      A: {
        bars: 8,
        chords: 'Cm | Cm | Ab | Bb | Cm | Cm | Fm | G',
        play: {
          lead: 'C5:1 Eb5:1 G5:2 | F5:1 Eb5:1 D5:1 Eb5:1 | C5:2 Ab4:2 | Bb4:4 | C5:1 Eb5:1 G5:2 | Bb5:1 G5:1 Eb5:2 | F5:1 Ab5:1 C6:2 | B5:4',
          arp: { follow: 'arp', every: 0.25, order: 'up-down' },
          bass: { follow: 'bass', line: 'octaves', every: 0.5 },
          drums: { steps: { click: 'x.x.x.x.x.x.x.x.', zap: '..............x.' } },
          beat: { steps: { kick: 'x.......x.x.....', snare: '....x.......x...' } },
        },
      },
    },
    form: 'A A',
  },
  alone: {
    title: 'One piano',
    tempo: 66,
    key: 'F# minor',
    parts: { piano: { sound: 'felt-piano', send: { hall: -10 } } },
    spaces: { hall: 'hall-reverb' },
    sections: {
      A: {
        bars: 4,
        play: {
          piano: [
            'F#4:1 A4:1 C#5:2 | B4:1.5 A4:0.5 G#4:2 | A4:1 F#4:1 E4:2 | F#4:4',
            'F#2:4 | B2:4 | D3:4 | [F#2 C#3]:4',
          ],
        },
      },
    },
    form: 'A A',
  },
  chapel: {
    title: 'Chapel, empty',
    tempo: 54,
    key: 'Bb major',
    parts: {
      choir: { sound: 'choir', send: { nave: -8 } },
      organ: { sound: 'organ', role: 'pad' },
      bell: { sound: 'tierce-bells', level: -2, send: { nave: -6 } },
      low: { sound: 'organ', role: 'bass' },
    },
    spaces: { nave: 'ether-reverb' },
    sections: {
      A: {
        bars: 4,
        chords: 'Bb | Gm7 | Eb | F',
        play: {
          choir: { follow: 'chords', range: ['F3', 'F5'] },
          organ: { follow: 'chords', range: ['Bb3', 'Bb5'] },
          low: { follow: 'bass' },
          bell: 'Bb4:4 | r:4 | Eb5:4 | r:4',
        },
      },
    },
    form: 'A A',
  },
  four: {
    title: 'Four drums and a chord',
    tempo: 104,
    key: 'D minor',
    parts: {
      kick: { sound: 'club-kit' },
      snare: { sound: 'drum-kit' },
      hats: { sound: 'club-kit', pan: 0.2 },
      bass: { sound: 'fm-bass' },
      chords: { sound: 'organ' },
    },
    sections: {
      A: {
        bars: 4,
        chords: 'Dm7 | Dm7 | G7 | A7',
        play: {
          kick: { steps: { kick: 'x...x...x...x..x' } },
          snare: { steps: { snare: '....x.......x...' } },
          hats: { steps: { 'closed hat': 'x.x.x.x.x.x.x.x.' } },
          bass: { follow: 'bass', rhythm: 'x..x..x.x..x..x.' },
          chords: { follow: 'chords', rhythm: '..x...x...x...x.' },
        },
      },
    },
    form: 'A A',
  },
  loop: {
    title: 'Under the pier',
    tempo: 70,
    key: 'C minor',
    loop: true,
    parts: {
      ground: { sound: 'drone', level: -1 },
      sand: { sound: 'singing-sand', send: { far: -10 } },
      drops: { sound: 'mallets' },
      // As it comes it is chimes in the wind, which play in C major.
      sea: { sound: 'outdoors', preset: 'Small stream', level: 2 },
    },
    spaces: { far: 'hall-reverb' },
    sections: {
      A: {
        bars: 8,
        chords: 'Cm9 | Cm9 | Abmaj7 | Abmaj7 | Fm9 | Fm9 | Gm7 | Gm7',
        play: {
          ground: { hold: 'C2' },
          sand: { follow: 'chords' },
          sea: { hold: true },
          drops: 'r:2 G4:1 C5:1 | r:4 | Eb5:2 D5:2 | r:4 | C5:1 Ab4:3 | r:4 | r:1 Bb4:1 D5:2 | r:4',
        },
      },
    },
    form: 'A',
  },
}
