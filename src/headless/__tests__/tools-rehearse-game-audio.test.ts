// A bank and a script go in, and what comes out is kept as a version of the
// game: its sound, and what happened in it. What is held here is how it is
// kept, changed, baked and asked for again. What is heard in a rehearsal stands
// in `game-rehearse.test.ts`, and what is said of it in `report-game.test.ts`.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { readBank } from '../../game/bank'
import { type GameBank } from '../../game/types'
import { applyChange } from '../change'
import { readScript } from '../game/script'
import { type Jobs } from '../jobs'
import { changePiece } from '../piece'
import { bakeGameAudio } from '../tools/bake-game-audio'
import { type ToolHost } from '../tools/host'
import { makeSound } from '../tools/make-sound'
import { measureAudio } from '../tools/measure-audio'
import { Making } from '../tools/making'
import { rehearseGameAudio } from '../tools/rehearse-game-audio'
import { callTool } from '../tools/tool'
import { type KeptWork } from '../tools/works'
import { heldGames, KNOCK, soundIn, toneOf, UNPACKED, watched, withFiles } from './game-support'
import { untoldIn } from './guide-game'
import { STRICT } from './piece-support'
import { pieceOf, say } from './rejections-support'
import { readAssetsFromSource } from './support'
import { filed, hostOf, libraryOf } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** Five knocks in a second, of which a gap of 0.3 s lets through the first, the third and the fifth. */
const BANK: JsonObject = { title: 'Harbour', sounds: { knock: { sound: KNOCK, gap: 0.3 } } }
const SCRIPT: JsonObject[] = [{ at: 0, play: 'knock', every: 0.2, until: 1 }]

/** A host that a bank can be rehearsed on, and the calls to it. */
function rehearsing(over: Partial<ToolHost> = {}) {
  const host = hostOf(over)
  const call = (args: JsonObject) => callTool(rehearseGameAudio, args, host)
  /** What is answered to a call that nothing is wrong with. */
  const said = async (args: JsonObject): Promise<string> => {
    const { text, failed } = await call(args)
    if (failed) throw new Error(text)
    return text
  }
  const kept = async (name: string): Promise<KeptWork> => {
    const found = await host.works.open(name)
    if (!('work' in found)) throw new Error(`there is no ${name}`)
    return found.work
  }
  return { host, call, said, kept }
}

const firstLine = (text: string): string => text.split('\n')[0]

/** The line of an answer that says something of this. */
const lineOf = (text: string, what: string): string | undefined =>
  text.split('\n').find((line) => line.includes(what))

/** The change that an answer gives to put a problem right. */
const changeIn = (text: string): JsonObject =>
  JSON.parse(/^ *change: (\{.*\})$/m.exec(text)?.[1] ?? '{}') as JsonObject

describe('a rehearsal', () => {
  it('is kept by the title of its bank, with its sound, its picture and all it was made from', async () => {
    const { host, call, kept } = rehearsing()
    const asked = { bank: BANK, script: SCRIPT, seconds: 2, picture: true }
    const { text, data, pictures, failed } = await call(asked)
    expect(failed).toBeUndefined()
    expect(firstLine(text)).toBe('harbour@1 is made.')
    expect(text).toContain('knock | 3 | 2: too soon after the one before')
    // A change names a thing of the bank. A script is a list, and of a list nothing has a name.
    const whole = 'To change it, send all of it in "script" beside "from"'
    expect(lineOf(text, 'script: ')).toBe(`script: 1 cue. ${whole}.`)
    expect(data).toMatchObject({
      name: 'harbour@1',
      report: { game: { sounds: [{ name: 'knock', played: 3, dropped: { gap: 2 } }] } },
    })
    const { kind, document } = await kept('harbour@1')
    expect(kind).toBe('rehearsal')
    expect(document).toEqual({
      ...{ title: 'Harbour', bank: { format: 1, ...BANK }, script: SCRIPT, seconds: 2 },
    })
    const [audio] = await host.works.audio('harbour@1')
    expect(audio.channels.map(({ length }) => length / audio.sampleRate)).toEqual([2, 2])
    const picture = await host.works.picture('harbour@1')
    expect(pictures).toEqual([picture])
    expect([...(picture ?? []).slice(1, 4)]).toEqual([...'PNG'].map((each) => each.charCodeAt(0)))
  })

  it('is measured with a last line on what nobody looked at, all of it and a stretch', async () => {
    const { host, said, kept } = rehearsing()
    const sounds = { knock: { sound: KNOCK, gap: 0.3, placed: true } }
    const script = [{ at: 0, play: 'knock', every: 0.4, until: 1.6, x: [-6, 0] }]
    await said({ bank: { title: 'Harbour', sounds }, script, seconds: 2 })
    expect((await kept('harbour@1')).report.whole.width).not.toBeNull()
    const lastOf = async (args: JsonObject): Promise<string[]> => {
      const { text } = await callTool(measureAudio, args, host)
      expect(text).not.toMatch(/one_sided|gone_in_mono/)
      return text.split('\n').slice(-2)
    }
    const stretches: readonly JsonObject[] = [{}, { from: 0.3, to: 1.1 }]
    for (const stretch of stretches) {
      const [looked, asked] = await lastOf({ of: 'harbour@1', ...stretch })
      expect(looked).toBe('Nobody looked at its sound in mono.')
      expect(asked).toMatch(/^This was measured, and nobody has heard it\. /)
    }
    // The last of them stands in the middle, and one speaker takes nothing from that stretch.
    const [above] = await lastOf({ of: 'harbour@1', from: 1.6 })
    expect(above).not.toContain('Nobody looked at')
  })

  it('is changed in its bank, in its script, or in both', async () => {
    const { said, kept } = rehearsing()
    await said({ bank: BANK, script: SCRIPT, seconds: 2 })
    const closer = await said({ from: 'harbour@1', change: { sounds: { knock: { gap: null } } } })
    expect(firstLine(closer)).toBe('harbour@2 is made.')
    expect(closer).toContain('since harbour@1')
    expect(closer).toContain('knock 5 times where it was 3 times')
    const { bank } = (await kept('harbour@2')).document
    expect(bank).toEqual({ format: 1, title: 'Harbour', sounds: { knock: { sound: KNOCK } } })

    // How long it lasts goes with what is done in it.
    const once = [{ at: 0.5, play: 'knock' }]
    const other = await said({ from: 'harbour', script: once })
    expect(firstLine(other)).toBe('harbour@3 is made.')
    expect(lineOf(other, 'seconds')).toContain('is missing, so it is 6')
    expect((await kept('harbour@3')).document).toEqual({ title: 'Harbour', bank, script: once })

    const title = 'Harbour by night'
    const both = { from: 'harbour@1', change: { title }, script: once, seconds: 1 }
    expect(firstLine(await said(both))).toBe('harbour-by-night@1 is made.')
    expect((await kept('harbour-by-night')).document).toEqual({
      ...{ title, bank: { format: 1, ...BANK, title }, script: once, seconds: 1 },
    })
  })

  describe('of a piece that was made', () => {
    const THUD = { sound: './thud.wav' }
    const LAKE = {
      ...{ title: 'Lake', feel: STRICT, tempo: 240, form: 'a b' },
      parts: { thud: THUD, tock: THUD },
      sections: Object.fromEntries(
        ['a', 'b'].map((name) => [
          name,
          { bars: 1, play: { thud: 'x...............', tock: '....x...x...x...' } },
        ]),
      ),
    }
    /** A game whose hall has the music of that name, and what stands there in a version of it. */
    async function withLake(piece: string) {
      const its = rehearsing(withFiles({ [THUD.sound]: toneOf(0.2, 0.1) }))
      const { host, said, kept } = its
      await host.works.keep(
        {
          kind: 'piece',
          title: 'Lake',
          document: LAKE,
          report: { title: 'Lake', problems: [] } as never,
        },
        [],
      )
      const script = [{ at: 0, music: 'hall' }]
      await said({ bank: { title: 'Harbour', music: { hall: { piece } } }, script, seconds: 2 })
      const inHall = async (name: string): Promise<unknown> => {
        const { bank } = (await kept(name)).document
        return (bank as { music: { hall: { piece: unknown } } }).music.hall.piece
      }
      const to = (its: JsonObject, from = 'harbour'): JsonObject => ({
        ...{ from, change: { music: { hall: { piece: its } } } },
      })
      return { ...its, inHall, to }
    }
    const STANDS =
      'is lake@1 with this change. A rehearsal keeps all of it in the bank, so the next change there needs no "from"'

    it('takes a change beside its name, and the bank has the piece whole from then on', async () => {
      const { said, inHall, to } = await withLake('lake')
      expect(await inHall('harbour@1')).toBe('lake@1')
      const change = { form: 'b a', parts: { tock: null } }
      const text = await said(to({ from: 'lake@1', change }))
      expect(text).toContain(`music.hall.piece: ${STANDS}`)
      // What is taken away is gone, though the bank had nothing that it could be taken from.
      expect(await inHall('harbour@2')).toMatchObject({ form: 'b a', parts: { thud: THUD } })
      expect(await inHall('harbour@2')).not.toHaveProperty('parts.tock')

      const next = await said(to({ form: 'a' }))
      expect(next).not.toContain('with this change')
      expect(await inHall('harbour@3')).toMatchObject({ form: 'a', parts: { thud: THUD } })
      // One that begins at the piece again has nothing of what stood there.
      await said(to({ from: 'lake@1', change: { form: 'b' } }))
      expect(await inHall('harbour@4')).toMatchObject({ form: 'b', parts: LAKE.parts })
    })

    it('takes one laid on its name for one to that piece, and a whole piece for another one', async () => {
      const { said, inHall, to } = await withLake('lake@1')
      expect(await said(to({ parts: { tock: null } }))).toContain(`music.hall.piece: ${STANDS}`)
      expect(await inHall('harbour@2')).toMatchObject({ form: 'a b', parts: { thud: THUD } })
      expect(await inHall('harbour@2')).not.toHaveProperty('parts.tock')
      const sections = { a: { bars: 1, play: { drum: 'x...............' } } }
      const own = { tempo: 120, form: 'a', parts: { drum: THUD }, sections }
      const text = await said(to(own, 'harbour@1'))
      expect(text).not.toContain('with this change')
      expect(await inHall('harbour@3')).toMatchObject({ tempo: 120, parts: { drum: {} } })
      expect(await inHall('harbour@3')).not.toHaveProperty('parts.thud')
    })

    it('goes on from one that was refused, with all that stood in it', async () => {
      const { call, said, inHall, to } = await withLake('lake')
      const change = { form: 'a c', parts: { tock: null } }
      const { text, failed } = await call(to({ from: 'lake@1', change }))
      expect(failed).toBe(true)
      expect(text).toContain('music.hall.piece.form')
      await said(to({ form: 'b' }, 'harbour@draft'))
      expect(await inHall('harbour@2')).toMatchObject({ form: 'b', parts: { thud: THUD } })
      expect(await inHall('harbour@2')).not.toHaveProperty('parts.tock')
    })

    it.each<[string, JsonObject, JsonObject]>([
      // It is not there, and would be refused once more with the change that puts it right.
      ['a slip in a name', { parts: { tick: { level: -3 } } }, { parts: { tock: { level: -3 } } }],
      // It has nothing of the one that went, whose notes would be played by it.
      [
        'a part that went and comes again',
        { form: 'a c', parts: { tock: null } },
        { form: 'a', parts: { tock: THUD } },
      ],
    ])('goes on from one that was refused as make_music does: %s', async (_, first, next) => {
      const { call, said, inHall, to } = await withLake('lake')
      expect((await call(to({ from: 'lake@1', change: first }))).failed).toBe(true)
      await said(to(next, 'harbour@draft'))
      const refused = changePiece(LAKE, first).document
      const { form, sections } = changePiece(refused, next).document
      const { form: its, sections: own } = (await inHall('harbour@2')) as JsonObject
      expect([its, own]).toEqual([form, sections])
    })
  })

  it('has a stretch of its script heard, which holds until the whole is asked for', async () => {
    const { host, said, kept } = rehearsing()
    await said({ bank: BANK, script: SCRIPT, seconds: 4 })
    const stretch = [0.35, 0.9]
    const asked = { from: 'harbour@1', stretch }
    // Of the five knocks one comes in it, and one before it may still sound.
    expect(lineOf(await said({ ...asked, check: true }), 'asks for')).toBe(
      'Of its 4 s those from 0.35 to 0.9 are heard, and in them it asks for sounds.knock.',
    )
    const part = await said(asked)
    expect(firstLine(part)).toBe('harbour@2 is made.')
    expect(part).toContain('heard is the script from 0.35 to 0.9 s')
    // What is louder in it than in all of the script is so for what it leaves out.
    expect(part).not.toContain('since harbour@1')
    const beside = (name: string, what: string): string =>
      `\nIt is not set beside ${name}, which is ${what} of the script: a change shows beside a version of the same seconds.\n`
    expect(part).toContain(beside('harbour@1', 'all'))
    expect((await kept('harbour@2')).document).toMatchObject({ seconds: 4, stretch })
    const [audio] = await host.works.audio('harbour@2')
    expect(audio.channels[0].length / audio.sampleRate).toBeCloseTo(0.55, 4)

    const softer = { from: 'harbour@2', change: { sounds: { knock: { level: -6 } } } }
    const same = await said(softer)
    expect(same).toContain('since harbour@2')
    expect(same).not.toContain('It is not set beside')
    expect((await kept('harbour@3')).document).toMatchObject({ seconds: 4, stretch })
    const whole = await said({ from: 'harbour@2', stretch: [0] })
    // The softer knock of the third is not in it.
    expect(whole.split('\n').slice(0, 2)).toEqual([
      'This starts from version 2. The newest is version 3, and what was changed there is not in this one.',
      'harbour@4 is made.',
    ])
    expect(whole).toContain(beside('harbour@2', 'the seconds 0.35 to 0.9'))
    expect((await kept('harbour@4')).document).toEqual((await kept('harbour@1')).document)
  })

  it('is told with a change that can be sent as it is', async () => {
    const files = withFiles({ './wind.wav': toneOf(1, 0.3), './hello.wav': toneOf(1, 0.1) })
    const { call } = rehearsing(files)
    const bank = {
      title: 'Harbour',
      ambience: { night: { beds: { wind: { sound: './wind.wav' } } } },
      lines: { hello: { file: './hello.wav' } },
    }
    const script: JsonObject[] = [
      { at: 0, ambience: 'night' },
      { at: 1, say: 'hello' },
    ]
    const { text } = await call({ bank, script, seconds: 3 })
    expect(text).toContain('covered_line')
    const change = changeIn(text)
    expect(Object.keys(change)).toEqual(['mix'])
    const better = await call({ from: 'harbour@1', change })
    expect(firstLine(better.text)).toBe('harbour@2 is made.')
    expect(better.text).toContain('no problem found')
    expect(better.text).toContain('answered: covered_line "hello"')
  })

  it('is not made twice, unless what it plays was recorded anew', async () => {
    const files: Record<string, PlanarAudio> = {
      ...{ './hello.wav': toneOf(0.5, 0.1), './bye.wav': toneOf(0.5, 0.1) },
    }
    const { said } = rehearsing(withFiles(files))
    const bank = {
      title: 'Harbour',
      lines: { hello: { file: './hello.wav' }, bye: { file: './bye.wav' } },
    }
    const asked = { bank, script: [{ at: 0, say: 'hello' }], seconds: 1 }
    expect(firstLine(await said(asked))).toBe('harbour@1 is made.')
    const same = 'It is the same as harbour@1, so nothing was made.'
    expect(firstLine(await said(asked))).toBe(same)
    // Nobody says this one.
    files['./bye.wav'] = toneOf(0.7, 0.1)
    expect(firstLine(await said(asked))).toBe(same)
    files['./hello.wav'] = toneOf(0.7, 0.1)
    const anew = await said(asked)
    expect(firstLine(anew)).toBe('harbour@2 is made.')
    expect(lineOf(anew, 'since harbour@1')).toContain(
      '; a sound in it is another one under the same name, or is taken for something else; ',
    )
  })

  it('reads those of its lines that its script says, and no other', async () => {
    const files = withFiles({ './hello.wav': toneOf(0.5, 0.1), './bye.wav': toneOf(0.4, 0.1) })
    const opened: string[] = []
    const openFile: ToolHost['openFile'] = (place, run) => {
      opened.push(place)
      return files.openFile(place, run)
    }
    const { call, said, kept } = rehearsing({ ...files, openFile })
    const names = ['hello', 'bye', 'lost']
    const lines = Object.fromEntries(names.map((name) => [name, { file: `./${name}.wav` }]))
    const sent = { bank: { ...BANK, lines }, seconds: 2 }
    const text = await said({ ...sent, script: [{ at: 0, say: 'hello' }] })
    expect(new Set(opened)).toEqual(new Set(['./hello.wav']))
    expect(lineOf(text, 'never asked for')).toContain('lines.bye and lines.lost')
    expect((await kept('harbour@1')).document).toMatchObject({ bank: { lines } })
    // Where the script cannot be read, none of them is.
    opened.length = 0
    expect((await call({ ...sent, script: [{ at: 0, say: 'helo' }] })).failed).toBe(true)
    expect(opened).toEqual([])
    // One that is not there is told where it is said.
    const lost = await said({ ...sent, script: [{ at: 0, say: 'lost' }] })
    expect(lost).toContain('There is no file "./lost.wav"')
  })

  it('says whose the recordings in it are', async () => {
    const door = filed('doors/Old door.wav', toneOf(0.2, 0.1))
    const library = { ...libraryOf({ '/mine': [door] }), credit: () => 'Doors by Ada, CC BY 4.0' }
    const { said } = rehearsing({ library })
    const bank = { title: 'Harbour', sounds: { door: { sound: door.found.id } } }
    const text = await said({ bank, script: [{ at: 0, play: 'door' }], seconds: 1 })
    expect(lineOf(text, 'Doors by Ada, CC BY 4.0')).toContain('wherever it is heard')
  })

  it('is baked by its name, from the versions of all that was heard in it', async () => {
    const { games, files } = heldGames(UNPACKED)
    const { host, said } = rehearsing({
      games,
      ...withFiles({ '/voices/hello.wav': toneOf(0.5, 0.1) }),
    })
    await callTool(makeSound, { sound: KNOCK }, host)
    const bank = {
      title: 'Harbour',
      sounds: { knock: { sound: 'knock' } },
      lines: { hello: { file: 'hello.wav' } },
    }
    const script = [{ at: 0, play: 'knock', say: 'hello' }]
    const first = await said({ bank, script, seconds: 1, folder: '/voices' })
    expect(lineOf(first, 'sounds.knock.sound')).toContain('"knock" is knock@1')
    // It rings ten times as long from now on.
    await callTool(makeSound, { from: 'knock', change: { layers: { wood: { ring: 1 } } } }, host)
    const later = await said({ from: 'harbour@1', change: { sounds: { knock: { level: -3 } } } })
    expect(lineOf(later, 'sounds.knock.sound')).toContain('knock@2 is newer')

    const { text, failed } = await callTool(bakeGameAudio, { from: 'harbour@2' }, host)
    expect(failed, text).toBeUndefined()
    const [before] = await host.works.audio('knock@1')
    const { channels } = soundIn(files.get('harbour/sounds/knock.wav'))
    expect(channels[0]).toHaveLength(before.channels[0].length)
    // The folder of the lines is known from the rehearsal.
    expect([...files.keys()].filter((file) => file.startsWith('harbour/lines/'))).toHaveLength(1)
  })
})

describe('what was rejected and is in the bank of a rehearsal all the same', () => {
  it('is told above everything else, each at its place in the bank', async () => {
    const { host, said } = rehearsing()
    await say(host, { reject: ['footstep-gravel', 'felt-piano'], said: 'not again' })
    const piece = pieceOf({ keys: { sound: 'felt-piano' } })
    const bank: JsonObject = {
      ...BANK,
      sounds: { knock: { sound: KNOCK }, step: { sound: 'footstep-gravel' } },
      ambience: { quay: { beds: { walkers: { sound: 'footstep-gravel' } } } },
      music: { tune: { piece } },
      stings: { won: { piece }, lost: { sound: 'footstep-gravel' } },
    }
    const text = await said({ bank, script: SCRIPT, seconds: 1, check: true })
    const lines = text.split('\n')
    const from = lines.findIndex((line) => line.startsWith('They asked never to hear these again'))
    const its = lines.slice(from + 1, from + 6)
    expect(its.map((line) => line.split(' ').slice(0, 3).join(' '))).toEqual([
      '- sounds.step.sound: footstep-gravel',
      '- ambience.quay.beds.walkers.sound: footstep-gravel',
      '- stings.lost.sound: footstep-gravel',
      '- music.tune.piece.parts.keys.sound: felt-piano',
      '- stings.won.piece.parts.keys.sound: felt-piano',
    ])
    expect(its.every((line) => line.endsWith(' was rejected ("not again")'))).toBe(true)
  })
})

describe('a rehearsal with mistakes', () => {
  it('is told all of them at once, with nothing made, and put right by a change', async () => {
    const { workers, jobs } = watched()
    const { call, said } = rehearsing({ workers })
    const { text, failed } = await call({
      bank: {
        title: 'Harbour',
        sounds: { step: { sound: 'footstep-gravl' }, door: { sound: KNOCK } },
        stings: { won: {} },
      },
      script: [
        { at: 0, play: 'dor' },
        { at: 1, sting: 'won' },
        { at: 2, music: 'village' },
      ],
    })
    expect(failed).toBe(true)
    expect(firstLine(text)).toBe('Nothing was made: 4 things are wrong.')
    expect(lineOf(text, 'sounds.step.sound')).toContain('footstep-gravel')
    expect(lineOf(text, 'script[0].play')).toContain('door')
    expect(lineOf(text, 'script[2].music')).toContain('there is no music "village"')
    // There is such a sting. It is the bank that has a mistake in it.
    expect(lineOf(text, 'stings.won')).toBeDefined()
    expect(text).not.toContain('script[1]')
    expect(jobs).toEqual([])
    expect(text).toContain('It is kept as harbour@draft.')
    expect(lineOf(text, 'script: 3 cues')).toContain('send all of it')

    const right = await said({
      from: 'harbour@draft',
      change: { sounds: { step: { sound: KNOCK } }, stings: null },
      script: [{ at: 0, play: 'door' }],
      seconds: 1,
    })
    expect(firstLine(right)).toBe('harbour@1 is made.')
  })

  it('is told to send anew what no change reaches, where the mistake is in that', async () => {
    const { call } = rehearsing()
    const next = async (args: JsonObject) =>
      (await call(args)).text.split('Send only what puts ').at(-1)
    const script = [{ at: 0, play: 'knok' }]
    expect(await next({ bank: BANK, script })).toBe(
      'it right: {"from": "harbour@draft", "script": […]}',
    )
    expect(await next({ from: 'harbour@draft', script: SCRIPT, seconds: 0 })).toBe(
      'it right: {"from": "harbour@draft", "seconds": …}',
    )
    const orNull = 'it right, and null for a field that should not be there: '
    const change = { sounds: { knock: { levl: -3 } } }
    expect(await next({ from: 'harbour@draft', change, script, seconds: 1 })).toBe(
      `${orNull}{"from": "harbour@draft", "change": {…}, "script": […]}`,
    )
    expect(await next({ from: 'harbour@draft', script: SCRIPT })).toBe(
      `${orNull}{"from": "harbour@draft", "change": {…}}`,
    )
    // One that stands in the bank goes from there with a change alone.
    expect(await next({ bank: { ...BANK, script: SCRIPT } })).toBe(
      `${orNull}{"from": "harbour@draft", "change": {…}, "script": […]}`,
    )
    // A stretch that begins where the script is over.
    expect(await next({ bank: BANK, script: SCRIPT, seconds: 1, stretch: [9] })).toBe(
      'it right: {"from": "harbour@draft", "stretch": […]}',
    )
  })

  it('is told how a line is sent whose file is somewhere else on the disk', async () => {
    const { call, said } = rehearsing(withFiles({ '/voices/hello.wav': toneOf(0.5, 0.1) }))
    const bank = { title: 'Harbour', lines: { hello: { file: '/voices/hello.wav' } } }
    const { text } = await call({ bank, script: [{ at: 0, say: 'hello' }], seconds: 1 })
    expect(lineOf(text, 'lines.hello.file')).toContain('"folder"')
    const change = { lines: { hello: { file: 'hello.wav' } } }
    const right = await said({ from: 'harbour@draft', folder: '/voices', change })
    expect(firstLine(right)).toBe('harbour@1 is made.')
  })

  it('has no name without a title, and nothing to do without a script', async () => {
    const { call } = rehearsing()
    const { text, failed } = await call({ bank: { sounds: { knock: { sound: KNOCK } } } })
    expect(failed).toBe(true)
    expect(lineOf(text, '- title: ')).toContain('is missing')
    expect(lineOf(text, '- script: ')).toContain('is missing')
  })
})

describe('what was sent in another place or form than it is told', () => {
  it('is a script in the bank, or a bank in the change, and is told where it belongs', async () => {
    const { call } = rehearsing()
    const inside = await call({ bank: { ...BANK, script: SCRIPT } })
    expect(inside.failed).toBe(true)
    expect(lineOf(inside.text, '- script: there is no "script" here')).toContain('sounds')
    expect(inside.text).toContain('- script: is missing')
    expect(inside.text).toContain('in "script" beside "from"')
    await call({ bank: BANK, script: SCRIPT })
    const change = { bank: { sounds: { knock: { gap: 0 } } } }
    const changed = await call({ from: 'harbour@1', change })
    expect(changed.failed).toBe(true)
    expect(lineOf(changed.text, '- bank: there is no "bank" here')).toContain('sounds')
  })

  it('is a script that some clients send as a text', async () => {
    const { host } = rehearsing()
    const args = { bank: JSON.stringify(BANK), script: JSON.stringify(SCRIPT), seconds: 1 }
    const { text } = await callTool(rehearseGameAudio, args, host)
    expect(firstLine(text)).toBe('harbour@1 is made.')
  })
})

describe('a rehearsal that is only checked', () => {
  it('is told what it asks for and what it leaves out, and is then made by its name', async () => {
    const { workers, jobs } = watched()
    const { said } = rehearsing({ workers, ...withFiles({}) })
    const bank = {
      title: 'Harbour',
      dials: { danger: 0 },
      sounds: { knock: { sound: KNOCK }, owl: { sound: KNOCK } },
      lines: { hello: { file: './hello.wav' } },
    }
    const script = [{ at: 0, play: 'knock', say: 'hello' }]
    const text = await said({ bank, script, seconds: 12, check: true })
    expect(lineOf(text, '12 s')).toMatch(/sounds\.knock and lines\.hello/)
    expect(lineOf(text, 'never asked for')).toMatch(/sounds\.owl and dials\.danger/)
    expect(lineOf(text, 'There is no file "./hello.wav"')).toContain('lines.hello')
    expect(jobs).toEqual([])
    const made = await said({ from: 'harbour@draft', script, seconds: 1 })
    expect(firstLine(made)).toBe('harbour@1 is made.')
  })

  it('is told what goes on and has an end, in the words that the rehearsal has for it', async () => {
    const { said } = rehearsing()
    const around = { ...KNOCK, loop: true, seconds: 0.5 }
    const bank = {
      title: 'Harbour',
      sounds: { drill: { sound: KNOCK, held: true }, saw: { sound: KNOCK, held: true } },
      ambience: { quay: { beds: { hum: { sound: 'footstep-gravel' }, air: { sound: around } } } },
    }
    const script = [{ at: 0, hold: 'drill', until: 1, ambience: 'quay' }]
    const endsIn = (text: string) =>
      text.split('\n').filter((line) => line.includes('does not go round'))
    const checked = endsIn(await said({ bank, script, seconds: 1, check: true }))
    // What nothing asks for is not made, and is not told of either.
    expect(checked).toEqual([
      expect.stringContaining('sounds.drill: It is held and'),
      expect.stringContaining('ambience.quay.beds.hum: It is a bed and'),
    ])
    const made = endsIn(await said({ from: 'harbour@draft', script, seconds: 1 })).join('\n')
    for (const line of checked) expect(made).toContain(line.replace(/^- /, ''))
  })
})

describe('the notes of the music in its bank', () => {
  const bank = (voice: string): JsonObject => ({
    title: 'Harbour',
    music: {
      quay: {
        piece: {
          ...{ key: 'D minor', tempo: 120, feel: STRICT },
          parts: { keys: { sound: 'tine-piano' }, voice: { sound: 'flute' } },
          sections: {
            A: { bars: 1, chords: 'Dm', play: { keys: '[D4 F4 A4]:4', voice } },
          },
        },
      },
    },
  })
  const RUBS = 'music.quay: "voice" rubs with "keys": Eb4 beside D4, a half step apart, for 3 beats'

  it('are told of once where they do not go together, before it is made and after it', async () => {
    const { said } = rehearsing()
    const cues = { script: [{ at: 0, music: 'quay' }], seconds: 3 }
    const looked = await said({ bank: bank('Eb4:3 r:1'), ...cues, check: true })
    expect(looked).toContain(
      'It can be made, but 2 things are to be put right in its bank. It was only checked, and nothing was made.',
    )
    const made = await said({ from: 'harbour@draft', ...cues })
    for (const text of [looked, made]) {
      expect(lineOf(text, '1. ')).toContain(RUBS)
      expect(text.split(' rubs with ')).toHaveLength(2)
    }
    const right = await said({ bank: bank('F4:3 r:1'), ...cues, check: true })
    expect(right).toContain('It can be made, but one thing is to be put right in its bank.')
    expect(right).not.toContain('rubs')
  })
})

describe('what is told of a script', () => {
  const bankIn = (value: unknown): GameBank => {
    const { value: bank, issues } = readBank(value)
    expect(issues).toEqual([])
    if (!bank) throw new Error('there is no bank')
    return bank
  }

  it('is, in the tool, an example that is right, and a change to it', () => {
    const [whole, next] = rehearseGameAudio.description
      .split('\n')
      .filter((line) => line.startsWith('{'))
      .map((line) => JSON.parse(line) as JsonObject)
    const { bank, script } = whole
    expect(
      readScript({ script }, bankIn(bank)).issues.filter(({ kind }) => kind === 'wrong'),
    ).toEqual([])
    bankIn(applyChange(bank, next.change))
  })

  it('is, in the guide, every word that a cue can have', () => {
    const bank = bankIn({ sounds: { step: { sound: 'a' } } })
    const { issues } = readScript(
      { script: [{ at: 0, play: 'step', nonsense: 1 }], seconds: 3 },
      bank,
    )
    expect(issues).toHaveLength(1)
    expect(issues[0].message).toContain('where at, ')
    expect(untoldIn(['game-script'], issues)).toEqual([])
  })
})

describe('a call of the tool', () => {
  it('waits for what takes longer than a call, and ends it', async () => {
    let letGo = (): void => undefined
    const held = new Promise<void>((resolve) => {
      letGo = resolve
    })
    const { workers } = watched()
    const slow: ToolHost['workers'] = {
      width: 1,
      run: (name, input, run) => {
        const done = held.then((): Promise<unknown> => workers.run(name, input, run))
        return done as ReturnType<Jobs[typeof name]>
      },
    }
    const { call } = rehearsing({ workers: slow, making: new Making(0) })
    const asked = { bank: BANK, script: SCRIPT, seconds: 1 }
    const { text, failed } = await call(asked)
    expect(failed).toBeUndefined()
    expect(text).toContain('harbour is being made')
    expect(text).toContain('rehearse_game_audio again with {"from":"harbour@draft"}')
    expect((await call({ from: 'harbour', stop: true })).text).toContain('was ended')
    expect((await call({ from: 'harbour', stop: true })).failed).toBe(true)
    await call(asked)
    letGo()
    await vi.waitFor(
      async () => {
        expect(firstLine((await call({ from: 'harbour' })).text)).toBe('harbour@1 is made.')
      },
      { timeout: 20_000 },
    )
  })

  it('says one thing to do', async () => {
    const { call } = rehearsing()
    const alone = await call({ script: SCRIPT })
    expect([alone.failed, alone.text]).toEqual([
      true,
      expect.stringMatching(/"bank".*"from"/) as string,
    ])
    const both = await call({ from: 'harbour', bank: BANK, script: SCRIPT, change: {} })
    expect([both.failed, both.text]).toEqual([
      true,
      expect.stringContaining('one of the two') as string,
    ])
    expect((await call({})).failed).toBe(true)
  })
})
