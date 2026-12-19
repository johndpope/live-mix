// What a name means that is said of something they heard: the sound that is
// called so in there, before all others that are called so as well. A trial has
// its sounds, a piece what its parts play and what that goes through, a sound
// effect its layers, a game its places, and a reel what it was cut from. What is
// not in there is rejected all the same, and is not kept as heard there.

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { madeId } from '../../library/__tests__/made-sounds'
import { asDocument, type ReelDocument } from '../listening/kept'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { type ToolLibrary } from '../tools/library'
import { digestOfDocument } from '../tools/records'
import { callTool } from '../tools/tool'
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
    // As a person speaks of it.
    ['the horns', 'horns: Open fifths pad'],
    ['The wide pulse', 'dusk: Wide pulse'],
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

  it('tells a sound from the preset that it is made of, where both have one title', async () => {
    of = trialOf([['crystal-pad-drift', 'Crystal pad']])
    const asked = 'fm-glass: Crystal pad'
    // The answer hands out what turns the other down too, and that is sent as it stands.
    expect(await say(host, { of, reject: ['1'], said: 'no' })).toContain(
      `still offered: "reject":["${asked}"] turns it down too.`,
    )
    await say(host, { of, reject: [asked], said: 'nor that' })
    expect((await out()).map(([its]) => its)).toEqual([asked, 'fm-glass: crystal-pad-drift'])
    await say(host, { of, allow: [asked] })
    expect(await out()).toEqual([['fm-glass: crystal-pad-drift', TRIAL]])
  })

  it('is told with what they heard that has all of its words, before what they did not', async () => {
    const saidOf = async (asked: string): Promise<string> =>
      (await wrongIn(host, { of, reject: [asked], said: 'no' })).join('\n')
    const near = (asked: string, its: string): string =>
      `"${asked}" is the name of nothing in trial-of-keys@1. Nearest: ${its}.`
    // Three other instruments have a preset of just this name.
    expect(await saidOf('open fifths')).toBe(near('open fifths', 'horns: Open fifths pad'))
    expect(await saidOf('the pianos')).toBe(
      near('the pianos', `${STEP} ("Piano F4"), felt-piano: Felt`),
    )
    expect(await saidOf('dripping')).toBe(near('dripping', 'slow-drip@1'))
    // One that has only some of them says nothing, and a number of the trial goes by itself.
    expect(await saidOf('open brass')).not.toContain('trial-of-keys@1')
    expect(await saidOf('4 and')).toContain('Each number of the trial goes by itself')
    // The letters and numbers of an id are nobody's words for a sound.
    const asked = STEP.replace('lib:', '')
    expect(await saidOf(asked)).not.toContain('trial-of-keys@1')
    of = await made('Night walk', pieceOf({ keys: { sound: STEP } }))
    expect(await saidOf(asked)).not.toContain('night-walk@1')
    expect(await keptIn(host)).toEqual([])
  })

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

  it('was heard there too where it only played along, or stood in for one that did', async () => {
    /** Those of them that are told not to be in the trial. */
    const notIn = async (names: readonly string[]): Promise<string[]> => {
      const told = await Promise.all(names.map((name) => say(host, { of, reject: [name] })))
      return names.filter((_, n) => told[n].endsWith('It is not in trial-of-keys@1.'))
    }
    const ALONG = ['string-bass', 'drum-kit: Brushed', 'fm-bass', 'club-kit: Warm and soft']
    // Nobody plays an organ under chords.
    expect(await notIn([...ALONG, 'organ'])).toEqual([...ALONG.slice(2), 'organ'])
    expect(await out()).toContainEqual(['string-bass', TRIAL])
    const heard = of.document
    of = { ...of, document: { ...heard, instead: { bass: 'fm-bass', drums: null } } }
    expect(await notIn(ALONG)).toEqual(ALONG.filter((name) => name !== 'fm-bass'))
    // A later version of this package can have more to hear a sound as.
    of = { ...of, document: { ...heard, as: 'humming' } }
    expect(await notIn(ALONG)).toEqual(ALONG)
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

  it.each(['Pad', 'Wide one'])(
    'is none of what they like where it is that of several: %s',
    async (name) => {
      of = trialOf([
        ['dusk', name, 'Wide pulse'],
        ['horns', name, 'Open fifths pad'],
      ])
      await say(host, { of, liked: [name], reject: ['1'], whole: 'instrument', said: 'no' })
      expect(await out()).toEqual([['dusk', TRIAL]])
    },
  )

  it('keeps what they heard of it where the same call rejects all that has the name', async () => {
    const said = { of, liked: ['dusk'], reject: ['dusk'], whole: 'instrument' as const }
    // Said once more it is out already, and what they heard of it is meant all the same.
    for (const again of [false, true]) {
      expect(await wrongIn(host, said)).toEqual([
        '"dusk" is in "liked", and it goes with dusk, which would be rejected. "allow":["dusk"] in the same call keeps it.',
      ])
      const text = await say(host, { ...said, said: 'only that one', allow: ['dusk'] })
      expect(text.includes('That was said already')).toBe(again)
      expect(await keptIn(host)).toMatchObject([
        { what: 'instrument', id: 'dusk', except: [{ what: 'preset', preset: 'Wide pulse' }] },
      ])
    }
    // By itself the name brings back all of it, as it was taken away.
    await say(host, { of, allow: ['dusk'] })
    expect(await out()).toEqual([])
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
    ['the kit', 'club-kit: club-soft-touch'],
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

  it('means the folder that is called so where they say that, before what a part plays', async () => {
    of = await made('Night walk', pieceOf({ kicks: { sound: CRASH }, b: { sound: madeId(1) } }))
    for (const [asked, folder] of [
      ['Kicks', 'Kicks'],
      // The folder that a sound lies in, where that is called so itself, and where none is.
      ['Kick 1', 'Kicks'],
      ['b', 'Kicks'],
    ]) {
      await say(host, { of, reject: [asked], whole: 'folder', said: 'nothing out of it' })
      expect((await out()).map(([its]) => its)).toEqual([folder])
      await say(host, { of, allow: [asked === 'Kicks' ? 'Kicks' : `${SAMPLES}/Kicks`] })
      expect(await out()).toEqual([])
    }
    // With nothing said of a folder it is the part.
    await say(host, { of, reject: ['Kicks'], said: 'no' })
    expect(await out()).toEqual([[CRASH, of.name]])
  })

  it.each([
    ['Kicks', 'folder', 'all that lies in it'],
    ['Kick #', 'series', 'all of it'],
  ])('is told to be that of more, whatever in there is like it: %s', async (asked, whole, all) => {
    expect(await wrongIn(host, { of, reject: [asked], said: 'no' })).toEqual([
      `"${asked}" is the name of no sound, and that of a ${whole}: "whole":"${whole}" rejects ${all}.`,
    ])
  })

  it.each<readonly [liked: string, reject: string, whole: 'folder' | 'instrument', left: object]>([
    // Each of these is the word for a kind of sound as well.
    ['kick', 'Kicks', 'folder', { what: 'sound', id: KICK }],
    ['pad', 'dusk', 'instrument', { what: 'preset', id: 'dusk', preset: 'Wide pulse' }],
    ['horns', 'horns', 'instrument', { what: 'preset', id: 'horns', preset: 'Open fifths pad' }],
    // This one comes with settings that are none of its presets.
    ['club-kit', 'club-kit', 'instrument', { what: 'preset', id: 'club-kit' }],
  ])(
    'is told of where they like it and it would go with more: %s',
    async (liked, name, whole, left) => {
      of = await made(
        'Night walk',
        pieceOf({
          kick: { sound: KICK },
          pad: { sound: 'dusk', preset: 'Wide pulse' },
          brass: { sound: 'horns', preset: 'Open fifths pad' },
          beat: { sound: 'club-kit' },
        }),
      )
      const said = { of, liked: [liked], reject: [name], whole, said: 'nothing else of that' }
      const [wrong, ...others] = await wrongIn(host, said)
      expect(others).toEqual([])
      expect(wrong).toContain(`"${liked}" is in "liked", and it goes with `)
      // What it says to send is taken as it stands.
      const [, allow] = /("allow":\[.*?\]) in the same call keeps it\.$/.exec(wrong) ?? []
      await say(host, { ...said, ...(JSON.parse(`{${allow}}`) as JsonObject) })
      expect(await keptIn(host)).toMatchObject([{ what: whole, except: [left] }])
    },
  )

  it('is none of what they like where that is the word for a kind, and nothing there has it', async () => {
    const said = { of, liked: ['piano', 'bells'], reject: ['Old Piano', 'modal-bells'] }
    await say(host, { ...said, reject: ['Old Piano'], whole: 'folder' })
    await say(host, { ...said, reject: ['modal-bells'], whole: 'instrument' })
    expect((await out()).map(([its]) => its)).toEqual(['Old Piano', 'modal-bells'])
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

  it('means what it plays by all of its names, also where an effect has the same id', async () => {
    of = await made('Night walk', pieceOf({ air: 'grain-cloud' }))
    await say(host, { of, reject: ['Grain: Cloud'], said: 'no' })
    expect(await out()).toEqual([['grain-synth: Cloud', 'night-walk@2']])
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

  it.each([
    ['horns', 'horns', 'Trombone'],
    // An id and a name are both what it is called.
    ['Fm glass', 'fm-glass', 'Glass bell'],
    ['glass', 'fm-glass', 'Glass bell'],
  ])(
    'gives it back also where the part that plays it is called so: %s',
    async (part, id, preset) => {
      of = await made('Night walk', pieceOf({ [part]: { sound: id, preset } }))
      await say(host, { of, reject: [part], whole: 'instrument', said: 'no' })
      expect(await out()).toEqual([[id, of.name]])
      expect(await say(host, { of, allow: [part] })).toMatch(/ is offered again\.$/)
      expect(await out()).toEqual([])
      // What they heard stays in where the same call rejects the rest of it.
      const sent = { of, reject: [part], whole: 'instrument', allow: [part], said: 'no' } as const
      expect(await say(host, sent)).toContain(`${id} with the preset "${preset}" is still offered.`)
      expect(await keptIn(host)).toMatchObject([{ id, except: [{ id, preset }] }])
    },
  )

  it('gives back that alone where an instrument of their own is only like the name of the part', async () => {
    const drums = ['Kick', 'Crash'].map((name, index) =>
      listed(`Drums/${name} Dark.wav`, { number: 40 + index, seconds: 0.3 }),
    )
    const kit = kitOf('Drums/Kit C#.sfz', [
      [36, 40],
      [49, 41],
    ])
    host = hostOf({ library: libraryOf({ [SAMPLES]: [...drums, kit] }) })
    of = await made('Night walk', pieceOf({ 'kit-c': { sound: madeId(40) } }))
    await say(host, { reject: [kit.instrument.id], said: 'no' })
    expect(await say(host, { of, allow: ['kit c'] })).toBe(
      `${madeId(40)} "Kick Dark" is offered again. The rest of ${kit.instrument.id} "Kit C#" stays out (1 sound).`,
    )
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

  it('means the version that it plays by its name without that, whatever the title is', async () => {
    for (const seed of [1, 2]) {
      await host.works.keep(workOf('Bell C#', seed, 'sound'), [soundOf(seed)])
    }
    of = await made('Night walk', pieceOf({ ding: { sound: 'bell-c@1' } }))
    await say(host, { of, reject: ['bell-c'], said: 'shrill' })
    expect(await out()).toEqual([['bell-c@1', of.name]])
  })
})

// --- Other signs than it has there -------------------------------------------------------------------

describe('a name that has other signs than what is called so in what they heard', () => {
  const TAKEN = '/home/me/Takes/door 2.wav'
  let piece: KeptWork
  let game: KeptWork
  beforeEach(async () => {
    for (const seed of [1, 2]) {
      await host.works.keep(workOf('Slow drip', seed, 'sound'), [soundOf(seed)])
    }
    const effects = [{ device: 'tape', preset: 'Mastering deck' }]
    piece = await made(
      'Night walk',
      pieceOf({
        keys: { sound: 'felt-piano', preset: 'Bare', effects },
        drip: 'slow-drip@1',
        thud: { sound: TICK },
        door: { sound: TAKEN },
        'steps.wav': { sound: STEP },
      }),
    )
    game = await made('Farm', { bank: { music: { walk: { piece: piece.name } } } }, 'rehearsal')
  })

  it.each([
    // What comes with the package is known by the letters and digits of its name.
    ['Felt Piano!', 'felt-piano: Bare'],
    ['felt piano.', 'felt-piano: Bare'],
    ['the felt piano?', 'felt-piano: Bare'],
    ['Bare!', 'felt-piano: Bare'],
    ['Tape!', 'tape: Mastering deck'],
    // What was made here is, by the words of its title. The later one of it they did not hear.
    ['Slow drip!', 'slow-drip@1'],
    ['Slow, drip', 'slow-drip@1'],
    // A recording is, by the name of its file. Another folder has a file of that name.
    ['Kick 1.wav', TICK],
    ['kick 1.WAV', TICK],
    ['Kick 1.aif', TICK],
    ['door 2.wav', TAKEN],
  ])('means that, also where it only plays inside of something: %s', async (asked, meant) => {
    for (const of of [piece, game]) {
      // The part that plays it was not named, and is not told.
      expect(await say(host, { of, reject: [asked], said: 'no' })).not.toMatch(/^"/)
      expect(await out()).toEqual([[meant, of.name]])
      await say(host, { of, allow: [asked] })
      expect(await out()).toEqual([])
    }
  })

  it('means a part first, also where that is called like a file', async () => {
    await say(host, { of: piece, reject: ['steps.wav'], said: 'no' })
    expect(await out()).toEqual([[STEP, piece.name]])
  })

  it('means the one of two that has that file, where the other is of another kind', async () => {
    const files = ['wav', 'aif'].map((kind, at) => listed(`Hits/Thud.${kind}`, { number: at + 1 }))
    host = hostOf({ library: libraryOf({ [SAMPLES]: files }) })
    const [first, second] = [1, 2].map(madeId)
    const of = await made('Night walk', pieceOf({ a: { sound: first }, b: { sound: second } }))
    for (const [asked, its] of [
      ['Thud.wav', first],
      ['Thud.aif', second],
    ]) {
      await say(host, { of, reject: [asked], said: 'no' })
      expect(await out()).toEqual([[its, of.name]])
      await say(host, { of, allow: [asked] })
    }
  })

  it('means what has a place there before what only plays inside of that', async () => {
    const ring = { kind: 'played', sound: 'felt-piano', preset: 'Hall', notes: 'C4:1' }
    await made('Bell', { layers: { ring } }, 'sound')
    const keys = { sound: 'felt-piano', preset: 'Bare' }
    const of = await made('Night walk', pieceOf({ keys, ding: 'bell@1' }))
    await say(host, { of, reject: ['Felt Piano!'], said: 'no' })
    expect(await out()).toEqual([['felt-piano: Bare', of.name]])
  })

  it('means a file that no library has by its place, once what is in it was heard', async () => {
    const { found } = listed('Takes/door 2.wav', { number: 77 })
    host = { ...host, hearFile: () => Promise.resolve(found) }
    // A trial has a name for it, which says nothing of the kind of file.
    for (const of of [piece, trialOf([[TAKEN, 'door 2']])]) {
      await say(host, { of, reject: ['door 2.wav'], said: 'no' })
      expect(await out()).toEqual([[madeId(77), of.name]])
      await say(host, { of, allow: ['door 2.wav'] })
    }
  })

  it('means a title before the name that another one has here', async () => {
    // The piece has the name first, and the sound of that title is the second one that has it.
    const layers = { hit: { kind: 'burst', seconds: 0.1 } }
    await made('Gate', pieceOf({ keys: 'felt-piano' }))
    const gate = await made('Gate', { layers }, 'sound')
    const second = await made('Gate 2', { layers }, 'sound')
    expect([gate.name, second.name]).toEqual(['gate-2@1', 'gate-2-2@1'])
    const of = await made('Night walk', pieceOf({ a: gate.name, b: second.name }))
    await say(host, { of, reject: ['Gate 2!'], said: 'no' })
    expect(await out()).toEqual([[second.name, of.name]])
  })

  it('is not meant by the name of a longer file that it is a stretch of', async () => {
    const takes = [1, 2].map((number) => {
      const { found } = listed('Takes/Long.wav', { number })
      const stretch = { from: 100 * number, to: 100 * number + 100 }
      return { found: { ...found, name: `Word ${number}`, place: { ...found.place, stretch } } }
    })
    host = hostOf({ library: libraryOf({ [SAMPLES]: takes }) })
    const of = await made('Night walk', pieceOf({ word: { sound: madeId(1) } }))
    expect(await wrongIn(host, { of, reject: ['Long.wav'] })).toEqual([
      expect.stringMatching(/^The library has no sound "Long\.wav"\./),
    ])
  })

  it('means the folder that the file of that name lies in there', async () => {
    await say(host, { of: piece, reject: ['Kick 1.wav'], whole: 'folder', said: 'no' })
    expect(await out()).toEqual([['Others', piece.name]])
  })

  it('gives back all of an instrument that was turned down by it', async () => {
    await say(host, { of: piece, reject: ['Felt Piano!'], whole: 'instrument', said: 'no' })
    expect(await out()).toEqual([['felt-piano', piece.name]])
    expect(await say(host, { of: piece, allow: ['Felt Piano!'] })).toBe(
      'felt-piano is offered again.',
    )
  })

  it('means a sound of the library where that is called just so', async () => {
    const own = listed('Loose/Felt Piano!.wav', { number: 50, seconds: 2 })
    host = { ...host, library: libraryOf({ [SAMPLES]: [own] }) }
    const said = await say(host, { of: piece, reject: ['Felt Piano!'], said: 'no' })
    expect(await out()).toEqual([[madeId(50), undefined]])
    expect(said).toContain('It is not in night-walk@1.')
  })
})

// --- Words that are no name -------------------------------------------------------------------------

describe("words for something that they heard, which are nobody's name", () => {
  // Its name has no word for drums.
  const SHED = kitOf('Drums/Shed.sfz', [
    [36, 40],
    [49, 41],
  ])
  let of: readonly KeptWork[]
  /** Keeps a piece with this for its drums, and a game that has the piece. */
  const heardWith = async (beat: JsonValue): Promise<void> => {
    const drums = ['Kick', 'Crash'].map((name, index) =>
      listed(`Drums/${name} Dark.wav`, { number: 40 + index, seconds: 0.3 }),
    )
    // They have another kit, which they did not hear.
    const other = kitOf('Drums/Found Kit.sfz', [[36, 40]])
    host = hostOf({ library: libraryOf({ [SAMPLES]: [...drums, other, SHED] }) })
    const effects = [{ device: 'stereo-widener', preset: 'Normal' }]
    // "The stereo one" is not near to a part that is called so.
    const one = { sound: 'felt-piano', preset: 'Bare', effects }
    const piece = await made('Beat', pieceOf({ beat, one }))
    const music = { walk: { piece: piece.name } }
    of = [piece, await made('Farm', { bank: { music } }, 'rehearsal')]
  }
  const areNear = async (asked: string, its: string): Promise<void> => {
    for (const each of of) {
      expect(await wrongIn(host, { of: each, reject: [asked], said: 'no' })).toEqual([
        `"${asked}" is the name of nothing in ${each.name}. Nearest: ${its}.`,
      ])
    }
    expect(await keptIn(host)).toEqual([])
  }

  it.each<readonly [beat: JsonValue, its: string]>([
    ['club-kit', 'club-kit'],
    [{ sound: 'drum-kit', preset: 'Felt kit' }, 'drum-kit: Felt kit'],
    ['drum-felt-small-room', 'drum-felt-small-room'],
    [SHED.instrument.id, `${SHED.instrument.id} ("Shed")`],
  ])('are answered with the kit where they speak of drums: %j', async (beat, its) => {
    await heardWith(beat)
    for (const asked of ['the kit', 'that kit', 'the drums', 'the drum machine', 'the drum rack']) {
      await areNear(asked, its)
    }
  })

  it.each([
    ['the bare one', 'felt-piano: Bare'],
    // No word of it says anything of a sound by itself.
    ['the stereo one', 'stereo-widener: Normal'],
  ])('are answered with what has them, however deep that plays: %s', async (asked, its) => {
    await heardWith('club-kit')
    await areNear(asked, its)
  })

  it('are answered with what has a place there before what only plays inside of that', async () => {
    const hit = { kind: 'played', sound: 'drum-kit', preset: 'Felt kit', notes: 'C2:1' }
    await made('Boom', { layers: { hit } }, 'sound')
    of = [await made('Beat', pieceOf({ beat: 'club-kit', boom: 'boom@1' }))]
    await areNear('the kit', 'club-kit')
  })

  it.each([
    ['only some of what they say', 'the dusty piano'],
    // Every id of a library begins with it.
    ['them in its id', 'the lib one'],
  ])('are not answered with what has %s', async (_, asked) => {
    await heardWith({ sound: madeId(40) })
    for (const each of of) {
      const [wrong] = await wrongIn(host, { of: each, reject: [asked], said: 'no' })
      expect(wrong).toMatch(new RegExp(`^"${asked}" is the name of no sound\\.`))
    }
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

  it('is not said of all of it by its own name, nor of what a reel was cut from', async () => {
    const bank = { title: 'Farm', sounds: { gate: { sound: 'slow-drip@1' } } }
    const game = await made('Farm', { title: 'Farm', bank, script: [] }, 'rehearsal')
    const reel: ReelDocument = { title: 'Reel', of: of.name, places: [] }
    for (const heard of [of, game, await made('Reel of walk', asDocument(reel), 'reel')]) {
      const name = heard === game ? game.name : of.name
      const text = await say(host, { of: heard, reject: [name], said: 'never again' })
      expect(text).not.toContain('It is not in')
      expect(await out()).toEqual([[name, heard.name]])
      await say(host, { allow: [name] })
    }
  })

  it('is said of what a sound of a game only begins from', async () => {
    const chime = { from: 'ui-confirm', layers: { notes: { level: -12 } } }
    const bank = { title: 'Farm', sounds: { chime: { sound: chime } } }
    const game = await made('Farm', { title: 'Farm', bank, script: [] }, 'rehearsal')
    const text = await say(host, { of: game, reject: ['ui-confirm'], said: 'never again' })
    expect(text).toMatch(/It is not in farm@1\.$/)
    expect(await out()).toEqual([['ui-confirm', undefined]])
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
    // An older one does not say what that was made from.
    expect(await wideOf(await reelOf({}))).toEqual([['dusk: Wide pulse', 'reel-of-night-walk@2']])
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

// --- What is made in there --------------------------------------------------------------------------------

describe('a name that is that of no sound in what they heard', () => {
  const said = 'never that one again'
  const madeIn = (asked: string, of: string, or = ''): string =>
    `"${asked}" is made in ${of} itself, and no search offers it. Keep their words with what they heard, in "wrong"${or}.`
  /** What each of these comes to, all of which something of the package is called too. */
  async function saidOf(of: KeptWork, asked: string, whole?: 'folder' | 'instrument') {
    const wrong = await wrongIn(host, { of, reject: [asked], whole, said })
    expect(await keptIn(host)).toEqual([])
    return wrong.join('\n')
  }
  const TILL = {
    layers: {
      coin: { kind: 'struck' },
      choir: { kind: 'blown' },
      pad: { kind: 'played', sound: 'choir', preset: 'Humming', notes: 'C4:1' },
    },
  }

  it('is that of a layer which is made there, and not that of a sound beside it', async () => {
    const of = await made('Till', TILL, 'sound')
    const all = ', or reject all of it: "till@1"'
    expect(await saidOf(of, 'coin')).toBe(madeIn('coin', 'till@1', all))
    expect(await saidOf(of, 'the coin', 'folder')).toBe(madeIn('coin', 'till@1', all))
    expect(await saidOf(of, 'choir', 'instrument')).toBe(madeIn('choir', 'till@1', all))
    // Whatever folder is called much like it.
    const walk = await made('Walk', { layers: { step: { kind: 'struck' } } }, 'sound')
    expect(await saidOf(walk, 'step', 'folder')).toBe(
      madeIn('step', 'walk@1', ', or reject all of it: "walk@1"'),
    )
    await say(host, { of, reject: ['pad'], said })
    expect(await out()).toEqual([['choir: Humming', 'till@1']])
  })

  it('is that of a group, which is told with its parts, and of a section', async () => {
    const parts = { low: { sound: 'dusk', group: 'bells' }, high: { sound: KICK, group: 'bells' } }
    const chorus = { bars: 1, play: { low: 'C4:2 E4:2' } }
    const over = { groups: { bells: { level: -2 } }, sections: { chorus } }
    const of = await made('Night band', pieceOf(parts, over))
    expect(await saidOf(of, 'bells')).toBe(
      madeIn('bells', 'night-band@1', ', or reject what plays in it: "low" or "high"'),
    )
    expect(await saidOf(of, 'chorus')).toBe(madeIn('chorus', 'night-band@1'))
    // An effect that is called so is what they heard.
    const effects = ['chorus']
    const mixed = await made('Night band', pieceOf(parts, { ...over, mix: { effects } }))
    await say(host, { of: mixed, reject: ['chorus'], said })
    expect((await out()).map(([its]) => its)).toEqual([expect.stringMatching(/^chorus: /)])
  })

  it('is that of a place in a game, and of what is made in one', async () => {
    const sections = { chorus: { bars: 1, play: { hum: 'C4:2 E4:2' } } }
    const parts = { hum: { sound: 'dusk', group: 'bells' } }
    const calm = pieceOf(parts, { groups: { bells: {} }, sections })
    const bank = {
      title: 'Arcade',
      sounds: { coin: { sound: TILL }, sparkle: { sound: { from: 'coin', layers: {} } } },
      stings: { applause: { piece: calm }, rain: { sound: TILL } },
      music: { bells: { piece: calm } },
      ambience: { waves: { beds: { wind: { sound: 'birdsong' }, surf: { sound: TILL } } } },
      lines: { thunder: { file: 'thunder.wav' } },
    }
    const of = await made('Arcade', { title: 'Arcade', bank, script: [] }, 'rehearsal')
    for (const asked of ['coin', 'sparkle', 'rain', 'surf', 'choir', 'thunder', 'chorus']) {
      expect(await saidOf(of, asked)).toBe(madeIn(asked, 'arcade@1'))
    }
    const plays = (its: string): string => `, or reject what plays in it: ${its}`
    expect(await saidOf(of, 'bells')).toBe(madeIn('bells', 'arcade@1', plays('"hum"')))
    expect(await saidOf(of, 'applause')).toBe(madeIn('applause', 'arcade@1', plays('"hum"')))
    expect(await saidOf(of, 'waves')).toBe(madeIn('waves', 'arcade@1', plays('"wind" or "surf"')))
  })

  it('takes back what was rejected by that name where nobody said what they heard', async () => {
    const of = await made('Till', TILL, 'sound')
    await say(host, { reject: ['coin'], said })
    expect(await say(host, { of, allow: ['coin'] })).toBe('coin is offered again.')
    expect(await out()).toEqual([])
  })
})

// --- What plays inside of it -------------------------------------------------------------------------------

describe('a name of what plays inside of a sound that they heard', () => {
  const RING = { kind: 'played', sound: 'mallets', preset: 'Motor vibes', notes: 'C4:1' }
  const THUD = { kind: 'recorded', sound: TICK }

  it('means that as they heard it there, and not all that is called so', async () => {
    await made('Bell', { layers: { ring: RING, thud: THUD } }, 'sound')
    const piece = await made('Night walk', pieceOf({ ding: 'bell@1' }))
    const music = { calm: { piece: piece.name } }
    const bank = { title: 'Farm', sounds: { gate: { sound: 'bell@1' } }, music }
    const game = await made('Farm', { title: 'Farm', bank, script: [] }, 'rehearsal')
    for (const of of [piece, trialOf([['bell@1', 'Bell']]), game]) {
      for (const [asked, meant] of [
        ['mallets', 'mallets: Motor vibes'],
        ['the motor vibes', 'mallets: Motor vibes'],
        // There are two of that name, and the other one comes first in the library.
        ['Kick 1', TICK],
      ]) {
        const text = await say(host, { of, reject: [asked], said: 'shrill' })
        expect(text).not.toContain('It is not in')
        expect(await out()).toEqual([[meant, of.name]])
        await say(host, { of, allow: [asked] })
        expect(await out()).toEqual([])
      }
      await say(host, { of, reject: ['mallets'], whole: 'instrument', said: 'none of those' })
      expect(await out()).toEqual([['mallets', of.name]])
      await say(host, { of, allow: ['mallets'] })
      expect(await out()).toEqual([])
    }
  })

  it('means a sound that plays in there before what that goes through', async () => {
    const effects = [{ device: 'hall-reverb', preset: 'Hall' }]
    const layers = { ring: { ...RING, sound: 'felt-piano', preset: 'Hall' } }
    await made('Bell', { layers, effects }, 'sound')
    const of = await made('Night walk', pieceOf({ ding: 'bell@1' }))
    await say(host, { of, reject: ['Hall'], said: 'no' })
    expect(await out()).toEqual([['felt-piano: Hall', of.name]])
  })

  it('means an effect with settings of its own as the preset that it begins from', async () => {
    const effects = [{ device: 'stereo-widener', params: { width: 1.2 } }]
    await made('Bell', { layers: { ring: RING }, effects }, 'sound')
    const piece = await made('Night walk', pieceOf({ ding: 'bell@1' }))
    const mixed = await made('Night walk', pieceOf({ low: { sound: KICK } }, { mix: { effects } }))
    const bank = { title: 'Farm', music: { calm: { piece: mixed.name } } }
    const game = await made('Farm', { title: 'Farm', bank, script: [] }, 'rehearsal')
    const said = 'stereo-widener with the preset "Normal" is'
    for (const of of [piece, trialOf([['bell@1', 'Bell']]), game]) {
      expect(await say(host, { of, reject: ['stereo-widener'], said: 'too wide' })).toBe(
        `${said} not offered again ("too wide"). ${OTHERS('stereo-widener')}`,
      )
      expect(await out()).toEqual([['stereo-widener: Normal', of.name]])
      const { builtIn } = await searched(host, { text: 'stereo widener', kind: 'effect' })
      expect(builtIn).not.toContain('stereo-widener')
      expect(await say(host, { of, allow: ['stereo-widener'] })).toBe(`${said} offered again.`)
      expect(await out()).toEqual([])
    }
  })

  it('means what was made here by the very record that it has where it is a part itself', async () => {
    const bell = await made('Bell C#', { layers: { ring: RING } }, 'sound')
    const piece = await made('Night walk', pieceOf({ ding: bell.name }))
    const door = await made(
      'Door',
      { layers: { far: { kind: 'recorded', sound: 'bell-c@1' } } },
      'sound',
    )
    const deep = await made('Night walk', pieceOf({ ding: door.name }))
    const bank = { title: 'Farm', music: { calm: { piece: piece.name } } }
    const game = await made('Farm', { title: 'Farm', bank, script: [] }, 'rehearsal')
    // There is a later one of that title, which they did not hear.
    await made('Bell C#', { layers: { thud: THUD } }, 'sound')
    await say(host, { of: piece, reject: [bell.name], said: 'no' })
    const [its] = await keptIn(host)
    expect(its).toMatchObject({
      id: bell.name,
      name: 'Bell C#',
      digest: digestOfDocument(bell.document),
    })
    for (const of of [deep, trialOf([[door.name, 'Door']]), game]) {
      for (const asked of [bell.name, 'Bell C#', 'bell-c']) {
        await say(host, { of, reject: [asked], said: 'no' })
        expect(await keptIn(host)).toEqual([{ ...its, of: of.name }])
      }
    }
  })

  it('comes after all that has the name there, and is told where it is that of several', async () => {
    const low = { ...RING, preset: 'Soft marimba' }
    await made('Bell', { layers: { ring: RING, low } }, 'sound')
    const of = await made('Night walk', pieceOf({ ding: 'bell@1', mallets: { sound: KICK } }))
    await say(host, { of, reject: ['mallets'], said: 'no' })
    expect(await out()).toEqual([[KICK, of.name]])
    await say(host, { allow: [KICK] })
    const trial = trialOf([['bell@1', 'Bell']])
    expect(await wrongIn(host, { of: trial, reject: ['mallets'], said: 'no' })).toEqual([
      '"mallets" is the name of 2 sounds in trial-of-keys@1. Send the one that is meant: "mallets: Motor vibes" or "mallets: Soft marimba".',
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
    const own = await instrumentIn(library, 'Found Kit')
    for (const sound of ['club-soft-touch', own]) {
      const of = await pieceWith({ kit: { sound } })
      expect(await wrongIn(host, { of, reject: ['Kick #'], said })).toEqual([
        '"Kick #" is the name of no sound, and that of a series: "whole":"series" rejects all of it.',
      ])
    }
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

  it("is not said to be nobody's name in allow, where a sound is called so", async () => {
    const kit = await pieceWith({ kit: { sound: 'club-soft-touch' } })
    const layer = { kind: 'noise', seconds: 0.2 }
    const boom = await made('Boom', { layers: { crash: layer, 7: layer } }, 'sound')
    for (const of of [kit, boom]) {
      const allowed = (): Promise<string> => say(host, { of, allow: ['crash'] })
      expect(await allowed()).toBe(`${CRASH} "Crash" is not rejected, so nothing was changed.`)
      await say(host, { reject: [CRASH], said })
      expect(await allowed()).toBe(`${CRASH} "Crash" is offered again.`)
    }
    expect(await wrongIn(host, { of: kit, allow: ['snare'] })).toEqual(
      await wrongIn(host, { allow: ['snare'] }),
    )
    // Nobody is told that a number needs an "of" where there is one.
    expect(await wrongIn(host, { of: boom, allow: ['7'] })).toEqual([
      expect.stringMatching(/^"7" is made in boom@1 itself, /),
    ])
  })

  it('is told with both where a kit of the package and one of their own have it', async () => {
    const own = await instrumentIn(library, 'Found Kit')
    const of = await pieceWith({ kit: { sound: 'club-soft-touch' }, perc: { sound: own } })
    const both = `${NONE} Or reject the kit. In night-walk@1 that is "club-soft-touch". In a kit of their own it is a sound by itself: ${DARK} "Crash Dark".`
    for (const whole of [undefined, 'folder', 'instrument'] as const) {
      expect(await wrongIn(host, { of, reject: ['crash'], whole, said })).toEqual([both])
    }
    expect(await keptIn(host)).toEqual([])
    // With its kit before it each of the two is known.
    const [club] = await wrongIn(host, { of, reject: ['kit: crash'], said })
    expect(club).toMatch(/In night-walk@1 that is "club-soft-touch"\.$/)
    await say(host, { of, reject: ['Found Kit: crash'], said })
    expect(await out()).toEqual([[DARK, of.name]])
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
    for (const asked of ['crash', 'the crash', 'The crash', 'kit: crash', 'Found Kit: crash']) {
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

  it('is that recording also where the kit has it on a key for each hand', async () => {
    const { path, instrument } = kitOf('Drums/Two Hands.sfz', [
      [36, 40],
      [49, 41],
    ])
    const zones = instrument.zones.map((zone) => ({ ...zone, lowNote: zone.lowNote - 1 }))
    library = libraryOf({
      [SAMPLES]: [
        listed('Drums/Kick Dark.wav', { number: 40, seconds: 0.3 }),
        listed('Drums/Crash Dark.wav', { number: 41, seconds: 0.3 }),
        { path, instrument: { ...instrument, zones } },
      ],
    })
    host = hostOf({ library })
    const own = await instrumentIn(library, 'Two Hands')
    const of = await pieceWith({ kit: { sound: own } })
    await say(host, { of, reject: ['crash'], said })
    expect(await out()).toEqual([[DARK, of.name]])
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

  it('says of a name beside an "of" that leads nowhere what is wrong with that alone', async () => {
    await made('Night walk', NIGHT)
    await made('Night walk', { ...NIGHT, tempo: 250 })
    for (const of of ['night-walk', 'night-walk@3', 'the night walk']) {
      // It is the right name in both of them, and much like that of others they did not hear.
      for (const named of [{ reject: ['low end'], said: 'never again' }, { allow: ['low end'] }]) {
        const { text, failed } = await callTool(keepVerdict, { of, ...named }, host)
        expect(failed).toBe(true)
        expect(text).toMatch(/^Nothing was kept:\n- .*night.walk.*$/)
      }
    }
    expect(await keptIn(host)).toEqual([])
  })
})
