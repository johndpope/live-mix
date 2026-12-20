import { describe, expect, it } from 'vitest'

import { resolveSpace, type SpaceOptions } from '../../core/tracks/space'
import { readBank } from '../bank'
import { type BankFile, type GameBank } from '../types'

const file = (url: string): BankFile => ({
  url,
  start: 1105,
  frames: 44100,
  sampleRate: 44100,
  made: 'a1b2c3',
})

/** A bank with every field there is, as it would be read from JSON. */
const GOOD: GameBank = {
  format: 1,
  title: 'A harbour',
  sounds: {
    step: {
      sound: 'footstep-gravel',
      variations: 2,
      files: [file('step-1.wav'), file('step-2.wav')],
      level: -3,
      gap: 0.12,
      voices: 2,
      priority: 3,
      placed: true,
      held: false,
    },
    'cart wheel': {
      sound: { title: 'Wheel', layers: { wood: { kind: 'rubbed', speed: [0.2, 0.9] } } },
      held: true,
    },
    gull: { sound: 'gull-cry' },
  },
  music: {
    town: {
      piece: 'harbour-at-six',
      live: false,
      level: -2,
      layers: { beat: { parts: ['drums'], when: { crowd: 0.4, night: [0, 0.5] }, chance: 0.5 } },
      phrases: [
        { section: 'A', seconds: 22.8, files: { main: file('a.ogg'), beat: file('a-beat.ogg') } },
        { section: 'B', seconds: 11.4, files: { main: file('music/b.ogg') } },
      ],
    },
    cave: {
      piece: { title: 'Under', tempo: 60, parts: { pad: { sound: 'glass' } } },
      live: true,
      layers: { low: { when: { night: 0.5 } } },
      parts: {
        pad: {
          patch: {
            id: 'cave-pad',
            name: 'Cave pad',
            category: 'pad',
            description: 'Slow and dark.',
            instrument: { deviceId: 'glass', preset: 'Slow', params: { attack: 1.5 } },
            maker: {
              makerId: 'octaves',
              preset: 'One up',
              params: { spread: 0.5 },
              parts: { second: { deviceId: 'glass' } },
              key: { root: 2, steps: [0, 2, 3, 5, 7, 8, 10] },
              bypass: true,
            },
            effects: [{ deviceId: 'tape-echo', params: { mix: 0.2 }, bypass: false }],
          },
          level: -4,
          pan: 0.2,
          room: -12,
          layer: 'low',
          turns: [{ dial: 'night', param: 'mix', device: 1, from: 0.1, to: 0.6 }],
        },
      },
      phrases: [
        {
          section: 'A',
          seconds: 8,
          notes: { pad: [{ at: 0, seconds: 4, note: 60, velocity: 0.7 }] },
        },
      ],
    },
    storm: { player: 'storm' },
  },
  stings: {
    found: { sound: 'bell', variations: 1, files: [file('found.wav')], level: 2, under: 12 },
    lost: { piece: 'lost-in-fog' },
  },
  ambience: {
    quay: {
      beds: { sea: { sound: 'sea-calm', files: [file('sea.ogg')], level: -6, dial: 'wind' } },
      now_and_then: { gull: { every: [8, 30], when: { night: [0, 0.4] }, level: -3 } },
    },
    nothing: {},
  },
  rooms: {
    passage: { space: 'tunnel', wet: -3, muffle: 0.6 },
    hut: {
      space: {
        decaySec: 0.4,
        predelaySec: 0.01,
        attackSec: 0.02,
        brightHz: 6000,
        darkHz: 1500,
        lowCutHz: 120,
        seed: 7,
        levelDb: -3,
        grain: 0.1,
        driveDb: 6,
        driftCents: 4,
        driftHz: 0.3,
      },
    },
  },
  lines: {
    hello: {
      file: 'lines/hello.wav',
      files: [file('hello.ogg')],
      who: 'ada',
      text: 'Hello there.',
      level: 3.5,
    },
  },
  dials: { crowd: 0, night: 0.25, wind: 1 },
  mix: { music: -2, ambience: -6, effects: 0, voice: 1 },
}

const copy = (): unknown => JSON.parse(JSON.stringify(GOOD))

/**
 * The bank that was read, and of each thing said its place, its words and the
 * name that is nearest.
 */
const read = (value: unknown) => {
  const { value: bank, issues } = readBank(value)
  return {
    bank,
    said: issues.map(({ path, message, near }) => [path, message, ...(near?.slice(0, 1) ?? [])]),
  }
}

describe('a bank with nothing wrong in it', () => {
  it('is read as it was written, with every field there is', () => {
    expect(readBank(copy())).toStrictEqual({ value: GOOD, issues: [] })
  })

  it('can be empty', () => {
    expect(read({ format: 1 })).toEqual({ bank: { format: 1 }, said: [] })
    expect(read({})).toEqual({ bank: { format: 1 }, said: [] })
  })
})

/** A bank as somebody writes it who has not read what a bank is. */
const FAULTY = {
  format: 2,
  effects: { door: { sound: 'door-close' } },
  sounds: {
    door: { sound: 'door-close', gap: 'often', level: '-3' },
    '../door': { sound: 'door-close' },
    step: { sound: 'footstep-gravel', voises: 3 },
    hum: { held: true },
    bell: { sound: 'bell', voices: 400 },
  },
  music: {
    town: {
      piece: 'harbour-at-six',
      layers: {
        beat: { when: { dangr: 0.5 } },
        choir: { when: { danger: [0.9, 0.2] } },
        strings: { when: { danger: 0.2 } },
      },
      phrases: [
        {
          section: 'A',
          seconds: 8,
          files: { main: file('a.ogg'), beat: file('b.ogg'), strngs: file('s.ogg') },
        },
      ],
    },
  },
  ambience: {
    quay: {
      beds: { sea: { sound: 'sea-calm', dial: 'tide' } },
      now_and_then: { bel: { every: [8, 30] }, bell: { every: [30, 8] }, door: {} },
    },
  },
  rooms: { passage: { space: 'tunel' } },
  dials: { danger: 3 },
  mix: { musik: -3 },
}

describe('a bank with many mistakes', () => {
  it('is told all of them at once, each with its place and what would be right', () => {
    const { said } = read(FAULTY)
    expect(new Map(said.map(([path, ...rest]) => [path, rest]))).toEqual(
      new Map<string, string[]>([
        ['format', ['is 2, and banks are written in format 1']],
        [
          'effects',
          [
            'there is no "effects" here, where title, sounds, music, stings, ambience, rooms, lines, dials and mix can stand',
          ],
        ],
        ['dials.danger', ['is 3, and the value a dial begins with goes from 0 to 1']],
        ['sounds.door.gap', ['is "often", where a gap in seconds is meant, from 0 to 3600']],
        [
          'sounds',
          [
            '"../door" cannot name a sound: a name starts with a letter or a digit, ends with one of them or with _ \' or +, and holds letters, digits, spaces and - _ . \' & +, 48 characters at most',
          ],
        ],
        ['sounds.step.voises', ['there is no "voises" here', 'voices']],
        ['sounds.hum', ['has nothing to play: it needs a "sound", or "files" once it is baked']],
        [
          'sounds.bell.voices',
          ['how many of it sound at once goes from 1 to 32: 400 was brought to 32'],
        ],
        ['music.town.layers.beat.when.dangr', ['there is no dial "dangr"', 'danger']],
        [
          'music.town.layers.choir.when.danger',
          ['goes from 0.9 to 0.2, and the least has to come first'],
        ],
        ['music.town.phrases[0].files.strngs', ['there is no layer "strngs"', 'strings']],
        ['ambience.quay.beds.sea.dial', ['there is no dial "tide"', 'danger']],
        ['ambience.quay.now_and_then.bel', ['there is no sound "bel"', 'bell']],
        [
          'ambience.quay.now_and_then.bell.every',
          ['goes from 30 to 8, and the least has to come first'],
        ],
        [
          'ambience.quay.now_and_then.door.every',
          [
            'is missing: the least and the most time from one to the next in seconds, as in [8, 30]',
          ],
        ],
        ['rooms.passage.space', ['"tunel" is not a place', 'tunnel']],
        ['mix.musik', ['there is no "musik" here', 'music']],
      ]),
    )
    expect(said).toHaveLength(17)
  })

  it('still plays what can be played', () => {
    const { bank } = read(FAULTY)
    expect(bank).toEqual({
      format: 1,
      sounds: {
        door: { sound: 'door-close', level: -3 },
        step: { sound: 'footstep-gravel' },
        bell: { sound: 'bell', voices: 32 },
      },
      music: {
        town: {
          piece: 'harbour-at-six',
          // Nobody can say when two of the layers are wanted. So they are never in, and not always.
          layers: { strings: { when: { danger: 0.2 } } },
          phrases: [
            { section: 'A', seconds: 8, files: { main: file('a.ogg'), beat: file('b.ogg') } },
          ],
        },
      },
      // The same goes for a bed whose dial is not there.
      ambience: { quay: { beds: {}, now_and_then: {} } },
      rooms: { passage: {} },
      dials: { danger: 0 },
      mix: {},
    })
  })

  it.each([
    ['sounds.it', { sounds: { it: { level: 1 } } }, 'a "sound"'],
    ['sounds.it', { sounds: { it: { files: [] } } }, 'a "sound"'],
    ['stings.it', { stings: { it: { under: 6 } } }, 'a "sound" or a "piece"'],
    ['stings.it', { stings: { it: { files: [] } } }, 'a "sound" or a "piece"'],
    ['ambience.quay.beds.it', { ambience: { quay: { beds: { it: {} } } } }, 'a "sound"'],
    ['ambience.quay.beds.it', { ambience: { quay: { beds: { it: { files: [] } } } } }, 'a "sound"'],
    ['lines.it', { lines: { it: { text: 'Hello.' } } }, 'a "file"'],
    ['lines.it', { lines: { it: { files: [] } } }, 'a "file"'],
  ])('is told that there is nothing to %s, which is left out: %j', (path, bank, works) => {
    const { bank: kept, said } = read(bank)
    expect(said).toEqual([
      [path, `has nothing to play: it needs ${works}, or "files" once it is baked`],
    ])
    expect(JSON.stringify(kept)).not.toContain('"it"')
  })

  it('is not sent to what a bake writes, by a word that nothing here knows', () => {
    const odd = { zzz: 1 }
    const { said } = read({
      sounds: { door: { sound: 'door', ...odd } },
      music: { town: { piece: 'town', live: true, parts: { lead: odd }, ...odd } },
      lines: { hello: { file: 'hello.wav', ...odd } },
    })
    expect(said).toHaveLength(4)
    for (const [, message] of said) expect(message).not.toMatch(/files|phrases|patch|format/)
    // Whoever writes the notes of a piece by hand says what plays them.
    const phrases = [{ section: 'a', seconds: 2, notes: { lead: [] } }]
    const patch = { instrument: { deviceId: 'glass' } }
    const live = { town: { parts: { lead: { patch, ...odd } }, phrases } }
    expect(read({ music: live }).said).toEqual([
      ['music.town.parts.lead.zzz', expect.stringContaining('where patch, level') as string],
    ])
  })

  it('gives no list of files or phrases that has nothing in it', () => {
    const written = (files: unknown[], phrases: unknown[]) => ({
      sounds: { door: { sound: 'door', files } },
      lines: { hello: { file: 'hello.wav', files } },
      music: { town: { piece: 'town', phrases } },
    })
    const bank = {
      format: 1,
      sounds: { door: { sound: 'door' } },
      lines: { hello: { file: 'hello.wav' } },
      music: { town: { piece: 'town' } },
    }
    expect(read(written([], []))).toEqual({ bank, said: [] })
    // It is the same where none of what is in the list could be read.
    const { bank: kept, said } = read(written([7], [7]))
    expect(kept).toEqual(bank)
    expect(said).toHaveLength(3)
  })

  type Way = readonly (string | number)[]

  /** Every place in a value, as the keys that lead there. */
  const places = (value: unknown, way: Way = []): Way[] => {
    if (typeof value !== 'object' || value === null) return [way]
    const keys = Array.isArray(value) ? [...value.keys()] : Object.keys(value)
    const held = value as Record<string | number, unknown>
    return [way, ...keys.flatMap((key) => places(held[key], [...way, key]))]
  }
  const at = (value: unknown, way: Way): unknown =>
    way.reduce((one, key) => (one as Record<string | number, unknown>)[key], value)
  const kindOf = (value: unknown): string =>
    Array.isArray(value) ? 'list' : value === null ? 'null' : typeof value
  const pathOf = (way: Way): string =>
    way
      .map((key) => (typeof key === 'number' ? `[${key}]` : `.${key}`))
      .join('')
      .slice(1)

  const strangers: [unknown][] = [[null], [true], [1e300], [-1e300], ['x'], [[]], [{}]]
  it.each(strangers)('says where %j does not belong', (strange) => {
    let tried = 0
    for (const way of places(GOOD)) {
      const path = pathOf(way)
      // What is inside of a recipe or a piece is for their own readers.
      if (path === '' || /\.(sound|piece)[.[]/.test(path)) continue
      const bank = copy()
      const around = at(bank, way.slice(0, -1)) as Record<string | number, unknown>
      around[way[way.length - 1]] = strange
      const { issues } = readBank(bank)

      const right = [kindOf(at(GOOD, way))]
      if (/\.(sound|piece)$/.test(path)) right.push('string', 'object')
      if (path.endsWith('passage.space')) right.push('object')
      // One thing alone is read as a list of it.
      if (path.endsWith('beat.parts')) right.push('string')
      if (right.includes(kindOf(strange)) && typeof strange !== 'number') continue
      tried += 1
      const told = issues.some(({ path: where }) => where.startsWith(path))
      expect({ path, told }).toEqual({ path, told: true })
      // As a sentence, in which no word comes twice in a row.
      const words = issues.map(({ message }) => message)
      expect(words.filter((message) => /\b(\w+) \1\b/.test(message))).toEqual([])
    }
    expect(tried).toBeGreaterThan(70)
  })

  it('says of every place which key has no business there', () => {
    for (const way of places(GOOD)) {
      const path = pathOf(way)
      if (kindOf(at(GOOD, way)) !== 'object' || /\.(sound|piece)([.[]|$)/.test(path)) continue
      const bank = copy()
      ;(at(bank, way) as Record<string, unknown>).zzz = 'x'
      const strange = path === '' ? 'zzz' : `${path}.zzz`
      const told = readBank(bank).issues.some(({ path: where }) => where.startsWith(strange))
      expect({ strange, told }).toEqual({ strange, told: true })
    }
  })

  it('counts nothing as there whose name is no name', () => {
    const beds = { sea: { sound: 'sea-calm', dial: 'how/high' } }
    const { said } = read({ dials: { 'how/high': 1 }, ambience: { quay: { beds } } })
    expect(said).toEqual([
      ['dials', expect.stringMatching(/^"how\/high" cannot name a dial/)],
      ['ambience.quay.beds.sea.dial', 'there is no dial "how/high", and no other either'],
    ])
  })
})

describe('music in a bank', () => {
  const music = (town: object) =>
    read({ dials: { danger: 0 }, music: { town } }).said.map(([path, ...rest]) => [
      path.replace('music.town', 'town'),
      ...rest,
    ])
  const patch = { instrument: { deviceId: 'glass' } }

  it('needs something to play', () => {
    for (const bare of [{ level: -3 }, { phrases: [] }]) {
      expect(music(bare)).toEqual([
        [
          'town',
          'has nothing to play: it needs a "piece" or a "player", or "phrases" once it is baked',
        ],
      ])
      expect(read({ music: { town: bare } }).bank).toEqual({ format: 1, music: {} })
    }
    expect(music({ phrases: [{ section: 'A', seconds: 8 }] })).toEqual([
      ['town.phrases[0]', 'has nothing to play: it needs "files" or "notes"'],
    ])
  })

  it('says where the level of a layer is, which has none of its own', () => {
    const storm = { parts: ['drums'], when: { crowd: 0.5 }, level: 3 }
    const { said } = read({
      ...{ format: 1, dials: { crowd: 0 } },
      music: { town: { piece: 'harbour-at-six', layers: { storm } } },
    })
    expect(said).toEqual([
      [
        'music.town.layers.storm.level',
        'a layer has no level of its own. Give each of its parts one in the piece, as in {"piece": {"parts": {"drums": {"level": 3}}}}',
      ],
    ])
  })

  it('names the parts and the layers it has, and no others', () => {
    const { said } = read({
      music: {
        town: {
          parts: { pad: { patch, layer: 'lo' }, lead: { patch: { effects: [] } } },
          layers: { low: { parts: ['pat'] }, main: {} },
          phrases: [{ section: 'A', seconds: 8, notes: { bad: [] } }],
        },
      },
    })
    expect(new Map(said.map(([path, ...rest]) => [path, rest]))).toEqual(
      new Map<string, string[]>([
        ['music.town.layers.low.parts[0]', ['there is no part "pat"', 'pad']],
        [
          'music.town.layers.main',
          ['is what everything outside the layers is called, so no layer can have that name'],
        ],
        ['music.town.parts.pad.layer', ['there is no layer "lo"', 'low']],
        [
          'music.town.parts.lead.patch.instrument',
          ['is missing: what plays the notes, as in {"deviceId": "felt-piano"}'],
        ],
        ['music.town.phrases[0].notes.bad', ['there is no part "bad"', 'pad']],
      ]),
    )
  })

  it('says of a layer that could not be read what is wrong with it, and no more', () => {
    const layers = { beat: { when: { danger: 'high' } } }
    const phrases = [{ section: 'A', seconds: 8, files: { beat: file('a.ogg') } }]
    expect(music({ layers, phrases })).toEqual([
      ['town.layers.beat.when.danger', 'is "high", where a mark on a dial is meant, from 0 to 1'],
    ])
  })

  it('is told what to write where its notes are a text', () => {
    expect(music({ phrases: [{ section: 'A', seconds: 8, notes: 'C4 E4 G4' }] })).toEqual([
      [
        'town.phrases[0].notes',
        'is "C4 E4 G4", where a list of notes under each name is meant, written as an object',
      ],
    ])
  })

  it('turns what a part has by a dial there is', () => {
    const turn = { dial: 'danger', param: 'cutoff', from: 200, to: 4000 }
    const turns = [turn, { ...turn, device: 1 }, { ...turn, dial: 'dark' }, { param: 'x', from: 1 }]
    expect(music({ player: 'storm', parts: { pad: { patch, turns } } })).toEqual([
      [
        'town.parts.pad.turns[1].device',
        'is 1, and the place of a device (0 is the instrument) goes from 0 to 0',
      ],
      ['town.parts.pad.turns[2].dial', 'there is no dial "dark"', 'danger'],
      ['town.parts.pad.turns[3].dial', 'is missing: the dial that turns it'],
      ['town.parts.pad.turns[3].to', 'is missing: the reading of the control with the dial at 1'],
    ])
  })

  it('says of the parts of a piece that is still to be baked what a dial turns, and no patch', () => {
    const turns = [{ dial: 'danger', param: 'cutoff', device: 1, from: 200, to: 4000 }]
    const town = { piece: 'village', live: true, layers: { low: { parts: ['bass'] } } }
    const written = {
      dials: { danger: 0 },
      music: { town: { ...town, parts: { pad: { turns } } } },
    }
    const { bank, said } = read(written)
    expect(said).toEqual([])
    expect(bank?.music?.town.parts).toEqual({ pad: { turns } })
    // Without the piece there is nothing to take one from.
    expect(music({ player: 'storm', parts: { pad: { turns } } })).toEqual([
      ['town.parts.pad.patch', 'is missing: what plays the notes, and the effects after it'],
    ])
  })

  it('takes a patch that says no more than what plays', () => {
    const { bank, said } = read({ music: { town: { player: 'x', parts: { pad: { patch } } } } })
    expect(said).toEqual([])
    expect(bank?.music?.town.parts).toEqual({
      pad: {
        patch: { id: 'pad', name: 'pad', category: '', description: '', ...patch, effects: [] },
      },
    })
  })
})

describe('the files of a bank', () => {
  const url = (value: unknown) =>
    read({ sounds: { door: { files: [{ ...file('x'), url: value }] } } }).said

  it.each([
    'https://elsewhere.example/door.wav',
    '//elsewhere.example/door.wav',
    '/etc/door.wav',
    '../door.wav',
    'sounds/../../door.wav',
    'sounds/..',
    'sounds\\..\\door.wav',
    'C:\\door.wav',
    'data:audio/wav;base64,AAAA',
    '%2e%2E/door.wav',
    '..?/door.wav',
    '',
  ])('are in its folder, and %j is not', (value) => {
    const said = `is ${JSON.stringify(value)}, where the path of a file inside the bank's own folder is meant, as in "sounds/door.wav"`
    expect(url(value)).toEqual([['sounds.door.files[0].url', said]])
    expect(read({ lines: { hello: { file: value } } })).toEqual({
      bank: { format: 1, lines: {} },
      said: [['lines.hello.file', said]],
    })
  })

  it.each(['\t/etc/door.wav', ' /etc/door.wav', '.\t./door.wav', '%2E./door.wav'])(
    'are not reached around what an address leaves out: %j',
    (value) => {
      expect(new URL(value, 'https://game.example/sound/').href).not.toMatch(
        /^https:\/\/game\.example\/sound\//,
      )
      expect(url(value)).toHaveLength(1)
    },
  )

  // The page leaves %2f in an address as it is. Many a server reads a slash there.
  it.each(['..%2f..%2Fdoor.wav', 'sounds/..%2F../door.wav', '%2e%2e%5cdoor.wav'])(
    'are not reached around what a server reads in an address: %j',
    (value) => {
      expect(new URL(decodeURIComponent(value), 'https://game.example/sound/').href).not.toMatch(
        /^https:\/\/game\.example\/sound\//,
      )
      expect(url(value)).toHaveLength(1)
    },
  )

  it.each([
    'door.wav',
    'sounds/door 1.ogg',
    './a..b/...door.wav',
    'größe.wav',
    '100%.wav',
    '1%2f2.wav',
  ])('can be called %j', (value) => {
    expect(url(value)).toEqual([])
  })

  it('say where in them the sound lies', () => {
    const { bank, said } = read({ sounds: { door: { files: [{ url: 'door.wav', start: -4 }] } } })
    expect(said).toEqual([
      [
        'sounds.door.files[0].start',
        'is -4, and the first frame of the sound goes from 0 to 1000000000',
      ],
      ['sounds.door.files[0].frames', 'is missing: the number of frames the sound has'],
      ['sounds.door.files[0].sampleRate', 'is missing: the rate its frames are counted at'],
    ])
    // With no file to be had and nothing to make one from, there is no sound.
    expect(bank?.sounds).toEqual({})
  })
})

describe('the measures of a room', () => {
  const measures = Object.keys(GOOD.rooms?.hut.space ?? {}) as (keyof SpaceOptions)[]

  it.each(measures)('are held to what a room can be made with: %s', (measure) => {
    const brought = (value: number): number | undefined => {
      const bank = readBank({ rooms: { hut: { space: { [measure]: value } } } }).value
      const space = bank?.rooms?.hut.space
      return typeof space === 'object' ? space[measure] : undefined
    }
    // As the generator holds them. The dark end of a room lies under its bright one, so that is put
    // highest.
    const held = (value: number): number => {
      return resolveSpace({ brightHz: 20_000, [measure]: value })[measure]
    }
    for (const far of [-1e10, 1e10]) expect(brought(far)).toBe(held(far))
  })
})
