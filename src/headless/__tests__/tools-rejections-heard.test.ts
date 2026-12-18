// What a name means that is said of something they heard: the sound that is
// called so in there, before all others that are called so as well. A trial has
// its sounds, a piece what its parts play and what that goes through, a sound
// effect its layers, a game its places, and a reel what it was cut from. What is
// not in there is rejected all the same, and is not kept as heard there.

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { madeId } from '../../library/__tests__/made-sounds'
import { asDocument, type ReelDocument } from '../listening/kept'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { type ToolLibrary } from '../tools/library'
import { digestOfDocument } from '../tools/records'
import { type KeptWork, type WorkKind } from '../tools/works'
import {
  answerOf,
  instrumentIn,
  keptIn,
  kicks,
  liftIn,
  pianoNotes,
  pieceOf,
  say,
  searched,
  trialOf,
  wrongIn,
} from './rejections-support'
import { readAssetsFromSource } from './support'
import { hostOf, kitOf, libraryOf, listed } from './tools-support'
import { soundOf, workOf } from './works-cases'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)

const SAMPLES = '/home/me/Samples'
const [KICK, TICK, STEP, CRASH, DARK] = [1, 11, 20, 30, 41].map(madeId)

let library: ToolLibrary
let host: ToolHost
beforeEach(() => {
  library = libraryOf({
    [SAMPLES]: [
      ...kicks('Kicks', ['1', '2'], 1),
      ...kicks('Others', ['1'], 11),
      ...pianoNotes('Old Piano', 'Piano', 100),
      listed('Steps/Piano F4.wav', { number: 20, seconds: 2 }),
      listed('Steps/Piano F#4.wav', { number: 21, seconds: 2 }),
      listed('Loose/Crash.wav', { number: 30, seconds: 2 }),
      listed('Loose/Drift @90.wav', { number: 31, seconds: 5 }),
      listed('Steps/Drift @90.wav', { number: 32, seconds: 5 }),
      listed('Drums/Kick Dark.wav', { number: 40, seconds: 0.3 }),
      listed('Drums/Crash Dark.wav', { number: 41, seconds: 0.3 }),
      kitOf('Drums/Found Kit.sfz', [
        [36, 40],
        [49, 41],
      ]),
    ],
  })
  host = hostOf({ library })
})

/** Keeps something that was made under a title, by what it was made from. */
const made = (title: string, document: JsonObject, kind: WorkKind = 'piece'): Promise<KeptWork> =>
  host.works.keep({ ...workOf(title, 1, kind), document }, [soundOf(1)])

/** What is rejected, each by its id with its preset, and what it is kept as heard in. */
async function out() {
  const all = (await keptIn(host)).map(({ id, preset, of }) => [
    preset === undefined ? id : `${id}: ${preset}`,
    of,
  ])
  return all.sort(([a = ''], [b = '']) => (a < b ? -1 : 1))
}

const OTHERS = (device: string): string =>
  `${device} is still offered with its other presets: "whole":"instrument" rejects those too.`

// --- A trial --------------------------------------------------------------------------------------

describe('a name beside a trial', () => {
  const TRIAL = 'trial-of-keys@1'
  let of: KeptWork
  beforeEach(async () => {
    await host.works.keep(workOf('Slow drip', 1, 'sound'), [soundOf(1)])
    await host.works.keep(workOf('Slow drip', 2, 'sound'), [soundOf(2)])
    of = trialOf([
      ['dusk', 'Dusk: Wide pulse', 'Wide pulse'],
      ['horns', 'Horns: Open fifths pad', 'Open fifths pad'],
      ['acid-dub-weight', 'Acid dub weight'],
      ['slow-drip@1', 'Slow drip'],
      [STEP, 'Piano F4'],
      ['felt-piano', 'Felt Piano'],
    ])
  })

  it.each([
    ['horns', 'horns: Open fifths pad'],
    ['Horns', 'horns: Open fifths pad'],
    ['Open fifths pad', 'horns: Open fifths pad'],
    ['Horns: Open fifths pad', 'horns: Open fifths pad'],
    ['Dusk', 'dusk: Wide pulse'],
    // It was heard as it comes, which is with that preset.
    ['felt piano', 'felt-piano: Felt'],
    // The instrument of a preset that has an id of its own.
    ['acid-bass', 'acid-bass: acid-dub-weight'],
    ['Acid bass', 'acid-bass: acid-dub-weight'],
    // There is a later one of that title, which they did not hear.
    ['Slow drip', 'slow-drip@1'],
    ['slow-drip', 'slow-drip@1'],
  ])('means what was heard there: %s', async (asked, meant) => {
    await say(host, { of, reject: [asked], said: 'never again' })
    expect(await out()).toEqual([[meant, TRIAL]])
    expect(await say(host, { of, allow: [asked] })).toContain('is offered again.')
    expect(await out()).toEqual([])
  })

  it.each(['1', 'slow-drip@1', 'Slow drip'])(
    'means that one also where another one has its name by now: %s',
    async (asked) => {
      const heard = { number: 1, id: 'slow-drip@1', name: 'Slow drip', digest: 'as it was then' }
      of = { ...of, document: { ...of.document, sounds: [heard] } }
      await say(host, { of, reject: [asked], said: 'no' })
      expect(await keptIn(host)).toMatchObject([
        { id: 'slow-drip@1', digest: 'as it was then', of: TRIAL },
      ])
      await say(host, { of, allow: [asked] })
      expect(await keptIn(host)).toEqual([])
    },
  )

  it('is answered as the number of it is, and leaves the rest of the instrument', async () => {
    const said = 'horns with the preset "Open fifths pad" is not offered again ("too brassy"). '
    expect(await say(host, { of, reject: ['horns'], said: 'too brassy' })).toBe(
      `${said}${OTHERS('horns')}`,
    )
    const { builtIn } = await searched(host, { text: 'horns', kind: 'instrument', limit: 40 })
    expect(builtIn).toContain('horns: Horn swell')
    expect(builtIn).not.toContain('horns: Open fifths pad')
  })

  it('takes all of the instrument where they say so, however many of its presets were heard', async () => {
    of = trialOf([
      ['horns', 'Horns: Open fifths pad', 'Open fifths pad'],
      ['horns', 'Horns: Trombone', 'Trombone'],
    ])
    for (const back of ['horns', 'Horns']) {
      await say(host, { of, reject: ['horns'], whole: 'instrument', said: 'no brass' })
      expect(await out()).toEqual([['horns', TRIAL]])
      expect(await say(host, { of, allow: [back] })).toBe('horns is offered again.')
      expect(await out()).toEqual([])
    }
  })

  it('is that of nothing in there where a sign tells the two apart', async () => {
    const said = await say(host, { of, reject: ['Piano F#4'], said: 'out of tune' })
    expect(await out()).toEqual([[madeId(21), undefined]])
    expect(said).toMatch(/It is not in trial-of-keys@1\.$/)
  })

  it('takes nothing where it is that of several, and names their numbers', async () => {
    of = trialOf([
      ['dusk', 'Dusk: Wide pulse', 'Wide pulse'],
      ['horns', 'Horns: Open fifths pad', 'Open fifths pad'],
      ['dusk', 'Dusk: Slow bloom', 'Slow bloom'],
    ])
    expect(await wrongIn(host, { of, reject: ['Dusk'], said: 'never again' })).toEqual([
      '"Dusk" is the name of 2 sounds in trial-of-keys@1. Send the one that is meant: "1" or "3".',
    ])
    expect(await keptIn(host)).toEqual([])
    // Of those the one that was rejected comes back, and no other one is meant by it.
    await say(host, { of, reject: ['3'] })
    await say(host, { of, allow: ['dusk'] })
    expect(await keptIn(host)).toEqual([])
    await say(host, { of, reject: ['1', '3'] })
    expect(await wrongIn(host, { of, allow: ['dusk'] })).toEqual([
      '"dusk" is the name of 2 things that were rejected. Send the one that is meant: dusk: Wide pulse or dusk: Slow bloom.',
    ])
  })

  it('is told of where the same call likes one that would go with it', async () => {
    const said = { of, liked: ['Dusk'], reject: ['1'], whole: 'instrument' as const }
    expect(await wrongIn(host, { ...said, reject: ['dusk'] })).toEqual([
      '"Dusk" is in "liked", and it goes with dusk, which would be rejected. "allow":["Dusk"] in the same call keeps it.',
    ])
    await say(host, { ...said, allow: ['Dusk'] })
    expect(await keptIn(host)).toMatchObject([
      { what: 'instrument', id: 'dusk', except: [{ what: 'preset', preset: 'Wide pulse' }] },
    ])
  })
})

// --- A piece --------------------------------------------------------------------------------------

/** What the piece plays that most of these tests speak of. */
const NIGHT = pieceOf(
  {
    wide: { sound: 'dusk', preset: 'Wide pulse' },
    brass: { sound: 'horns', preset: 'Open fifths pad', effects: [{ device: 'compressor' }] },
    kick: { sound: KICK },
    drip: 'slow-drip@1',
    kit: { sound: 'club-soft-touch' },
    'low end': { sound: 'fm-glass' },
  },
  {
    spaces: { room: { device: 'expanse', params: { decay: 2 } }, echo: 'delay' },
    mix: {
      effects: [
        { device: 'stereo-widener', params: { width: 1.2 } },
        { device: 'tape', preset: 'Mastering deck' },
      ],
    },
  },
)

describe('a name beside a piece', () => {
  const PIECE = 'night-walk@1'
  let of: KeptWork
  beforeEach(async () => {
    await host.works.keep(workOf('Slow drip', 1, 'sound'), [soundOf(1)])
    await host.works.keep(workOf('Slow drip', 2, 'sound'), [soundOf(2)])
    of = await made('Night walk', NIGHT)
  })

  it('is that of a part, and means what that plays there', async () => {
    const said = 'never that one again'
    const text = await say(host, { of, reject: ['wide'], said })
    expect(text).toBe(
      `"wide" plays dusk with the preset "Wide pulse" there, and that is not offered again (${JSON.stringify(said)}). ${OTHERS('dusk')}`,
    )
    expect(await keptIn(host)).toMatchObject([
      { what: 'preset', id: 'dusk', preset: 'Wide pulse', why: said, of: PIECE },
    ])
    const { text: found, builtIn } = await searched(host, { text: 'dusk wide pulse pad' })
    expect(builtIn).not.toContain('dusk: Wide pulse')
    expect(found).toContain('dusk with the preset "Wide pulse" ("never that one again")')

    expect(await say(host, { of, allow: ['wide'] })).toBe(
      'dusk with the preset "Wide pulse" is offered again.',
    )
    expect(await keptIn(host)).toEqual([])
  })

  it.each<readonly [asked: string, meant: string]>([
    ['Low End', 'fm-glass: Glass bell'],
    ['drip', 'slow-drip@1'],
    ['kit', 'club-kit: club-soft-touch'],
    // By what the sounds in there are called, and what they go through.
    ['horns', 'horns: Open fifths pad'],
    ['Slow drip', 'slow-drip@1'],
    ['club-kit', 'club-kit: club-soft-touch'],
    ['tape', 'tape: Mastering deck'],
    ['Mastering deck', 'tape: Mastering deck'],
    // An effect with settings of its own begins as it comes, which is with this preset.
    ['stereo-widener', 'stereo-widener: Normal'],
    ['room', 'expanse: Open space'],
  ])('means one thing there: %s', async (asked, meant) => {
    await say(host, { of, reject: [asked], said: 'never again' })
    expect(await out()).toEqual([[meant, PIECE]])
    await say(host, { of, allow: [asked] })
    expect(await out()).toEqual([])
  })

  it('says of a space what effect that is, and of a part what of a person it plays', async () => {
    const room = await say(host, { of, reject: ['echo', 'kick'], said: 'no' })
    expect(room.split('\n').slice(0, 2)).toEqual([
      `"echo" is delay as it comes there, and that is not offered again ("no"). delay is still offered with its presets: "whole":"instrument" rejects those too.`,
      `"kick" plays ${KICK} "Kick 1" there, and that is not offered again ("no").`,
    ])
    // What is kept so is what a piece is told of that has it again.
    const [echo] = await keptIn(host)
    expect(echo).not.toHaveProperty('preset')
  })

  it('takes along what "whole" says, and says what the part plays all the same', async () => {
    const all = await say(host, { of, reject: ['wide'], whole: 'instrument', said: 'no dusk' })
    expect(all).toMatch(
      /^"wide" plays dusk with the preset "Wide pulse" there\. dusk is not offered again, nor any of its 16 presets, nor the \d+ sounds that play it \("no dusk"\)\.$/,
    )
    const folder = await say(host, { of, reject: ['kick'], whole: 'folder', said: 'all of them' })
    expect(folder).toBe(
      `"kick" plays ${KICK} "Kick 1" there. Nothing in the folder "${SAMPLES}/Kicks" is offered again ("all of them"). That leaves out 2 sounds now, and what comes into it later too.`,
    )
    expect(await out()).toEqual([
      ['Kicks', PIECE],
      ['dusk', PIECE],
    ])
  })

  it('takes each preset that it plays of an instrument', async () => {
    of = await made(
      'Night walk',
      pieceOf({
        high: { sound: 'dusk', preset: 'Wide pulse' },
        low: { sound: 'dusk', preset: 'Sub floor' },
        again: { sound: 'dusk', preset: 'Wide pulse' },
      }),
    )
    const said = await say(host, { of, reject: ['dusk'], said: 'too dark' })
    expect(said.split('\n').slice(0, 2)).toEqual([
      `dusk with the preset "Wide pulse" is not offered again ("too dark"). ${OTHERS('dusk')}`,
      `dusk with the preset "Sub floor" is not offered again ("too dark"). ${OTHERS('dusk')}`,
    ])
    expect(await out()).toEqual([
      ['dusk: Sub floor', 'night-walk@2'],
      ['dusk: Wide pulse', 'night-walk@2'],
    ])
    await say(host, { of, allow: ['dusk'] })
    expect(await out()).toEqual([])
  })

  it('takes none of two that are not of one instrument, and says how each goes', async () => {
    of = await made('Night walk', pieceOf({ a: { sound: KICK }, b: { sound: TICK } }))
    expect(await wrongIn(host, { of, reject: ['Kick 1'], said: 'no' })).toEqual([
      `"Kick 1" is the name of 2 sounds in night-walk@2. Send the one that is meant: "${KICK}" or "${TICK}".`,
    ])
    expect(await keptIn(host)).toEqual([])
  })

  it('means the sound of a part before an effect that is called so', async () => {
    of = await made(
      'Night walk',
      pieceOf({ tape: { sound: KICK }, b: { sound: 'dusk', effects: ['tape'] } }),
    )
    await say(host, { of, reject: ['tape'], said: 'no' })
    expect(await out()).toEqual([[KICK, 'night-walk@2']])
    // What takes back a rejection of the effect is that of the part here.
    await say(host, { reject: ['tape'], said: 'no' })
    await say(host, { of, allow: ['tape'] })
    expect(await out()).toEqual([['tape', undefined]])
  })

  it('means a sound that plays there before what that goes through', async () => {
    const effects = [{ device: 'hall-reverb', preset: 'Hall' }]
    const keys = { sound: 'felt-piano', preset: 'Hall', effects }
    of = await made('Night walk', pieceOf({ keys }))
    await say(host, { of, reject: ['Hall'], said: 'no' })
    expect(await out()).toEqual([['felt-piano: Hall', 'night-walk@2']])
  })

  it('means the preset that it comes with, of an instrument that it plays as it comes', async () => {
    await say(host, { of, reject: ['fm-glass'], said: 'no glass' })
    expect(await out()).toEqual([['fm-glass: Glass bell', PIECE]])
  })

  it('gives back all of the instrument where that was rejected by the same id', async () => {
    await say(host, { of, reject: ['dusk'], whole: 'instrument', said: 'no' })
    expect(await say(host, { of, allow: ['dusk'] })).toBe('dusk is offered again.')
    expect(await out()).toEqual([])
    // By the part alone that comes back, with what is said of the rest.
    await say(host, { of, reject: ['wide'], whole: 'instrument', said: 'no' })
    const said = await say(host, { of, allow: ['wide'] })
    expect(said).toContain('dusk with the preset "Wide pulse" is offered again. The rest of dusk')
    expect(await out()).toEqual([['dusk', PIECE]])
  })

  it('says that what is called so there was not rejected', async () => {
    await say(host, { reject: ['horns: Trombone'], said: 'no' })
    expect(await say(host, { of, allow: ['brass'] })).toBe(
      'horns with the preset "Open fifths pad" is not rejected, so nothing was changed.',
    )
  })

  it('leaves a path, an id and a name with its version what they are', async () => {
    of = await made('Night walk', pieceOf({ Kicks: { sound: STEP }, b: { sound: 'slow-drip@1' } }))
    await say(host, { of, reject: ['Samples/Kicks', 'slow-drip@2', TICK], said: 'no' })
    expect(await out()).toEqual([
      ['Kicks', undefined],
      [TICK, undefined],
      ['slow-drip@2', undefined],
    ])
  })

  it('means what is called so there also where the name is read like one with a version', async () => {
    for (const number of [32, 31]) {
      of = await made('Night walk', pieceOf({ hum: { sound: madeId(number) } }))
      await say(host, { of, reject: ['Drift @90'], said: 'no' })
      expect(await out()).toEqual([[madeId(number), of.name]])
      await say(host, { of, allow: ['Drift @90'] })
      expect(await out()).toEqual([])
    }
    // A sign tells what was made here from a recording.
    await host.works.keep(workOf('Kick', 1, 'sound'), [soundOf(1)])
    of = await made('Night walk', NIGHT)
    await say(host, { of, reject: ['kick@1'], said: 'no' })
    expect(await out()).toEqual([['kick@1', undefined]])
  })
})

// --- What is not in there ---------------------------------------------------------------------------

describe('a sound that is not in what they heard', () => {
  const NOT = 'It is not in night-walk@1.'
  let of: KeptWork
  beforeEach(async () => {
    const plays = { layers: { hit: { kind: 'recorded', sound: STEP } } }
    const takes = [1, 2, 3].map((number) => soundOf(number))
    await host.works.keep({ ...workOf('Slow drip', 1, 'sound'), document: plays }, takes)
    const keys = await instrumentIn(library, 'Piano')
    of = await made('Night walk', {
      ...NIGHT,
      parts: {
        ...{ ...(NIGHT.parts as JsonObject), keys, up: { sound: 'level-up' } },
        both: { sound: 'mirror-on-d-harp-and-piano' },
      },
    })
  })

  it.each([
    ['dusk: Slow bloom', 'dusk: Slow bloom'],
    ['drum-kit', 'drum-kit'],
    ['stereo-widener: Wide', 'stereo-widener: Wide'],
    [CRASH, CRASH],
    ['Kick 2', madeId(2)],
  ])('is rejected, and is not kept as heard there: %s', async (asked, meant) => {
    const text = await say(host, { of, reject: [asked], said: 'never again' })
    expect(await out()).toEqual([[meant, undefined]])
    expect(text.split('\n')[0]).toMatch(/It is not in night-walk@1\.$/)
    expect(await answerOf(keepVerdict, {}, host)).not.toContain('heard in')
  })

  it('is told of a folder too', async () => {
    const [folder] = (
      await say(host, { of, reject: [`${SAMPLES}/Loose`, `${SAMPLES}/Kicks`], said: 'no' })
    ).split('\n')
    expect(folder).toMatch(/and what comes into it later too\. Nothing of it is in night-walk@1\.$/)
    expect(await out()).toEqual([
      ['Kicks', 'night-walk@1'],
      ['Loose', undefined],
    ])
  })

  it.each([
    ['as a part plays it', 'dusk with the preset "Wide pulse"'],
    ['by its own id', 'club-soft-touch'],
    ['a recording of an instrument', madeId(100)],
    ['in a sound that was made here', STEP],
    ['one variation of a sound', 'slow-drip@1-2'],
    ['in a sound effect of the package', 'fm-glass: Chime bars'],
    ['beside the instrument that a preset is of', 'felt-piano: Felt'],
  ])('is not said of what is in there: %s', async (_, asked) => {
    const text = await say(host, { of, reject: [asked], said: 'never again' })
    expect(text).not.toContain(NOT)
    expect(await out()).toEqual([[expect.any(String), 'night-walk@1']])
  })

  it('is not said where nobody knows any more what they heard', async () => {
    const reel: ReelDocument = { title: 'Reel of gone', of: 'gone@1', places: [] }
    of = await made('Reel of gone', asDocument(reel), 'reel')
    const text = await say(host, { of, reject: ['dusk: Slow bloom'], said: 'never again' })
    expect(text).not.toContain('It is not in')
    expect(await out()).toEqual([['dusk: Slow bloom', of.name]])
  })
})

// --- A reel, a sound effect and a game ------------------------------------------------------------------

describe('a name beside what is no piece', () => {
  /** What is kept of `wide`, which is the name of an effect where nothing in there is called so. */
  const wideOf = async (of: KeptWork) => {
    await say(host, { of, reject: ['wide'], said: 'no' })
    return out()
  }

  it('means what it means in the piece that a reel was cut from', async () => {
    const piece = await made('Night walk', NIGHT)
    const reelOf = (its: Partial<ReelDocument>) =>
      made(
        'Reel of night walk',
        asDocument({ title: 'Reel', of: piece.name, places: [], ...its }),
        'reel',
      )
    const digest = digestOfDocument(piece.document)
    expect(await wideOf(await reelOf({ cutFrom: { kind: 'piece', digest } }))).toEqual([
      ['dusk: Wide pulse', 'reel-of-night-walk@1'],
    ])
  })

  it.each<readonly [what: string, its: Partial<ReelDocument>]>([
    ['another one has the name of that by now', { cutFrom: { kind: 'piece', digest: 'other' } }],
    ['that is not here any more', { of: 'gone@1' }],
    ['that was a file', { of: '/home/me/night-walk@1.wav', cutFrom: { kind: 'file' } }],
  ])('means what it means anywhere where %s', async (_, its) => {
    const piece = await made('Night walk', NIGHT)
    const document = { title: 'Reel', of: piece.name, places: [], ...its }
    const of = await made('Reel of night walk', asDocument(document), 'reel')
    expect(await wideOf(of)).toEqual([['stereo-widener: Wide', 'reel-of-night-walk@1']])
  })

  const DOOR = {
    layers: {
      wide: { kind: 'recorded', sound: KICK },
      ring: { kind: 'played', sound: 'fm-glass', preset: 'Chime bars', notes: 'C4:1' },
      // It has a name for what it makes, and that is nobody's sound.
      hiss: { kind: 'noise', level: -20 },
    },
    effects: [{ device: 'tape', preset: 'Hot glue' }],
  }

  it('means what a layer of a sound effect plays, and first of all the sound itself', async () => {
    const of = await made('Barn door', DOOR, 'sound')
    expect(await wideOf(of)).toEqual([[KICK, 'barn-door@1']])
    await say(host, { of, reject: ['ring', 'tape', 'Kick 1'], said: 'no' })
    expect(await out()).toEqual([
      ['fm-glass: Chime bars', 'barn-door@1'],
      [KICK, 'barn-door@1'],
      ['tape: Hot glue', 'barn-door@1'],
    ])
    const named = await made('Wide', DOOR, 'sound')
    await made('Wide', DOOR, 'sound')
    await say(host, { of: named, reject: ['wide'], said: 'no' })
    expect((await out()).at(-1)).toEqual(['wide@1', 'wide@1'])
  })

  it('means what a place of a game plays, and what is in one that is written out there', async () => {
    await made('Barn door', DOOR, 'sound')
    const bank = {
      title: 'Farm',
      sounds: { gate: { sound: 'barn-door@1' }, bell: { sound: DOOR } },
      music: { calm: { piece: { ...NIGHT, parts: { hum: { sound: 'dusk' } } } } },
    }
    const of = await made('Farm', { title: 'Farm', bank, script: [] }, 'rehearsal')
    await say(host, { of, reject: ['gate', 'ring', 'hum'], said: 'no' })
    expect(await out()).toEqual([
      ['barn-door@1', 'farm@1'],
      ['dusk: Soft strings', 'farm@1'],
      ['fm-glass: Chime bars', 'farm@1'],
    ])
  })
})

// --- One drum of a kit ------------------------------------------------------------------------------------

describe('one drum of a kit beside what they heard', () => {
  const said = 'never that one again'
  const NONE =
    '"crash" is one drum of a kit, and a kit is rejected whole. Keep their words with what they heard, in "wrong", and leave "crash" out of "steps".'
  const pieceWith = (parts: JsonObject): Promise<KeptWork> => made('Night walk', pieceOf(parts))

  it('is told with the kit that is in there', async () => {
    const of = await pieceWith({ kit: { sound: 'club-soft-touch' }, other: { sound: 'dusk' } })
    for (const reject of [['crash'], ['the crash'], ['club-kit: crash']]) {
      const [wrong] = await wrongIn(host, { of, reject, said })
      expect(wrong).toContain('Or reject the kit. In night-walk@1 that is "club-soft-touch".')
    }
    expect(await keptIn(host)).toEqual([])
    const trial = trialOf([
      ['drum-kit', 'Drum Kit: Felt kit', 'Felt kit'],
      ['club-kit', 'Club Kit: Late night', 'Late night'],
      ['club-soft-touch', 'Soft touch club kit'],
    ])
    expect(await wrongIn(host, { of: trial, reject: ['ride'], said })).toEqual([
      '"ride" is one drum of a kit, and a kit is rejected whole. Keep their words with what they heard, in "wrong", and leave "ride" out of "steps". Or reject the kit. In trial-of-keys@1 that is "club-kit: Late night" or "club-soft-touch".',
    ])
  })

  it('is told with the kit that is written before it, where two in there have one', async () => {
    const of = await pieceWith({
      kit: { sound: 'club-soft-touch' },
      felt: { sound: 'drum-kit', preset: 'Felt kit' },
    })
    const kitOfIt = async (asked: string): Promise<string | undefined> => {
      const [wrong = ''] = await wrongIn(host, { of, reject: [asked], said })
      return / In night-walk@1 that is (.*)\.$/.exec(wrong)?.[1]
    }
    expect(await kitOfIt('snare')).toBe('"club-soft-touch" or "drum-kit: Felt kit"')
    expect(await kitOfIt('felt: snare')).toBe('"drum-kit: Felt kit"')
    expect(await kitOfIt('club-kit: snare')).toBe('"club-soft-touch"')
  })

  it('is not meant by "Kick #", which is what a series is called', async () => {
    const of = await pieceWith({ kit: { sound: 'club-soft-touch' } })
    expect(await wrongIn(host, { of, reject: ['Kick #'], said })).toEqual([
      '"Kick #" is the name of no sound, and that of a series: "whole":"series" rejects all of it.',
    ])
  })

  it('is meant before a sound that is called so and that they did not hear', async () => {
    const of = await pieceWith({ kit: { sound: 'club-soft-touch' } })
    expect(await wrongIn(host, { of, reject: ['crash'], said })).toEqual([
      `${NONE} Or reject the kit. In night-walk@1 that is "club-soft-touch". What is called so goes by its id: ${CRASH} "Crash".`,
    ])
    await say(host, { of, reject: [CRASH], said })
    expect(await out()).toEqual([[CRASH, undefined]])
  })

  it('is that sound where they heard it, or where no kit in there has such a drum', async () => {
    const both = await pieceWith({ kit: { sound: 'club-soft-touch' }, hit: { sound: CRASH } })
    await say(host, { of: both, reject: ['crash'], said })
    expect(await out()).toEqual([[CRASH, both.name]])
    await say(host, { allow: [CRASH] })
    const felt = await pieceWith({ kit: { sound: 'drum-kit', preset: 'Felt kit' } })
    await say(host, { of: felt, reject: ['crash'], said })
    expect(await out()).toEqual([[CRASH, undefined]])
  })

  it('has an example of the package where none in there has it', async () => {
    const of = await pieceWith({ kit: { sound: 'drum-kit', preset: 'Felt kit' } })
    const [wrong] = await wrongIn(host, { of, reject: ['ride'], said })
    expect(wrong).toMatch(
      /Or reject the kit with the preset that they heard, such as "club-kit: Four on the floor"\.$/,
    )
    // One that is written with its preset is that, whatever else is in there.
    const [felt] = await wrongIn(host, { of, reject: ['club-kit: Late night: ride'], said })
    expect(felt).toMatch(/Or reject the kit with its preset, "club-kit: Late night"\.$/)
  })

  it('is the recording that a kit of their own has for it', async () => {
    const own = await instrumentIn(library, 'Found Kit')
    const of = await pieceWith({ kit: { sound: own }, other: { sound: 'dusk' } })
    for (const asked of ['crash', 'the crash', 'kit: crash', 'Found Kit: crash']) {
      expect(await say(host, { of, reject: [asked], said })).toBe(
        `${DARK} "Crash Dark" is not offered again (${JSON.stringify(said)}).`,
      )
      expect(await out()).toEqual([[DARK, of.name]])
      await say(host, { of, allow: [asked] })
      expect(await out()).toEqual([])
    }
    // The kit itself goes by the name of its part.
    await say(host, { of, reject: ['kit'], said })
    expect(await out()).toEqual([[own, of.name]])
  })
})

// --- As the tool is called ----------------------------------------------------------------------------------

describe('keep_verdict', () => {
  it('keeps the words with the piece, and rejects what the part plays', async () => {
    await made('Night walk', NIGHT)
    const text = await answerOf(
      keepVerdict,
      { of: 'night-walk@1', said: 'never that one again', reject: ['wide'] },
      host,
    )
    expect(text).toContain('Kept for night-walk@1')
    expect(text).toContain(
      '"wide" plays dusk with the preset "Wide pulse" there, and that is not offered again',
    )
    const { text: found } = await searched(host, { text: 'dusk wide pulse pad' })
    await say(host, liftIn(found))
    expect(await keptIn(host)).toEqual([])
  })
})
