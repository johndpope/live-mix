// A sound that nobody rejected can have something in it that they did: one of
// several takes of what was made here, or a recording that their own kit plays.
// It is not left out of the turn. Whoever plays the whole is told of it, with
// what is left, and so is whoever asks for all that is known of the sound.

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { madeId } from '../../library/__tests__/made-sounds'
import { ownFile } from '../../library/instruments/own-file'
import { type SoundStretch } from '../../library/types'
import { bakeGameAudio } from '../tools/bake-game-audio'
import { describeSoundsTool } from '../tools/describe-sounds'
import { findSoundsTool } from '../tools/find-sounds'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { labelSound } from '../tools/label-sound'
import { type OwnInstruments } from '../tools/library'
import { makeSound } from '../tools/make-sound'
import { callTool } from '../tools/tool'
import { heldGames, UNPACKED } from './game-support'
import {
  answerOf,
  beep,
  keptIn,
  kitWith,
  pieceOf,
  type Said,
  say,
  searched,
  toldOfPiece,
  tried,
} from './rejections-support'
import { readAssetsFromSource } from './support'
import { filed, hostOf, libraryOf } from './tools-support'
import { upTo, workOf } from './works-cases'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)

const SAMPLES = '/home/me/Samples'
const [KICK, SNARE, HAT, CLAP, TOM] = ['Kick', 'Snare', 'Hat', 'Clap', 'Tom'].map((name, index) =>
  filed(`Drums/${name} One.wav`, beep(36 + 5 * index)),
)

/** One that lies elsewhere, so that the kit is not out with the folder of the others. */
const BELL = filed('Bells/Bell One.wav', beep(72))

const KIT = kitWith('Kits/My Kit.sfz', [KICK, SNARE, HAT, CLAP, TOM, BELL])
/** A part of a recording, which is a sound of its own to the library. */
const partOf = (
  { found, ...its }: typeof KICK,
  stretch: SoundStretch,
  { number = 9, name = found.name } = {},
): typeof KICK => ({
  ...its,
  found: { ...found, id: madeId(number), name, place: { ...found.place, stretch } },
})
const KIT_ID = KIT.instrument.id
const calledIn = ({ found }: typeof KICK): string =>
  `${found.id} "${found.place.path.replace(/^.*\/|\.wav$/g, '')}"`

let host: ToolHost
beforeEach(() => {
  const library = libraryOf({ [SAMPLES]: [KICK, SNARE, HAT, CLAP, TOM, BELL, KIT] })
  host = hostOf({ library, games: heldGames(UNPACKED).games })
})

/** Keeps a sound effect with so many takes. */
const made = async (title: string, takes: number, number = 1): Promise<string> => {
  const audio = upTo(takes).map((take) => beep(60 + take))
  return (await host.works.keep(workOf(title, number, 'sound'), audio)).name
}

const HEADING = 'Something that was rejected is in what is played here:'
/** What stands in an answer from that heading to the end of the block. */
const insideIn = (text: string): readonly string[] =>
  text
    .slice(text.includes(HEADING) ? text.indexOf(HEADING) : Infinity)
    .split('\n\n')[0]
    .split('\n')
    .filter((line) => line !== '')
/** What is told of a piece that plays this. */
const inPiece = async (sound: string): Promise<readonly string[]> =>
  insideIn(await toldOfPiece(host, pieceOf({ hit: { sound } })))
const described = (sound: string): Promise<string> =>
  answerOf(describeSoundsTool, { sounds: [sound] }, host)
const ofIt = async (sound: string): Promise<string | undefined> =>
  /^- rejected of it: (.*)$/m.exec(await described(sound))?.[1]

describe('one of the takes of a sound that was made here', () => {
  it('is told wherever the sound is played, with those that are left', async () => {
    const layers = { a: { kind: 'struck', material: 'wood' } }
    await answerOf(makeSound, { sound: { title: 'Door', layers, variations: 3 } }, host)
    expect(await inPiece('door')).toEqual([])
    await say(host, { reject: ['door@1-2'], said: 'that one squeaks' })
    const said =
      'plays door@1-2 too, which was rejected ("that one squeaks"); door@1-1 and door@1-3 are left'
    const next = 'Take one that is left by its name, such as "door@1-1", or another sound.'
    expect(await inPiece('door')).toEqual([HEADING, `- parts.hit.sound: door@1 ${said}`, next])
    const { text: trial } = await tried(host, ['door@1'], 'snare')
    expect(insideIn(trial)).toEqual([HEADING, `- number 1: door@1 "Door" ${said}`, next])
    const bank = { title: 'Harbour', sounds: { gate: { sound: 'door' } } }
    expect(insideIn(await answerOf(bakeGameAudio, { bank }, host))).toEqual([
      HEADING,
      `- sounds.gate.sound: door@1 ${said}`,
      next,
    ])
  })

  it('is told with all others of it that were rejected', async () => {
    await made('Door', 3)
    await say(host, { reject: ['door@1-2'], said: 'that one squeaks' })
    await say(host, { reject: ['door@1-3'] })
    expect((await inPiece('door@1'))[1]).toBe(
      '- parts.hit.sound: door@1 plays these too, which were rejected: door@1-2 ("that one squeaks") and door@1-3 (no reason was given); door@1-1 is left',
    )
    await say(host, { reject: ['door@1-1'], said: 'dull' })
    const [, line, next] = await inPiece('door@1')
    expect(line).toMatch(/: door@1-1 \("dull"\), door@1-2 .* and door@1-3 .*; none of it is left$/)
    expect(next).toBe('Take another sound in its place.')
  })

  it('is told by three names and how many more there are', async () => {
    await made('Door', 12)
    const takes = (...numbers: readonly number[]) => numbers.map((n) => `door@1-${n}`)
    await say(host, { reject: takes(2, 3, 4, 5, 6), said: 'no' })
    expect((await inPiece('door@1'))[1]).toMatch(
      /: door@1-2 \("no"\), door@1-3 \("no"\), door@1-4 \("no"\) and 2 more; door@1-1, door@1-7, door@1-8 and 4 more are left$/,
    )
  })

  it('is told of nothing that plays another take of it, or another version', async () => {
    await made('Door', 3)
    await made('Door', 3, 2)
    await say(host, { reject: ['door@1-2'], said: 'that one squeaks' })
    for (const sound of ['door@1-1', 'door@1-3', 'door@2', 'door']) {
      expect(await inPiece(sound), sound).toEqual([])
      expect(await ofIt(sound), sound).toBeUndefined()
    }
    expect(await inPiece('door@1')).toHaveLength(3)
  })

  it('is no other sound of that name, which was made from something else', async () => {
    await made('Door', 3)
    await say(host, { reject: ['door@1-2'], said: 'that one squeaks' })
    const { records } = host
    host = hostOf({ records })
    await made('Door', 3, 7)
    expect(await inPiece('door@1')).toEqual([])
    expect(await ofIt('door@1')).toBeUndefined()
  })

  it('is told where nobody knows any more what it was made from', async () => {
    await made('Door', 3)
    const old = { what: 'sound', id: 'door@1-2', name: 'Door', why: 'squeaks', when: '' }
    await host.records?.keep('rejections', 'old', old)
    expect((await inPiece('door@1'))[1]).toContain('door@1-2 too, which was rejected ("squeaks")')
  })

  it('is told no more once all of the sound is rejected, or once it may come back', async () => {
    await made('Door', 3)
    await say(host, { reject: ['door@1-2'], said: 'that one squeaks' })
    await say(host, { reject: ['door@1'], said: 'no doors' })
    const text = await toldOfPiece(host, pieceOf({ hit: { sound: 'door@1' } }))
    expect(text).toContain('- parts.hit.sound: door@1 was rejected ("no doors")')
    expect(insideIn(text)).toEqual([])
    expect(await ofIt('door@1')).toBeUndefined()

    await say(host, { allow: ['door@1'] })
    expect(await inPiece('door@1')).toHaveLength(3)
    await say(host, { allow: ['door@1-2'] })
    expect(await inPiece('door@1')).toEqual([])
  })

  it('opens nothing where none was rejected', async () => {
    await made('Door', 3)
    await made('Gate', 3)
    await say(host, { reject: ['door@1-2', 'felt-piano'], said: 'no' })
    const { works } = host
    const opened: string[] = []
    const open = (name: string) => {
      opened.push(name)
      return works.open(name)
    }
    const plays = async (sound: string): Promise<number> => {
      opened.length = 0
      await toldOfPiece({ ...host, works: { ...works, open } }, pieceOf({ hit: { sound } }))
      return opened.length
    }
    expect(await plays('door@1')).toBeGreaterThan(await plays('gate@1'))
  })
})

describe('a sound of which one take is left', () => {
  const found = (asked: JsonObject): Promise<string> => answerOf(findSoundsTool, asked, host)
  /** What is told of a name that nothing has. */
  const nearTo = async (name: string): Promise<string> =>
    (await callTool(describeSoundsTool, { sounds: [name] }, host)).text

  it.each<readonly [how: string, said: Said, out: string]>([
    [
      'it was rejected but for that',
      { reject: ['door@1'], allow: ['door@1-2'] },
      'door@1 "Door" ("too harsh"). keep_verdict {"allow":["door@1"]}',
    ],
    [
      'each of the others was rejected',
      { reject: ['door@1-1', 'door@1-3'] },
      'door@1-1 "Door" ("too harsh"). door@1-2 "Door" ("this too") and door@1-3 "Door" ("too harsh") were rejected as well. keep_verdict {"allow":["door@1-1"]}',
    ],
  ])('is offered where %s, and is told of so', async (_, said, out) => {
    await made('Door', 3)
    await say(host, { ...said, said: 'too harsh' })
    const both: readonly JsonObject[] = [{ from: 'made' }, { text: 'door' }]
    for (const asked of both) {
      const text = await found(asked)
      expect(text).toMatch(/^- door@1 "Door": a sound .*, 2 of its 3 takes were rejected$/m)
      expect(text).not.toContain('left out')
    }
    expect(await nearTo('door@2')).toContain('Nearest: door@1.')
    const [, line, next] = await inPiece('door@1')
    expect(line).toMatch(
      /: door@1-1 .*"too harsh"\) and door@1-3 .*"too harsh"\); door@1-2 is left$/,
    )
    expect(next).toBe('Take one that is left by its name, such as "door@1-2", or another sound.')
    expect(await inPiece('door@1-2')).toEqual([])

    // With that one rejected as well nothing of it is left.
    await say(host, { reject: ['door@1-2'], said: 'this too' })
    expect(await found({ from: 'made' })).toContain(
      `1 was left out, because it was rejected: ${out} offers it again.`,
    )
    expect(await nearTo('door@2')).not.toContain('Nearest')
  })

  it.each<readonly [how: string, said: Said, back: string]>([
    ['it was rejected but for that', { reject: ['door@1'], allow: ['door@1-2'] }, 'door@1'],
    ['each of the others was rejected', { reject: ['door@1-1', 'door@1-3'] }, 'door@1-1'],
  ])('stands under what they liked for as long, where %s', async (_, said, back) => {
    await made('Door', 3)
    await tried(host, ['door@1', 'felt-piano'], 'chords')
    const like = { of: 'trial-of-chords@1', liked: ['1'], said: 'lovely' }
    const liked = (): Promise<string> => answerOf(keepVerdict, like, host)
    const all = (): Promise<string> => answerOf(keepVerdict, {}, host)
    await say(host, { ...said, said: 'too harsh' })
    expect(await liked()).toContain('A part plays it with {"sound":"door@1"}.')
    expect(await all()).toContain('- "Door", as chords, in trial-of-chords@1')

    await say(host, { reject: ['door@1-2'], said: 'this too' })
    const text = await liked()
    expect(text).toContain(
      '"Door", as chords. It was rejected ("too harsh"), and is still left out.',
    )
    expect(text).toContain(`{"allow":["${back}"]}`)
    expect(await all()).not.toContain('- "Door", as chords, in trial-of-chords@1')
  })

  it('has one take of several told in the list, behind its versions', async () => {
    await made('Door', 1)
    await made('Door', 4, 2)
    await say(host, { reject: ['door@2-3'], said: 'that one squeaks' })
    expect(await found({ from: 'made' })).toMatch(
      /^- door@2 "Door": .*, the newest of versions 1 and 2, 1 of its 4 takes was rejected$/m,
    )
  })
})

describe('a layer of a sound effect', () => {
  /** What is told of a sound with so many variations, of which one layer plays this. */
  const inLayer = async (sound: string, variations?: number): Promise<readonly string[]> => {
    const layers = { a: { kind: 'recorded', sound } }
    const recipe = { title: 'Slam', layers, ...(variations !== undefined && { variations }) }
    return insideIn(await answerOf(makeSound, { sound: recipe, check: true }, host))
  }

  it('plays the next take in each variation, and is told of those that it gets to', async () => {
    await made('Door', 3)
    await say(host, { reject: ['door@1-2'], said: 'that one squeaks' })
    expect(await inLayer('door@1')).toEqual([])
    expect(await inLayer('door@1', 1)).toEqual([])
    expect((await inLayer('door@1', 2))[1]).toBe(
      '- layers.a.sound: door@1 plays door@1-2 too, which was rejected ("that one squeaks"); door@1-1 and door@1-3 are left',
    )
  })

  it('is told of the first take where that is the one', async () => {
    await made('Door', 3)
    await say(host, { reject: ['door@1-1'], said: 'that one squeaks' })
    expect((await inLayer('door@1'))[1]).toContain('door@1-1 too, which was rejected')
  })

  it('is not told of what a sound only begins from', async () => {
    const title = 'Thump'
    const layers = { a: { kind: 'struck', material: 'wood' } }
    await answerOf(makeSound, { sound: { title, layers, variations: 2 } }, host)
    await say(host, { reject: ['thump@1-1'], said: 'that one squeaks' })
    const change = { layers: { a: { size: 0.5 } } }
    const text = await answerOf(makeSound, { from: 'thump@1', change, check: true }, host)
    expect(insideIn(text)).toEqual([])
  })
})

describe('a recording that a kit of their own plays', () => {
  it('is told wherever the kit is played, and beside all that is known of it', async () => {
    expect(await inPiece(KIT_ID)).toEqual([])
    expect(await ofIt(KIT_ID)).toBeUndefined()
    await say(host, { reject: [KICK.found.id], said: 'boomy' })
    const said = `${KIT_ID} "My Kit" plays ${calledIn(KICK)} too, which was rejected ("boomy")`
    const next = 'Take another sound in its place.'
    expect(await inPiece(KIT_ID)).toEqual([HEADING, `- parts.hit.sound: ${said}`, next])
    const { text: trial } = await tried(host, [KIT_ID], 'drums')
    expect(insideIn(trial)).toEqual([HEADING, `- number 1: ${said}`, next])
    const piece: JsonObject = { ...pieceOf({ hit: { sound: KIT_ID } }), loop: true }
    const bank = { title: 'Harbour', music: { town: { piece } } }
    expect(insideIn(await answerOf(bakeGameAudio, { bank }, host))).toEqual([
      HEADING,
      `- music.town.piece.parts.hit.sound: ${said}`,
      next,
    ])
    expect(await ofIt(KIT_ID)).toBe(`${calledIn(KICK)} ("boomy")`)
  })

  it('is told of a kit that was made here, though that plays a stretch of it', async () => {
    const [from, to] = [0, 4000]
    // The library has the stretch as a sound of its own, and the file of the kit names the recording.
    const part = partOf(KICK, { from, to })
    const sounds = [KICK, SNARE, HAT, CLAP, TOM]
    const { instrument, ...its } = kitWith('Kits/attic box@1.sfz', [part, ...sounds.slice(1)], 60)
    const entry = { ...instrument, own: { version: 1 } }
    const text = ownFile('attic box@1', {
      ...{ stops: {}, right: [], weak: [] },
      keys: sounds.map(({ found: { id: sound } }, index) => ({
        ...{ key: 60 + index, low: 60 + index, high: 60 + index },
        takes: [{ sound, name: 'as it was called', from, to }],
      })),
    })
    const version = { name: 'attic box', version: 1, entry }
    const instruments: OwnInstruments = {
      folder: '/home/me/.live-mix/instruments',
      named: () => undefined,
      byId: (id) => (id === entry.id ? version : undefined),
      text: () => Promise.resolve(text),
      keep: () => Promise.reject(new Error('nobody writes it')),
    }
    const library = libraryOf({ [SAMPLES]: [...sounds, part, { ...its, instrument: entry }] })
    host = hostOf({ library: { ...library, instruments } })
    expect(await inPiece(entry.id)).toEqual([])
    await say(host, { reject: [KICK.found.id], said: 'boomy' })
    expect(await inPiece(entry.id)).toEqual([
      HEADING,
      `- parts.hit.sound: ${entry.id} "attic box@1" plays ${calledIn(KICK)} too, which was rejected ("boomy")`,
      'Take another sound in its place.',
    ])
    expect(await ofIt(entry.id)).toBe(`${calledIn(KICK)} ("boomy")`)
  })

  it('goes with the kit where that is what is said, though it plays only a part of it', async () => {
    const part = partOf(KICK, { from: 0, to: 4000 })
    const short = kitWith('Kits/Short Kit.sfz', [part, SNARE, HAT, CLAP, TOM])
    const without = kitWith('Kits/No Kick.sfz', [SNARE, HAT, CLAP, TOM, SNARE])
    const library = libraryOf({ [SAMPLES]: [KICK, SNARE, HAT, CLAP, TOM, part, short, without] })
    host = hostOf({ library })
    await say(host, { reject: [KICK.found.id], whole: 'instrument', said: 'boomy' })
    expect(await keptIn(host)).toMatchObject([{ what: 'instrument', id: short.instrument.id }])
  })

  it('is told with what it was rejected with, three of them by their names', async () => {
    await say(host, { reject: [KICK.found.id], whole: 'folder', said: 'boomy' })
    const each = [KICK, SNARE, HAT].map(
      (its) => `${calledIn(its)} with the folder "Drums" ("boomy")`,
    )
    expect((await inPiece(KIT_ID))[1]).toBe(
      `- parts.hit.sound: ${KIT_ID} "My Kit" plays these too, which were rejected: ${each.join(', ')} and 2 more`,
    )
    expect(await ofIt(KIT_ID)).toBe(`${each.join(', ')} and 2 more`)
    await say(host, { allow: [SNARE.found.id, HAT.found.id, CLAP.found.id, TOM.found.id] })
    expect((await inPiece(KIT_ID))[1]).toMatch(
      /Kick One" too, which was rejected with the folder "Drums" \("boomy"\)$/,
    )
  })

  it('is told by who turned it down', async () => {
    await answerOf(labelSound, { sound: KICK.found.id, rejected: 'it hums' }, host)
    expect((await inPiece(KIT_ID))[1]).toMatch(/was rejected \(a model said "it hums"\)$/)
    await say(host, { reject: [KICK.found.id], whole: 'folder', said: 'boomy' })
    expect((await inPiece(KIT_ID))[1]).toContain(
      `${calledIn(KICK)} with the folder "Drums" ("boomy")`,
    )
  })

  it('is told where it went with another instrument, and not beside that one itself', async () => {
    const other = kitWith('Kits/Other Kit.sfz', [KICK, SNARE])
    const library = libraryOf({ [SAMPLES]: [KICK, SNARE, HAT, CLAP, TOM, BELL, KIT, other] })
    host = hostOf({ library })
    await say(host, { reject: [other.instrument.id], said: 'not that kit' })
    const each = [KICK, SNARE].map(
      (its) => `${calledIn(its)} with ${other.instrument.id} "Other Kit" ("not that kit")`,
    )
    expect((await inPiece(KIT_ID))[1]).toBe(
      `- parts.hit.sound: ${KIT_ID} "My Kit" plays these too, which were rejected: ${each.join(' and ')}`,
    )
    expect(await ofIt(KIT_ID)).toBe(each.join(' and '))
    const text = await toldOfPiece(host, pieceOf({ hit: { sound: other.instrument.id } }))
    expect(text).toContain('"Other Kit" was rejected ("not that kit")')
    expect(insideIn(text)).toEqual([])
    expect(await ofIt(other.instrument.id)).toBeUndefined()
  })
})

describe('a recording that an instrument is cut out of', () => {
  const TAKE = filed('Takes/Take 03.wav', beep(48))
  const STROKES = ['Soft', 'Loud', 'Rim'].map((name, index) =>
    partOf(TAKE, { from: index * 1000, to: (index + 1) * 1000 }, { number: 11 + index, name }),
  )
  const CUT = kitWith('Kits/Cut Kit.sfz', STROKES)
  const PARTLY = kitWith('Kits/Partly Cut.sfz', [...STROKES.slice(1), SNARE])
  const PLAIN = kitWith('Kits/Plain Kit.sfz', [TAKE, HAT])
  const [TAKE_ID, CUT_ID, PARTLY_ID] = [
    TAKE.found.id,
    ...[CUT, PARTLY].map(({ instrument }) => instrument.id),
  ]
  const DISK = [TAKE, SNARE, HAT, ...STROKES, CUT, PARTLY]
  /** Which of these a search has. */
  const offered = async (...ids: readonly string[]): Promise<readonly string[]> => {
    const { own } = await searched(host, { from: 'library', limit: 20 })
    return ids.filter((id) => own.includes(id))
  }
  const listing = async (): Promise<string> =>
    (await searched(host, { from: 'library', limit: 20 })).text

  beforeEach(() => {
    host = hostOf({ library: libraryOf({ [SAMPLES]: DISK }) })
  })

  it('takes along what is cut out of nothing else, until either is allowed', async () => {
    expect(await offered(TAKE_ID, CUT_ID)).toEqual([TAKE_ID, CUT_ID])
    await say(host, { reject: [TAKE_ID], said: 'boomy' })
    expect(await offered(TAKE_ID, CUT_ID)).toEqual([])
    expect(await listing()).toContain(
      `1 was left out, because it was rejected: ${calledIn(TAKE)} ("boomy"). keep_verdict {"allow":["${TAKE_ID}"]} offers it again.`,
    )
    const was = `was rejected with ${calledIn(TAKE)} ("boomy")`
    expect(await described(CUT_ID)).toContain(was)
    expect(await toldOfPiece(host, pieceOf({ hit: { sound: CUT_ID } }))).toContain(
      `- parts.hit.sound: ${CUT_ID} "Cut Kit" ${was}`,
    )
    await say(host, { allow: [CUT_ID] })
    expect(await offered(TAKE_ID, CUT_ID)).toEqual([CUT_ID])
    await say(host, { reject: [TAKE_ID] })
    await say(host, { allow: [TAKE_ID] })
    expect(await offered(TAKE_ID, CUT_ID)).toEqual([TAKE_ID, CUT_ID])
  })

  it('is told once of what plays more than that, however many strokes of it that has', async () => {
    await say(host, { reject: [TAKE_ID], said: 'boomy' })
    expect(await listing()).toMatch(/^- \S+ "Partly Cut": .*, 2 of its 3 recordings were rejected/m)
    expect(await inPiece(PARTLY_ID)).toEqual([
      HEADING,
      `- parts.hit.sound: ${PARTLY_ID} "Partly Cut" plays ${calledIn(TAKE)} too, which was rejected ("boomy")`,
      'Take another sound in its place.',
    ])
    expect(await ofIt(PARTLY_ID)).toBe(`${calledIn(TAKE)} ("boomy")`)
  })

  it('stays rejected where a stroke of it was allowed, and so do the other strokes', async () => {
    await say(host, { reject: [TAKE_ID], said: 'boomy' })
    await say(host, { allow: [STROKES[0].found.id] })
    expect(await offered(TAKE_ID, CUT_ID)).toEqual([CUT_ID])
    expect(await listing()).toMatch(/^- \S+ "Cut Kit": .*, 2 of its 3 recordings were rejected/m)
    expect((await inPiece(CUT_ID))[1]).toBe(
      `- parts.hit.sound: ${CUT_ID} "Cut Kit" plays ${calledIn(TAKE)} too, which was rejected ("boomy")`,
    )
  })

  it.each<readonly [how: string, said: Said]>([
    ['by itself', { reject: [TAKE_ID] }],
    ['with its series', { reject: [TAKE_ID], whole: 'series' }],
    ['with its folder', { reject: [TAKE_ID], whole: 'folder' }],
    ['with an instrument that plays all of it', { reject: [PLAIN.instrument.id] }],
  ])('takes it along where it was rejected %s', async (_, said) => {
    host = hostOf({ library: libraryOf({ [SAMPLES]: [...DISK, PLAIN] }) })
    expect(await offered(CUT_ID)).toEqual([CUT_ID])
    await say(host, { ...said, said: 'boomy' })
    expect(await offered(CUT_ID)).toEqual([])
    await say(host, { allow: [TAKE_ID] })
    expect(await offered(CUT_ID)).toEqual([CUT_ID])
  })

  it('stays where a stroke of it is rejected, and so do the others', async () => {
    await say(host, { reject: [STROKES[0].found.id], said: 'dull' })
    expect(await offered(TAKE_ID, CUT_ID, PARTLY_ID)).toEqual([TAKE_ID, CUT_ID, PARTLY_ID])
    expect((await inPiece(CUT_ID))[1]).toMatch(
      / plays \S+ "Soft" too, which was rejected \("dull"\)$/,
    )
    expect(await inPiece(PARTLY_ID)).toEqual([])
  })

  it('stays where an instrument that is cut out of it is rejected, and its strokes go', async () => {
    await say(host, { reject: [CUT_ID], said: 'dull' })
    expect(await offered(TAKE_ID, CUT_ID, PARTLY_ID)).toEqual([TAKE_ID, PARTLY_ID])
    const [, loud, rim] = STROKES.map(
      ({ found: { id, name } }) => `${id} "${name}" with ${CUT_ID} "Cut Kit" ("dull")`,
    )
    expect((await inPiece(PARTLY_ID))[1]).toBe(
      `- parts.hit.sound: ${PARTLY_ID} "Partly Cut" plays these too, which were rejected: ${loud} and ${rim}`,
    )
  })

  it('is told of a stroke by itself where the recording was rejected but for that instrument', async () => {
    await say(host, { reject: [TAKE_ID], said: 'boomy' })
    await say(host, { allow: [CUT_ID] })
    await say(host, { reject: [STROKES[0].found.id], said: 'dull' })
    expect(await offered(TAKE_ID, CUT_ID)).toEqual([CUT_ID])
    expect((await inPiece(CUT_ID))[1]).toMatch(
      / plays \S+ "Soft" too, which was rejected \("dull"\)$/,
    )
  })

  it('takes no stroke along that lies in another recording too', async () => {
    const other = { ...TAKE, found: { ...TAKE.found, id: madeId(20) } }
    host = hostOf({
      library: libraryOf({ [SAMPLES]: DISK, '/home/me/More Samples': [other, ...STROKES] }),
    })
    await say(host, { reject: [TAKE_ID], said: 'boomy' })
    expect(await offered(TAKE_ID, CUT_ID)).toEqual([CUT_ID])
    expect(await inPiece(CUT_ID)).toEqual([])
    await say(host, { reject: [other.found.id], said: 'boomy as well' })
    expect(await offered(TAKE_ID, CUT_ID)).toEqual([])
  })
})

describe('what is played in several places', () => {
  it('is told after all that was rejected itself, in six places at most', async () => {
    await made('Door', 2)
    await say(host, { reject: ['door@1-2', KICK.found.id, 'felt-piano'], said: 'no' })
    const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
    const parts = Object.fromEntries(
      names.map((name, index) => [name, { sound: index === 1 ? KIT_ID : 'door@1' }]),
    )
    const piece = pieceOf({ ...parts, piano: { sound: 'felt-piano' } })
    const text = await toldOfPiece(host, piece)
    expect(text).toMatch(
      /\nThey asked never to hear this again.*\n- parts\.piano\.sound: .*\n.* offer it again\.\nSomething/,
    )
    const lines = insideIn(text)
    expect(lines).toHaveLength(9)
    expect(lines[2]).toContain('- parts.b.sound: ')
    expect(lines.slice(7)).toEqual([
      '- and 2 more',
      'Take one that is left by its name, such as "door@1-1", or another sound.',
    ])
  })
})
