// What a game does in a rehearsal, read from a list of timed cues. Each cue
// becomes calls of the game's own sound, so what is held to here is which of
// them come, when, and with what. A mistake in a cue has to be told before
// anything is rendered: in a rehearsal nobody hears that a sound was missing.

import { describe, expect, it } from 'vitest'

import { type GameAudio, type GameBank } from '../../game'
import { readScript } from '../game/script'
import { issueLine } from '../issues'

const BANK: GameBank = {
  format: 1,
  dials: { danger: 0, wind: 0.2 },
  sounds: {
    step: { sound: 'footstep-wood', placed: true },
    door: { sound: 'door-creak' },
    engine: { sound: 'engine-idle', held: true, placed: true },
  },
  music: { village: { piece: 'village' }, forest: { piece: 'forest' } },
  stings: { won: { sound: 'chime' } },
  ambience: { night: {} },
  rooms: { hall: { space: 'hall' } },
  lines: { welcome: { file: 'welcome.wav' } },
}

type Played = [at: number, call: string, ...args: unknown[]]

/** Every call that a script makes of a game, with when it does. */
function playedBy(script: unknown, seconds: unknown = 40, bank = BANK): Played[] {
  const { value, issues } = readScript({ script, seconds }, bank)
  if (!value) throw new Error(issues.map(issueLine).join('\n'))
  const played: Played[] = []
  for (const { at, run } of value.calls) {
    const heard =
      (call: string | symbol) =>
      (...args: unknown[]) =>
        void played.push([at, String(call), ...args])
    run(new Proxy({}, { get: (_, call) => heard(call) }) as GameAudio)
  }
  return played
}

/** What is said of a script, a line for each. */
const saidOf = (script: unknown, seconds: unknown = 40, bank = BANK): string[] =>
  readScript({ script, seconds }, bank).issues.map(issueLine)

const near = (value: number): unknown => expect.closeTo(value, 6)

describe('a script', () => {
  it('is the calls of a game, each at its time', () => {
    const played = playedBy([
      { at: 12, dial: { danger: 1 } },
      { at: 0, music: 'village', ambience: 'night', room: 'hall' },
      { at: 20, say: 'welcome' },
      { at: 30, sting: 'won' },
      { at: 31, play: 'door' },
      { at: 36, music: null, room: null },
    ])
    expect(played).toEqual([
      [0, 'room', 'hall'],
      [0, 'ambience', 'night'],
      [0, 'music', 'village'],
      [12, 'dial', 'danger', 1],
      [20, 'say', 'welcome', {}],
      [30, 'sting', 'won'],
      [31, 'play', 'door', {}],
      [36, 'room', null],
      [36, 'music', null],
    ])
  })

  it('has every other call of a game as well', () => {
    const played = playedBy([
      { at: 1, volume: { music: 0.5, all: 0.8 }, mute: true },
      { at: 2, mute: false, pause: true },
      { at: 3, resume: true, hush: true },
      { at: 4, reset: true },
      { at: 5, say: 'welcome', urgent: true, x: 0.5, distance: 4, behind: true },
      { at: 6, play: 'step', id: 'ada', strength: 0.3, x: -1 },
    ])
    expect(played).toEqual([
      [1, 'mute', true],
      [1, 'volume', 'music', 0.5],
      [1, 'volume', 'all', 0.8],
      [2, 'mute', false],
      [2, 'pause'],
      [3, 'hush'],
      [3, 'resume'],
      [4, 'reset'],
      [5, 'say', 'welcome', { x: 0.5, distance: 4, behind: true, urgent: true }],
      [6, 'play', 'step', { x: -1, strength: 0.3, id: 'ada' }],
    ])
  })

  it('plays a sound again and again until a time, on its way from one place to another', () => {
    const played = playedBy([
      { at: 2, play: 'step', every: 0.4, until: 10, x: [-1, 1], distance: 3 },
    ])
    // Eight seconds at two and a half in a second. None comes at the end itself.
    expect(played).toHaveLength(20)
    expect(played[0]).toEqual([2, 'play', 'step', { x: -1, distance: 3 }])
    expect(played[10]).toEqual([near(6), 'play', 'step', { x: near(0), distance: 3 }])
    expect(played[19]).toEqual([near(9.6), 'play', 'step', { x: near(0.9), distance: 3 }])
    // With no such time it goes on to the end of the rehearsal.
    expect(playedBy([{ at: 5, play: 'step', every: 0.5 }], 10)).toHaveLength(10)
  })

  it('says where what is held is ten times a second, and lets go of it at the end', () => {
    const played = playedBy([{ at: 25, hold: 'engine', until: 32, x: [-1, 1] }])
    expect(played).toHaveLength(71)
    expect(played[0]).toEqual([25, 'hold', 'engine', 'engine at 25', { x: -1 }])
    expect(played[35]).toEqual([near(28.5), 'hold', 'engine', 'engine at 25', { x: near(0) }])
    expect(played[70]).toEqual([32, 'letGo', 'engine', 'engine at 25'])
    // One that nothing ends is held to the last.
    const held = playedBy([{ at: 1, hold: 'engine', id: 'boat' }], 3)
    expect(held.map(([, call]) => call)).toEqual(Array.from({ length: 20 }, () => 'hold'))
    expect(held[0][3]).toBe('boat')
  })

  it('draws what is held louder and softer, one cue after the other for one thing', () => {
    const played = playedBy([
      { at: 1, hold: 'engine', id: 'boat', level: [-30, 0], until: 3 },
      { at: 3, hold: 'engine', id: 'boat', until: 5 },
      { at: 5, hold: 'engine', id: 'boat', level: [0, -20], until: 9 },
    ])
    const levels = played.map(([at, call, , , spot]) => [at, call === 'hold' ? spot : call])
    expect(levels[0]).toEqual([1, { level: -30 }])
    expect(levels[10]).toEqual([near(2), { level: near(-15) }])
    expect(levels[20]).toEqual([3, {}])
    expect(levels[60]).toEqual([near(7), { level: near(-10) }])
    expect(levels.slice(-1)).toEqual([[9, 'letGo']])
    expect(played.filter(([, call]) => call === 'letGo')).toHaveLength(1)
  })

  it('goes on with what is held when a game begins again, and does not take it for over', () => {
    const played = playedBy(
      [
        { at: 0, hold: 'engine', id: 'boat' },
        { at: 1, reset: true },
      ],
      2,
    )
    const after = played.slice(played.findIndex(([, call]) => call === 'reset') + 1)
    expect(after.length).toBeGreaterThanOrEqual(9)
    expect(after.every(([, call, , id]) => call === 'hold' && id === 'boat')).toBe(true)
  })

  it('takes a thing that is held on from place to place, with no end between', () => {
    const played = playedBy(
      [
        { at: 1, hold: 'engine', id: 'boat', until: 2, distance: [10, 2] },
        { at: 2, hold: 'engine', id: 'boat', until: 3, distance: [2, 20] },
        { at: 2, hold: 'engine', id: 'cart', until: 2.5 },
      ],
      5,
    )
    const boat = played.filter(([, , , id]) => id === 'boat')
    expect(boat.map(([, call]) => call)).toEqual([
      ...Array.from({ length: 20 }, () => 'hold'),
      'letGo',
    ])
    expect(boat[10]).toEqual([2, 'hold', 'engine', 'boat', { distance: 2 }])
    expect(boat[20][0]).toBe(3)
    expect(played.filter(([, call, , id]) => call === 'letGo' && id === 'cart')).toHaveLength(1)
  })

  it('has a thing that two cues hold at once where the later of them says', () => {
    const played = playedBy([
      { at: 0, hold: 'engine', id: 'boat', until: 1, x: -1 },
      { at: 0.4, hold: 'engine', id: 'boat', until: 0.6, x: 1 },
    ])
    const where = played.map(([, call, , , spot]) => (spot as { x: number } | undefined)?.x ?? call)
    expect(where).toEqual([-1, -1, -1, -1, 1, 1, -1, -1, -1, -1, 'letGo'])
  })

  it('gives a change of music, ambience or room the time that it says, and no other one', () => {
    const played = playedBy([
      { at: 1, room: 'hall', ambience: 'night', music: null, over: 0.5 },
      { at: 2, room: null, over: 0 },
      { at: 3, music: 'village', ambience: null },
    ])
    expect(played).toEqual([
      [1, 'room', 'hall', { over: 0.5 }],
      [1, 'ambience', 'night', { over: 0.5 }],
      [1, 'music', null, { over: 0.5 }],
      [2, 'room', null, { over: 0 }],
      [3, 'ambience', null],
      [3, 'music', 'village'],
    ])
  })

  it('has a length of its own where none is given', () => {
    const { value, issues } = readScript({ script: [{ at: 7, play: 'door' }] }, BANK)
    expect(value?.seconds).toBe(12)
    expect(issues.map(({ kind, path }) => [kind, path])).toEqual([['mended', 'seconds']])
    // What goes on until later than the last cue is heard to its end.
    const steps = { at: 1, play: 'step', every: 0.5, until: 20 }
    expect(readScript({ script: [steps, { at: 3, play: 'door' }] }, BANK).value?.seconds).toBe(25)
  })
})

describe('what is wrong in a script', () => {
  it('is a name that the bank lacks, with the nearest that it has', () => {
    const said = saidOf([
      { at: 0, music: 'vilage', ambience: 'nigth', room: 'hal' },
      { at: 1, play: 'stp', dial: { dangr: 1 } },
      { at: 2, say: 'welcom' },
      { at: 3, sting: 'wn' },
    ])
    expect(said).toEqual([
      'script[0].room: there is no room "hal". Nearest: hall.',
      'script[0].ambience: there is no ambience "nigth". Nearest: night.',
      'script[0].music: there is no music "vilage". Nearest: village.',
      'script[1].dial.dangr: there is no dial "dangr". Nearest: danger.',
      'script[1].play: there is no sound "stp". Nearest: step.',
      'script[2].say: there is no line "welcom". Nearest: welcome.',
      'script[3].sting: there is no sting "wn". Nearest: won.',
    ])
    expect(saidOf([{ at: 1, music: false }])).toEqual([
      'script[0].music: is false, where the name of music, or null for none, is meant',
    ])
  })

  it('is a thing that another call plays', () => {
    expect(saidOf([{ at: 1, play: 'won' }])).toEqual([
      'script[0].play: "won" is a sting, and "sting" plays it',
    ])
    expect(saidOf([{ at: 1, sting: 'welcome' }])[0]).toContain('"say"')
    const [held, kept] = saidOf([
      { at: 1, hold: 'door' },
      { at: 2, play: 'engine' },
    ])
    // Most of what is meant to be held is struck once. A bake sees to it that the rest goes round, so it has to be told.
    expect(held).toMatch(
      /^script\[0\]\.hold: "door" is not held in the bank\. "play" plays it once/,
    )
    expect(held).toContain('{"sounds":{"door":{"held":true}}}')
    expect(kept).toContain('"hold"')
  })

  it('is a time that cannot be', () => {
    expect(saidOf([{ play: 'door' }])[0]).toMatch(/^script\[0\]\.at: is missing/)
    expect(saidOf([{ at: 50, play: 'door' }])[0]).toMatch(
      /^script\[0\]\.at: is 50, .* 40: .*"seconds"/,
    )
    expect(saidOf([{ at: 8, hold: 'engine', until: 5 }])[0]).toMatch(/^script\[0\]\.until: is 5/)
    expect(saidOf([{ at: 1, play: 'door', until: 5 }])[0]).toContain('"every"')
    expect(saidOf([{ at: 1, sting: 'won', every: 2 }])[0]).toContain('"play"')
    expect(saidOf([{ at: 1, play: 'door' }], 4000)[0]).toMatch(/^seconds: is 4000/)
  })

  it('is a place that nothing is at, or that a sound which comes once would move over', () => {
    expect(saidOf([{ at: 1, music: 'village', x: 1 }])[0]).toMatch(/^script\[0\]\.x: /)
    expect(saidOf([{ at: 1, play: 'step', x: [-1, 1] }])[0]).toContain('"every"')
    expect(saidOf([{ at: 1, say: 'welcome', strength: 0.5 }])[0]).toMatch(
      /^script\[0\]\.strength: /,
    )
    expect(saidOf([{ at: 1, play: 'step', x: 'left' }])[0]).toContain('"left"')
    expect(saidOf([{ at: 1, music: 'village', level: -6 }])[0]).toMatch(/^script\[0\]\.level: /)
  })

  it('is a time for a change that nothing changes in, or that is longer than one takes', () => {
    expect(saidOf([{ at: 1, sting: 'won', over: 2 }])).toEqual([
      'script[0].over: goes with "room", "ambience" or "music", and this cue has none',
    ])
    expect(saidOf([{ at: 1, room: 'hall', over: 31 }])).toEqual([
      'script[0].over: is 31, and how long a change takes, in seconds, goes from 0 to 30',
    ])
    expect(saidOf([{ at: 1, room: 'hall', over: 'slowly' }])[0]).toMatch(/^script\[0\]\.over: /)
  })

  it('is a cue that does nothing, and a word that no cue has', () => {
    expect(saidOf([{ at: 1 }])[0]).toMatch(/^script\[0\]: does nothing/)
    expect(saidOf([{ at: 1, plya: 'door' }])[0]).toContain('Nearest: play')
    const [let_go] = saidOf([{ at: 1, letGo: 'engine' }])
    expect(let_go).toContain('"until"')
    // With no cue there is none that a length could be counted from.
    for (const [script, what] of [
      [undefined, 'is missing'],
      [[], 'has no cue in it'],
    ] as const) {
      const { issues } = readScript({ script }, BANK)
      expect(issues.map(issueLine)).toEqual([expect.stringMatching(`^script: ${what}`)])
    }
  })

  it('is more of it than a rehearsal can do', () => {
    const steps = Array.from({ length: 900 }, () => ({ at: 0, play: 'step', every: 0.05 }))
    expect(saidOf(steps, 600)[0]).toContain('10800000')
  })

  it('is told all at once, and nothing is made of it then', () => {
    const { value, issues } = readScript(
      {
        script: [{ at: 1, play: 'stp' }, 'door', { at: 'soon', music: 'village' }],
        seconds: 'long',
      },
      BANK,
    )
    expect(value).toBeNull()
    expect(issues.map(({ path }) => path)).toEqual([
      'seconds',
      'script[0].play',
      'script[1]',
      'script[2].at',
    ])
  })
})

describe('what a script says and nobody will hear', () => {
  it('is where a sound is that does not stand anywhere', () => {
    const said = saidOf([{ at: 1, play: 'door', x: 1 }])
    expect(said[0]).toMatch(/^script\[0\]\.x: /)
    expect(said[0]).toContain('{"sounds":{"door":{"placed":true}}}')
    expect(readScript({ script: [{ at: 1, play: 'door', x: 1 }] }, BANK).value).not.toBeNull()
    expect(saidOf([{ at: 1, play: 'step', x: 1 }])).toEqual([])
  })
})
