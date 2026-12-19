// The tool that makes an instrument, over a library on disk: what a model is
// answered for a kit, for notes, for one recording, for a change and for a
// check, and that nothing of the person's is touched by any of it.

import { readdir, readFile, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { drumNamed } from '../../headless/piece/drums'
import { findSoundsTool } from '../../headless/tools/find-sounds'
import { Making } from '../../headless/tools/making'
import { callTool } from '../../headless/tools/tool'
import { laid, noise, shaped, tick, tone } from '../../library/__tests__/fixtures/made-audio'
import { pluck } from '../../library/instruments/__tests__/made-plucks'
import { type LibraryInstrument } from '../../library/types'
import { type Attic, atticOf, filesOf, plainly, RECORDINGS } from './instrument-kit'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 })

/** What somebody played: a line of six notes, with its A twice. */
const evening = (): Float32Array =>
  laid(
    8,
    [45, 52, 57, 45, 60, 64].map((key, i) => {
      const [cents, db] = [
        [7, -2],
        [-11, 1],
        [4, -3],
        [6, 0],
        [-6, 2],
        [9, -1],
      ][i]
      return [0.3 + 1.2 * i, pluck({ key, cents, db, rings: 3, seed: i + 1 }, 1.15)] as const
    }),
  )

let attic: Attic

beforeAll(async () => {
  attic = await atticOf({
    ...RECORDINGS,
    'Takes/guitar take 3.wav': evening,
    // The second note of these is struck while the first one still sounds.
    'Takes/ringing take.wav': () =>
      laid(4.5, [
        [0.1, pluck({ key: 45, rings: 9 }, 4)],
        [1.2, pluck({ key: 52 }, 1.3)],
        [2.9, pluck({ key: 57, db: 6 }, 1.4)],
      ]),
    // The names of these count octaves from another C, and nobody can hear the note of the third.
    'Zither/string E2.wav': () => pluck({ key: 52 }, 1.6),
    'Zither/string A2.wav': () => pluck({ key: 57 }, 1.6),
    'Zither/string D2.wav': () => tick(0.8, 0.5, 31),
    'Guitar/loud g.wav': () => pluck({ key: 55, cents: 9, db: 8 }, 1.6),
    // This one hisses so much that no ear is sure of its note.
    'Reels/reel G2.wav': () =>
      laid(1.6, [
        [0, pluck({ key: 43, cents: -21 }, 1.6)],
        [0, noise(1.6, 0.2, 7)],
      ]),
    'Machine/CB lent.wav': () => shaped(tone(0.4, 800), (at) => 0.6 * 10 ** (-6 * at)),
  })
})
afterAll(() => attic.close())

const DRUMS = {
  ...{ kick: 'BD 04', snare: ['SD 1', 'SD 2'], 'closed hat': 'CH 1' },
  ...{ 'open hat': 'OH 1', clap: 'CP' },
}

function entryOf(name: string): LibraryInstrument {
  const found = attic.library.instruments.named(name)
  if (!found || !('entry' in found)) throw new Error(JSON.stringify(found))
  return found.entry
}

const made = () => readdir(join(attic.base, 'home/instruments')).catch((): string[] => [])

describe('a kit', () => {
  it('is made of recordings by their names, and answered with what is right, what is weak and how it is played', async () => {
    const before = await filesOf(attic)
    expect(await attic.said({ name: 'attic machine', drums: DRUMS })).toBe(
      [
        '"attic machine" is made: a kit of 5 drums out of 6 recordings, which stay where they are (attic machine@1, lib:…).',
        '- kick: "BD 04"',
        '- snare: "SD 1" and "SD 2" in turn',
        '- clap: "CP"',
        '- closed hat: "CH 1". It stops the open hat',
        '- open hat: "OH 1"',
        '- put right: What comes in turn on snare is brought to one level, by -1.6 to 1.6 dB.',
        '- put right: 18 ms of silence before "OH 1" is left out.',
        '- weak: kick, clap, closed hat and open hat have one recording each, so every stroke of them is the same. A list of recordings is taken in turn.',
        '- levels: Beside the kick, as loud as the ear has them: snare -3 dB, clap -2.6 dB, closed hat -11.2 dB, open hat -0.7 dB.',
        '- to play it: a part with {"sound":"attic machine"}, and in a section {"steps":{"kick":"x... x...","snare":".... x..."}}',
        '- its file: "~/home/instruments/attic machine@1.sfz"',
        '- a change to it: {"from":"attic machine","change":{"drums":{"snare":{"level":-2}}}}, which makes the snare 2 dB softer',
      ].join('\n'),
    )
    expect(await filesOf(attic)).toEqual(before)
    expect(entryOf('attic machine').own?.drums).toEqual({
      ...{ kick: 36, snare: 38, clap: 39, 'closed hat': 42, 'open hat': 46 },
    })
  })

  it('is one version however often it is asked for, and the next one where it is another', async () => {
    const same = await attic.said({ name: 'Attic Machine', drums: DRUMS })
    expect(same).toMatch(
      /^"attic machine" is that already, so nothing was written: a kit of 5 drums out of 6 recordings \(attic machine@1, lib:…\)\.\n- kick/,
    )
    const other = await attic.call({ name: 'attic machine', drums: { ...DRUMS, clap: 'SD 2' } })
    expect(other.text).toMatch(
      /^"attic machine" is made: .*\(attic machine@2, lib:[a-z2-7]{12}\)\. What was made with attic machine@1 plays that as before\.\n/,
    )
    expect(other.data).toEqual({
      ...{ name: 'attic machine', version: 'attic machine@2', id: entryOf('attic machine').id },
      file: join(attic.base, 'home/instruments/attic machine@2.sfz'),
      drums: { kick: 1, snare: 2, clap: 1, 'closed hat': 1, 'open hat': 1 },
    })
    expect(await made()).toEqual(['attic machine@1.sfz', 'attic machine@2.sfz'])
  })

  it('has parts of recordings, with what is asked for of each and what ends what', async () => {
    const said = await attic.said({
      name: 'cut machine',
      drums: {
        kick: { sound: 'BD 04', to: 0.2, tune: -2 },
        BD2: { sound: 'BD 04', level: -3, pan: 0.2 },
        hat: [
          { sound: 'CH 1', strength: [1, 80] },
          { sound: 'CP', strength: [81, 127] },
        ],
      },
      stops: { kick: 'hat' },
    })
    expect(said.split('\n').slice(0, 5)).toEqual([
      '"cut machine" is made: a kit of 3 drums out of 3 recordings, which stay where they are (cut machine@1, lib:…).',
      '- BD2: "BD 04" (level -3, pan 0.2)',
      '- kick: "BD 04" (tune -2). It stops the closed hat',
      '- closed hat: "CH 1" for strokes of 1 to 80, "CP" for 81 to 127',
      '- weak: BD2 and kick have one recording each, so every stroke of them is the same. A list of recordings is taken in turn.',
    ])
  })

  it('calls each drum in its file what it is told to be called, whatever signs a word for it has', async () => {
    const words = ['a=b // c', '<region> key=40', 'two\nlines', '$x #1', '/* from', 'to */']
    const drums = Object.fromEntries(
      [...words, 'w'.repeat(150), 'kick'].map((word) => [word, 'CP']),
    )
    const answer = await attic.call({ name: 'odd machine', drums })
    const its = Object.keys((answer.data?.drums ?? {}) as JsonObject)
    expect(its, answer.text).toHaveLength(8)
    const inFile = entryOf('odd machine').own?.drums ?? {}
    expect(Object.keys(inFile).sort()).toEqual([...its].sort())
    expect((await attic.call({ from: 'odd machine' })).data?.drums).toEqual(answer.data?.drums)
    // Steps find them by the words of the call.
    expect(words.filter((word) => drumNamed(word, inFile) === undefined)).toEqual([])
  })
})

describe('an instrument with notes', () => {
  it('has each recording on its key, in tune and as loud as the others, with a soft and a hard one apart', async () => {
    const said = await attic.said({
      name: 'evening guitar',
      notes: { E2: 'low e', A2: ['a soft', 'a hard'], D3: 'open d' },
    })
    expect(said).toBe(
      [
        '"evening guitar" is made: an instrument of 3 keys out of 4 recordings, which stay where they are (evening guitar@1, lib:…).',
        '- E2: "low e"',
        '- A2: "a soft" for strokes of 1 to 71, "a hard" for 72 to 127',
        '- D3: "open d"',
        '- it is played from E1 to D4',
        '- put right: 3 of its 4 recordings are tuned, by -7.4 to 4.6 cents.',
        '- put right: 3 of its 4 recordings are brought to the level of the others, by -1.5 to 1.2 dB.',
        '- put right: "low e", "a soft", "a hard" and "open d" stop while they still sound, so their ends are faded.',
        '- put right: On A2 the softer recordings are for soft strokes and the harder ones for hard strokes, 12 dB apart as they were played. With "strength":[1,127] on each they are played in turn.',
        '- to play it: a part with {"sound":"evening guitar"}, and in a section {"notes":"E2:1 A2:1"}',
        '- a note lasts as long as its recording: 1.6 s. One that stops while it sounds rings on from there',
        '- from pp to ff: 12 dB by its recordings. A part plays it so with "range":12',
        '- its file: "~/home/instruments/evening guitar@1.sfz"',
        '- a change to it: {"from":"evening guitar","change":{"notes":{"A2":{"level":-2}}}}, which makes A2 2 dB softer',
      ].join('\n'),
    )
  })

  it('hears the notes of a list of recordings, and says a word on each that is not sure', async () => {
    const list = ['open d', 'low e', 'a hard', 'CH 1', 'silence']
    // Some clients send what is no object as a text.
    for (const notes of [list, JSON.stringify(list)]) {
      const lines = (await attic.said({ name: 'heard guitar', notes, check: true })).split('\n')
      expect(lines.slice(0, 4)).toEqual([
        '"heard guitar" would be an instrument of 3 keys out of 3 recordings. It was only checked, and nothing was kept: the same call without "check" makes it.',
        '- E2: "low e"',
        '- A2: "a hard"',
        '- D3: "open d"',
      ])
      expect(lines.filter((line) => line.startsWith('- weak'))).toEqual([
        '- weak: No sure note was heard in "CH 1", so it is left out. "notes" with its key takes it in: {"<its key>":"CH 1"}.',
        '- weak: There is nothing to hear in "silence", so it is left out.',
      ])
    }
    expect((await made()).filter((name) => name.startsWith('heard'))).toEqual([])
  })

  it('is in tune with a recording in it that hisses too much to be sure of, by what its key or its name says', async () => {
    const lists: readonly JsonValue[] = [
      { G2: 'reel G2', D3: 'open d' },
      ['reel G2', 'open d'],
      { A2: { sound: 'reel G2', tune: 2 }, D3: 'open d' },
    ]
    for (const notes of lists) {
      const said = await attic.said({ name: 'attic reel', notes, check: true })
      expect(said).toMatch(/\n- (G2: "reel G2"|A2: "reel G2" \(tune 2\))\n- D3: "open d"\n/)
      expect(said).toMatch(
        /\n- put right: 1 of its 2 recordings is tuned, by 2[01](\.\d)? cents\.\n/,
      )
      expect(said).not.toContain('No sure note')
    }
  })

  it('takes a recording to another key by the half steps that it is told to ask for, and in tune', async () => {
    const saidOf = (one: JsonValue) =>
      attic.said({ name: 'moved guitar', notes: { F2: one, D3: 'open d' }, check: true })
    const asItIs = await saidOf('low e')
    expect(asItIs).toContain(
      '- weak: "low e" on F2 was heard as E2. Put it there, or give it "tune": 1.',
    )
    expect(asItIs).not.toContain('tuned')
    const moved = await saidOf({ sound: 'low e', tune: 1 })
    expect(moved).not.toContain('was heard as')
    const line = moved.split('\n').find((each) => each.includes('tuned'))
    expect(line).toMatch(/^- put right: 1 of its 2 recordings is tuned, by /)
    // The same of one that is there already, and is changed as it was told.
    await attic.said({ name: 'moved guitar', notes: { F2: 'low e', D3: 'open d' } })
    const change = { notes: { F2: { tune: 1 } } }
    const changed = await attic.said({ from: 'moved guitar', change, check: true })
    expect(changed.split('\n')).toContain(line)
  })

  it('takes the note in a name in the octave that the others are heard in', async () => {
    const notes = ['string D2', 'string E2', 'string A2']
    const lines = (await attic.said({ name: 'attic zither', notes, check: true })).split('\n')
    expect(lines.slice(1, 4)).toEqual([
      '- D3: "string D2"',
      '- E3: "string E2"',
      '- A3: "string A2"',
    ])
    expect(lines).toContain(
      '- put right: By what is heard, the names count octaves another way, so each recording is on the key an octave over the one in its name.',
    )
    // Asked for by those names each is where the call has it, and that is told.
    const named = { D2: 'string D2', E2: 'string E2', A2: 'string A2' }
    const said = await attic.said({ name: 'attic zither', notes: named, check: true })
    expect(said.split('\n').slice(1, 4).join()).toMatch(/^- D2: .*- E2: .*- A2: /)
    expect(said).toContain(
      '- weak: 2 of its 3 recordings are heard an octave over their keys, such as E3 on E2,',
    )
  })
})

describe('an instrument out of one recording', () => {
  it('is made of its clean strokes, each on the key that it is heard on', async () => {
    const answer = await attic.call({ name: 'take guitar', of: 'guitar take 3' })
    expect(plainly(answer.text, attic.base).split('\n').slice(0, 3)).toEqual([
      '"take guitar" is made: an instrument of 5 keys out of 6 strokes of one recording, "guitar take 3", which stays as it is (take guitar@1, lib:…).',
      '- keys: A2 (2 in turn), E3, A3, C4, E4. It is played from A1 to E5',
      expect.stringMatching(/^- put right: 6 of its 6 strokes are tuned, by -\d/),
    ])
    expect(answer.data?.notes).toEqual({ A2: 2, E3: 1, A3: 1, C4: 1, E4: 1 })
    const file = await readFile(join(attic.base, 'home/instruments/take guitar@1.sfz'), 'utf8')
    expect(file).toMatch(/\/\/ guitar take 3 at 1\.5 s$/m)
    // Each stroke is a sound of its own to the library, and still one recording holds them all.
    const asked = { text: 'take guitar', kind: 'instrument', from: 'library', limit: 3 }
    const { text } = await callTool(findSoundsTool, asked, attic.host)
    expect(text).toMatch(/"take guitar": .*an instrument of 6 strokes of one recording, /)
  })

  it('has a note that was only struck over others, which is told of', async () => {
    const said = await attic.said({ name: 'ringing guitar', of: 'ringing take', check: true })
    expect(said).toContain('- keys: A2, E3, A3. It is played from A1 to A4')
    // The first partial of the A is 7 dB down when the E is struck, the second 10 dB and the third 12.
    expect(said).toContain(
      '- weak: On E3 (9 dB under it) another note still sounds: it was never struck alone, so what is played on it has notes in it that nobody wrote. Struck by itself in another recording, it would be clean.',
    )
  })

  it('is told of and not kept, where it is only checked', async () => {
    const before = await made()
    const said = await attic.said({ name: 'other guitar', of: 'guitar take 3', check: true })
    expect(said).toMatch(/^"other guitar" would be an instrument of 5 keys out of 6 strokes/)
    expect(said).toContain('nothing was kept: the same call without "check" makes it.\n- keys: A2')
    expect(said).not.toContain('its file')
    expect(await made()).toEqual(before)
  })
})

describe('a change', () => {
  const change = (sent: JsonObject) => attic.said({ from: 'little machine', change: sent })
  const first = (said: string, lines: number): string[] => said.split('\n').slice(0, lines)

  it('is the next version: what it names is different, and all else is as it was', async () => {
    await attic.call({ name: 'little machine', drums: DRUMS })
    const before = entryOf('little machine')
    const said = await change({ drums: { 'open hat': { level: -2 }, clap: null, cowbell: 'CP' } })
    expect(first(said, 8)).toEqual([
      '"little machine" is changed: a kit of 5 drums out of 6 recordings, which stay where they are (little machine@2, lib:…). What was made with little machine@1 plays that as before.',
      '- changed: open hat has {"level":-2}, clap is taken away, cowbell is new: "CP"',
      '- kick: "BD 04"',
      '- snare: "SD 1" and "SD 2" in turn',
      '- closed hat: "CH 1". It stops the open hat',
      '- open hat: "OH 1" (level -2)',
      '- cowbell: "CP"',
      '- put right: What comes in turn on snare is brought to one level, by -1.6 to 1.6 dB.',
    ])
    const after = entryOf('little machine')
    const zonesOn = ({ zones }: LibraryInstrument, key: number) =>
      zones.filter(({ lowNote }) => lowNote === key)
    for (const key of [36, 38, 42])
      expect(zonesOn(after, key), `${key}`).toEqual(zonesOn(before, key))
    // Whatever was made with the first one finds it by its id.
    expect(attic.library.get(before.id)).toMatchObject({ zones: before.zones })
  })

  it('leaves the level and the tuning of what is there alone, however loud what comes to it is', async () => {
    const notes = { E2: 'low e', A2: 'a hard', D3: 'open d' }
    await attic.call({ name: 'growing guitar', notes })
    const three = entryOf('growing guitar').zones
    await attic.call({ from: 'growing guitar', change: { notes: { G3: 'loud g' } } })
    const four = entryOf('growing guitar').zones
    const put = ({ gainDb, tuneCents }: (typeof four)[number]) => [gainDb, tuneCents]
    expect(four.slice(0, 3).map(put)).toEqual(three.map(put))
    // It is made as loud as they are: it was 10 to 13 dB louder.
    expect(four[3].gainDb).toBeLessThan(-8)
    expect(four[3].tuneCents).toBeCloseTo(-9, 0)
  })

  it('leaves what is away as it was, and says so', async () => {
    const drums = { kick: 'BD 04', cowbell: ['CB lent', 'CP'] }
    await attic.call({ name: 'lent machine', drums })
    const cowbell = async (version: number) =>
      (await readFile(join(attic.base, `home/instruments/lent machine@${version}.sfz`), 'utf8'))
        .split('\n')
        .filter((line) => line.startsWith('<region> key=56'))
    const [at, elsewhere] = ['sounds/Machine/CB lent.wav', 'CB lent.wav'].map((path) =>
      join(attic.base, path),
    )
    await rename(at, elsewhere)
    const louder = { from: 'lent machine', change: { drums: { kick: { level: 2 } } } }
    const said = await attic.said(louder)
    await rename(elsewhere, at)
    expect(said).toMatch(/^"lent machine" is changed: a kit of 2 drums out of 3 recordings/)
    expect(said).toContain(
      '- weak: "CB lent" was away when this was made, so it was not measured and is as it was before.',
    )
    expect(await cowbell(2)).toEqual(await cowbell(1))
    expect((await cowbell(2)).join()).toMatch(/amplitude=.*CB lent/)
  })

  it('is made to any version, and one can be brought back or go on under another name', async () => {
    const soft = await attic.said({
      ...{ from: 'little machine@1', name: 'soft machine' },
      change: { drums: { kick: { level: -6 } } },
    })
    expect(first(soft, 3)).toEqual([
      '"soft machine" is made of little machine@1: a kit of 5 drums out of 6 recordings, which stay where they are (soft machine@1, lib:…).',
      '- changed: kick has {"level":-6}',
      '- kick: "BD 04" (level -6)',
    ])
    const again = await attic.said({ from: 'little machine@1', name: 'little machine' })
    expect(first(again, 1)).toEqual([
      '"little machine" is little machine@1 again: a kit of 5 drums out of 6 recordings, which stay where they are (little machine@3, lib:…). What was made with little machine@2 plays that as before.',
    ])
    expect(entryOf('little machine').zones).toEqual(entryOf('little machine@1').zones)
    const older = await attic.said({
      from: 'little machine@2',
      change: { drums: { cowbell: null } },
    })
    expect(first(older, 1)[0]).toMatch(/^"little machine" is changed from little machine@2: .*@4, /)
  })

  it('says which drums end which', async () => {
    const ends = (said: string): string[] =>
      said
        .split('\n')
        .flatMap((line) => /^- (.*?): .*(It stops .*)$/.exec(line)?.slice(1, 3).join(': ') ?? [])
    const drums = { kick: 'BD 04', snare: 'SD 1', 'open hat': 'OH 1' }
    const stopping = (sent: JsonObject) => attic.said({ from: 'stop machine', change: sent })
    expect(ends(await attic.said({ name: 'stop machine', drums }))).toEqual([])
    // A hat that is new does what it does in every kit.
    const hats = await stopping({ drums: { hat: 'CH 1' } })
    expect(ends(hats)).toEqual(['closed hat: It stops the open hat'])
    const choked = await stopping({ stops: { snare: ['open hat', 'kick'], hat: null } })
    expect(choked).toContain('- changed: "stops" has {"snare":["open hat","kick"],"hat":null}')
    expect(ends(choked)).toEqual(['snare: It stops the open hat and kick'])
    // What one ended that is there no more, nothing ends.
    expect(ends(await stopping({ drums: { kick: null } }))).toEqual([
      'snare: It stops the open hat',
    ])
    // A pedal hat is no closed one, though steps play that for it where a kit has none.
    expect(await stopping({ drums: { 'pedal hat': null } })).toContain(
      '- change.drums.pedal hat: "pedal hat" is no drum of this kit, which has snare, closed hat and open hat',
    )
    // One that comes with what is said of another drum does as well what it does in every kit.
    const both = { drums: { 'pedal hat': 'CP' }, stops: { hat: 'snare' } }
    expect(ends(await stopping(both))).toEqual([
      'snare: It stops the open hat',
      'closed hat: It stops the snare',
      'pedal hat: It stops the open hat',
    ])
    expect(ends(await stopping({ stops: {} }))).toEqual([])
    const none = { ...drums, hat: 'CH 1' }
    expect(ends(await attic.said({ name: 'free machine', drums: none, stops: {} }))).toEqual([])
    // One that is closed by the foot ends the open one as well, and neither of the two ends the other.
    const foot = { ...none, 'pedal hat': 'CP' }
    expect(ends(await attic.said({ name: 'foot machine', drums: foot }))).toEqual([
      'closed hat: It stops the open hat',
      'pedal hat: It stops the open hat',
    ])
  })

  it('takes back what was asked for, or takes another part of a recording', async () => {
    const drums = { kick: { sound: 'BD 04', level: -4, tune: 2 }, 'open hat': 'OH 1' }
    await attic.call({ name: 'part machine', drums })
    const parted = async (sent: JsonObject) => {
      const said = await attic.said({ from: 'part machine', change: { drums: sent } })
      return said.split('\n').filter((line) => /^- (changed|kick|open hat|put right)/.test(line))
    }
    expect(await parted({ kick: { level: null, pan: -0.5 } })).toEqual([
      '- changed: kick has {"pan":-0.5,"level":null}',
      '- kick: "BD 04" (tune 2, pan -0.5)',
      '- open hat: "OH 1"',
      '- put right: 18 ms of silence before "OH 1" is left out.',
    ])
    const whole = entryOf('part machine').zones.at(-1)
    expect(await parted({ 'open hat': { to: 0.2 } })).toEqual([
      '- changed: open hat has {"to":0.2}',
      '- kick: "BD 04" (tune 2, pan -0.5)',
      '- open hat: "OH 1"',
    ])
    const [part] = entryOf('part machine').zones.slice(-1)
    expect(part.sound).not.toBe(whole?.sound)
    const heard = attic.library.get(part.sound)
    expect(heard?.type === 'sound' && heard.heard.seconds).toBeCloseTo(0.2 - 0.018, 2)
    // What came before the place that it begins at now was no silence.
    expect(await parted({ 'open hat': { from: 0.1, to: null } })).toEqual([
      '- changed: open hat has {"from":0.1,"to":null}',
      '- kick: "BD 04" (tune 2, pan -0.5)',
      '- open hat: "OH 1 at 0.1 s"',
    ])
    const wrong = await attic.said({
      from: 'part machine',
      change: { drums: { 'open hat': { from: 3 } } },
    })
    expect(wrong).toBe(
      'Nothing was made: one thing is wrong.\n- change.drums.open hat: begins at 3 s, and "OH 1 at 0.1 s" ends at 0.8 s',
    )
  })

  it('of nothing is what it is already', async () => {
    const { version } = (await attic.call({ from: 'little machine', change: {} })).data ?? {}
    expect(version).toBe(`little machine@${entryOf('little machine').own?.version}`)
    const same = await change({ drums: { kick: 'BD 04' } })
    expect(first(same, 2)).toEqual([
      expect.stringMatching(/^"little machine" is that already, so nothing was written: /),
      '- kick: "BD 04"',
    ])
  })
})

describe('an instrument that is there', () => {
  it('is told of by its name, as it was when it was made', async () => {
    const lines = (await attic.said({ from: 'attic machine@1' })).split('\n')
    expect(lines[0]).toBe(
      '"attic machine@1" is a kit of 5 drums out of 6 recordings, made here (attic machine@1, lib:…), and the newest is attic machine@2.',
    )
    expect(lines).toContain('- snare: "SD 1" and "SD 2" in turn')
    expect(lines).toContain(
      '- weak: kick, clap, closed hat and open hat have one recording each, so every stroke of them is the same. A list of recordings is taken in turn.',
    )
    expect(lines.at(-1)).toBe(
      '- a change to it: make_instrument with {"from":"attic machine@1","change":{"drums":{"snare":{"level":-2}}}}, which makes the snare 2 dB softer',
    )
    const newest = await attic.said({ from: 'Attic machine' })
    expect(newest).toMatch(
      /^"attic machine" is a kit .*\(attic machine@2, lib:…\), the newest version\.\n/,
    )
    const byId = await attic.said({ from: entryOf('attic machine@1').id })
    expect(byId.split('\n')[0]).toBe(lines[0])
  })
})

describe('a check of one that is there', () => {
  it('measures it anew, says which version it is of, and keeps nothing', async () => {
    const before = await filesOf(attic)
    const { text, data } = await attic.call({ from: 'attic machine@1', check: true })
    const lines = text.split('\n')
    expect(lines[0]).toBe(
      'attic machine@1 was checked anew, by what live-mix knows today, and nothing was kept: it is a kit of 5 drums out of 6 recordings.',
    )
    expect(lines).toContain('- snare: "SD 1" and "SD 2" in turn')
    expect(data).toEqual({ name: 'attic machine', checked: true })
    expect(await attic.said({ from: 'attic machine', check: true })).toMatch(
      /^attic machine@2 was checked anew, /,
    )
    expect(await filesOf(attic)).toEqual(before)
  })

  it('tells of a recording that is not where it was', async () => {
    await attic.call({ name: 'borrowed machine', drums: { kick: 'BD 04', cowbell: 'CB lent' } })
    const [at, elsewhere] = ['sounds/Machine/CB lent.wav', 'CB lent.wav'].map((path) =>
      join(attic.base, path),
    )
    await rename(at, elsewhere)
    const said = await attic.said({ from: 'borrowed machine', check: true })
    await rename(elsewhere, at)
    expect(said).toMatch(/^borrowed machine@1 was checked anew, /)
    expect(said).toContain('- it cannot be played now: ')
  })
})

describe('work that takes long', () => {
  it('goes on after the call was answered, and the same call again waits for it', async () => {
    const host = { ...attic.host, making: new Making(0) }
    const slow = await atticOf({ 'Takes/guitar take 3.wav': evening }, { making: host.making })
    try {
      const sent = { name: 'slow guitar', of: 'guitar take 3' }
      const first = await slow.call(sent)
      expect(first.text).toMatch(
        /^"slow guitar" is being made: \d+% is done, .*\. The same call again waits for it\.$/,
      )
      expect(first.failed).toBeUndefined()
      let last = first
      while (last.data && 'making' in last.data) last = await slow.call(sent)
      expect(last.text).toMatch(/^"slow guitar" is made: an instrument of 5 keys/)
      expect(await readdir(join(slow.base, 'home/instruments'))).toEqual(['slow guitar@1.sfz'])
    } finally {
      await slow.close()
    }
  })

  it('is told as it was made, whoever asks for it by then', async () => {
    const slow = await atticOf(RECORDINGS, { making: new Making(0) })
    try {
      const saidIn = async (sent: JsonObject): Promise<string[]> => {
        let last = await slow.call(sent)
        while (last.data && 'making' in last.data) last = await slow.call(sent)
        return plainly(last.text, slow.base).split('\n')
      }
      const [made] = await saidIn({ name: 'slow machine', drums: DRUMS })
      expect(made).toBe(
        '"slow machine" is made: a kit of 5 drums out of 6 recordings, which stay where they are (slow machine@1, lib:…).',
      )
      // Once this was made there is no clap any more, and the same call is no other change for that.
      const lines = await saidIn({ from: 'slow machine', change: { drums: { clap: null } } })
      expect(lines.slice(0, 2)).toEqual([
        '"slow machine" is changed: a kit of 4 drums out of 5 recordings, which stay where they are (slow machine@2, lib:…). What was made with slow machine@1 plays that as before.',
        '- changed: clap is taken away',
      ])
    } finally {
      await slow.close()
    }
  })

  it('has its number in the order in which it was asked for, whatever is done first', async () => {
    const slow = await atticOf(RECORDINGS, { making: new Making(0) })
    let open = (): void => undefined
    try {
      const gate = new Promise<void>((resolve) => (open = resolve))
      const read = slow.library.audio.bind(slow.library)
      const reading = vi.spyOn(slow.library, 'audio').mockImplementation(async (id) => {
        await gate
        return read(id)
      })
      const [first, second] = [DRUMS, { kick: 'BD 04' }].map((drums) => ({ name: 'slow', drums }))
      await slow.call(first)
      await vi.waitFor(() => expect(reading).toHaveBeenCalled(), 20_000)
      reading.mockRestore()
      const isRead = async (): Promise<void> =>
        expect((await slow.call(second)).text).toContain('1 of 1 recording measured')
      await vi.waitFor(isRead, 20_000)
      await new Promise((resolve) => setTimeout(resolve, 50))
      open()
      const versions: unknown[] = []
      for (const sent of [first, second]) {
        let last = await slow.call(sent)
        while (last.data && 'making' in last.data) last = await slow.call(sent)
        versions.push(last.data?.version)
      }
      expect(versions).toEqual(['slow@1', 'slow@2'])
    } finally {
      open()
      await slow.close()
    }
  })

  it('is a change to what comes of the others that are sent with it', async () => {
    await attic.call({ name: 'shared machine', drums: DRUMS })
    const changes: readonly JsonObject[] = [
      ...[{ clap: null }, { 'open hat': { level: -2 } }, { rim: 'CB lent' }],
      { kick: { level: 1 } },
    ]
    const heads = (
      await Promise.all(
        changes.map((drums) => attic.said({ from: 'shared machine', change: { drums } })),
      )
    ).map((text) => text.split('\n')[0])
    const were = heads.map((head) => {
      const [, is, was] =
        /is changed: .*machine@(\d), lib:…\)\. What was made with shared machine@(\d)/.exec(head) ??
        []
      return `${was} to ${is}`
    })
    expect(were.sort()).toEqual(['1 to 2', '2 to 3', '3 to 4', '4 to 5'])
    const lines = (await attic.said({ from: 'shared machine' })).split('\n')
    expect(lines.slice(0, 6)).toEqual([
      '"shared machine" is a kit of 5 drums out of 6 recordings, made here (shared machine@5, lib:…), the newest version.',
      '- kick: "BD 04" (level 1)',
      '- rim: "CB lent"',
      '- snare: "SD 1" and "SD 2" in turn',
      '- closed hat: "CH 1". It stops the open hat',
      '- open hat: "OH 1" (level -2)',
    ])
    // One that names its version is a change to that one, whatever comes of the others.
    const others: readonly JsonObject[] = [{ rim: null }, { kick: { level: 2 } }]
    const both = await Promise.all(
      others.map((drums) => attic.said({ from: 'shared machine@5', change: { drums } })),
    )
    expect(both[0]).toContain('- kick: "BD 04" (level 1)\n')
    expect(both[1]).toContain('- rim: "CB lent"\n')
    const was = both.map((text) => /^"shared machine" is changed(.*?):/.exec(text)?.[1])
    expect(was.sort()).toEqual(['', ' from shared machine@5'])
  })

  it('is one work for calls that say the same, and a version each for those that do not', async () => {
    const both = [DRUMS, DRUMS, { ...DRUMS, clap: 'SD 1' }]
    const names = (
      await Promise.all(both.map((drums) => attic.call({ name: 'busy machine', drums })))
    ).map(({ data }) => data?.version)
    expect(names[0]).toBe(names[1])
    expect([...new Set(names)].sort()).toEqual(['busy machine@1', 'busy machine@2'])
  })
})
