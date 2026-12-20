// What is said of a bake. Whoever asked for it hears nothing and opens no
// file, so the answer has to tell what the game gets, what it costs a player,
// what is not as it was written, and whom the recordings in it belong to.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { NODE_DEVICES } from '../../core/devices'
import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { describeStockWasmDevice } from '../../dsp'
import { setAssetReader } from '../../dsp/assets'
import { readBank } from '../../game/bank'
import { isMap } from '../../game/bank-reader'
import { BUDGET } from '../../game/loader'
import { type Bake } from '../game/bake'
import { WAV } from '../game/pack'
import { type KeptThing } from '../game/record'
import { type Thing } from '../game/thing'
import { type Jobs } from '../jobs'
import { type Report } from '../report'
import { sizeSaid } from '../say'
import { applyChange } from '../change'
import { bakeGameAudio } from '../tools/bake-game-audio'
import { GUIDE_PAGES } from '../tools/guide/pages.gen'
import { type ToolHost } from '../tools/host'
import { Making } from '../tools/making'
import { rehearseGameAudio } from '../tools/rehearse-game-audio'
import { bakeText } from '../tools/say-bake'
import { callTool } from '../tools/tool'
import { heldGames, KNOCK, soundIn, toneOf, UNPACKED, watched, withFiles } from './game-support'
import { untoldIn } from './guide-game'
import { STRICT } from './piece-support'
import { pieceOf, say } from './rejections-support'
import { readAssetsFromSource } from './support'
import { filed, hostOf, libraryOf } from './tools-support'
import { workOf } from './works-cases'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const AROUND: JsonObject = { ...KNOCK, loop: true, seconds: 0.3 }

/** A host that a bank can be baked on, and the calls to it. */
function baking(over: Partial<ToolHost> = {}) {
  const held = heldGames(UNPACKED)
  const host = hostOf({ games: held.games, ...over })
  const call = (args: JsonObject) => callTool(bakeGameAudio, args, host)
  /** Bakes a bank called Harbour, and answers with what was said. */
  const said = async (bank: JsonObject, more: JsonObject = {}): Promise<string> => {
    const { text, failed } = await call({ bank: { title: 'Harbour', ...bank }, ...more })
    if (failed) throw new Error(text)
    return text
  }
  return { ...held, host, call, said }
}

/** Workers that a test holds back, and lets go again. */
function heldBack() {
  const { workers } = watched()
  let [held, letGo] = [Promise.resolve(), (): void => undefined]
  const run: ToolHost['workers']['run'] = (name, input, its) => {
    const done = held.then((): Promise<unknown> => workers.run(name, input, its))
    return done as ReturnType<Jobs[typeof name]>
  }
  const hold = (): void => void (held = new Promise((resolve) => (letGo = resolve)))
  return { workers: { width: 1, run }, hold, letGo: () => letGo() }
}

/** Waits until what was begun under a name is over, without hearing of it. */
const overWith = (name: string, making: Making): Promise<void> =>
  vi.waitFor(() => expect(making.isGoingOn(name)).toBe(false), { timeout: 20_000 })

/** The line of an answer that says something of this. */
const lineOf = (text: string, what: string): string | undefined =>
  text.split('\n').find((line) => line.includes(what))

/** What is worth a look in one thing of a bank: what stands under it is for the person. */
const lookAt = (text: string, path: string): string | undefined =>
  text
    .split('\nFor the person')[0]
    .split('\n')
    .find((line) => line.startsWith(`- ${path}: `))

/** A short tone as loud as this, which is let out at its end. */
function quieter(gain: number): PlanarAudio {
  const audio = toneOf(0.2, gain)
  const [samples] = audio.channels
  const fade = 480
  for (let i = 1; i <= fade; i += 1) samples[samples.length - i] *= (i - 1) / fade
  return audio
}

describe('what is said of a bake', () => {
  it('is where it is, what was made of it, and what it costs a player', async () => {
    const { files, call } = baking()
    const bank = {
      title: 'Harbour',
      sounds: { door: { sound: KNOCK }, step: { sound: { ...KNOCK, variations: 3 } } },
      ambience: { night: { beds: { wind: { sound: AROUND } } } },
    }
    const { text, data } = await call({ bank })
    expect(text.split('\n')[0]).toBe('harbour is baked: 3 things were made.')
    expect(text).toContain('/games/harbour/bank.json')
    const sounds = [...files].filter(([name]) => !/\.(json|md)$/.test(name))
    const bytes = sounds.reduce((sum, [, content]) => sum + content.length, 0)
    // What is around the wind is cut off once it is decoded, and a game does not hold it.
    const around = 2 * 4800
    const decoded = sounds.reduce((sum, [name, content]) => {
      const { channels } = soundIn(content)
      const frames = channels[0].length - (name.includes('wind') ? around : 0)
      return sum + 4 * frames * channels.length
    }, 0)
    expect(data).toMatchObject({
      ...{ name: 'harbour', folder: '/games/harbour', bank: '/games/harbour/bank.json' },
      ...{ made: ['sounds.door', 'sounds.step', 'ambience.night.beds.wind'], stood: [] },
      ...{ bytes, decoded, unused: [], missing: [] },
    })
    const cost = lineOf(text, 'A player fetches') ?? ''
    expect(cost).toMatch(
      /in 5 files: \d+ KB of beds and \d+ KB of sounds\. The largest: ambience\.night\.beds\.wind \(\d+ KB\), sounds\.step/,
    )
    // The wind is packed no less, and the step has three sounds: what is large to fetch need not be so in memory.
    expect(lineOf(text, 'Once it is decoded')).toMatch(/that is \d+ KB\. The largest: sounds\.step/)
    const again = await call({ bank })
    expect(again.text.split('\n')[0]).toContain('nothing was changed')
    // A bank that is sent by itself is the same one.
    const alone = await call(bank)
    expect(alone.text.split('\n')[0]).toContain('nothing was changed')
    expect(lookAt(alone.text, 'bank')).toContain('was sent by itself')
  })

  it('has each recording that is somebody else’s, with what its licence asks for', async () => {
    const door = filed('doors/Old door.wav', quieter(0.1))
    const gate = filed('doors/Gate.wav', quieter(0.2))
    const rain = filed('rain/Rain.wav', toneOf(0.3, 0.1))
    const library = {
      ...libraryOf({ '/mine': [door, gate, rain] }),
      credit: (id: string) => (id === rain.found.id ? undefined : 'Doors by Ada, CC BY 4.0'),
    }
    const { said } = baking({ library })
    const text = await said({
      sounds: {
        door: { sound: door.found.id },
        slam: {
          sound: { title: 'Slam', layers: { it: { kind: 'recorded', sound: door.found.id } } },
        },
        gate: { sound: gate.found.id },
        rain: { sound: rain.found.id },
        knock: { sound: KNOCK },
      },
    })
    // What is asked for is told once, with all that it is asked for.
    const credited = text.split('\n').filter((line) => line.includes('Doors by Ada, CC BY 4.0'))
    expect(credited).toHaveLength(1)
    for (const word of ['"Old door"', 'sounds.door', 'sounds.slam', '"Gate"', 'sounds.gate']) {
      expect(credited[0]).toContain(word)
    }
    expect(credited[0]).not.toContain('sounds.knock')
    expect(lineOf(text, '"Rain"')).toContain('sounds.rain')
    // A file that was made here and then added is a file like any other.
    expect(lineOf(text, '"Rain"')).toContain('nothing is known')
    expect(lineOf(text, '"Rain"')).toContain('nor whether it was made here')
    expect(text).toContain('allowed')
    const own = await said({ sounds: { knock: { sound: KNOCK } } })
    expect(own).not.toContain('allowed')
  })

  it('is that a game does not hold all of it at once, where it is more than a game holds', () => {
    /** What is said of a bed that is so many bytes once it is decoded. */
    const saidOf = (decoded: number): string => {
      const thing: Thing = {
        ...{ path: 'ambience.night.beds.sea', kind: 'bed', names: ['night', 'sea'] },
        ...{ goesOn: true, content: null, uses: [] },
        make: () => Promise.reject(new Error('It is made already.')),
      }
      const kept: KeptThing = {
        ...{ at: 'ambience/night/sea', made: '', baked: {}, said: [], loudest: null },
        sizes: { 'ambience/night/sea.webm': [2048, decoded] },
      }
      const its: Bake = {
        ...{ folder: '/games/harbour', bank: { format: 1 }, isNewBank: true, unused: [] },
        ...{ packing: WAV, there: 0, things: [{ thing, kept, isNew: true, said: [] }] },
      }
      return bakeText('harbour', its, { issues: [], missing: new Map() })
    }
    expect(lineOf(saidOf(BUDGET), 'A player fetches')).toMatch(/ 2 KB in 1 file\. The largest: /)
    expect(lineOf(saidOf(BUDGET), 'Once it is decoded')).toContain('that is 96.0 MB.')
    expect(saidOf(BUDGET)).not.toContain('at a time')
    const more = lineOf(saidOf(BUDGET + 1), 'Once it is decoded')
    expect(more).toContain('A game holds 96.0 MB of that at a time')
    // What a game can do about it, and what it need not fear.
    expect(more).toContain('"budgetBytes"')
    expect(more).toContain('never of what plays')
  })

  it('is what each dial turns, and that none of them changes the piece of music', () => {
    /** What is said of the dials of a bank that has all of this in it. */
    const saidOf = (its: JsonObject): string | undefined => {
      const { value, issues } = readBank({ title: 'Harbour', ...its })
      expect(issues).toEqual([])
      if (!value) throw new Error('It is a bank.')
      const made: Bake = {
        ...{ folder: '/games/harbour', bank: value, isNewBank: true, unused: [] },
        ...{ packing: WAV, there: 0, things: [] },
      }
      return lineOf(bakeText('harbour', made, { issues: [], missing: new Map() }), 'dials: ')
    }
    const calm = { piece: 'calm', layers: { drums: { parts: ['kick'], when: { danger: 0.5 } } } }
    const chase = { piece: 'chase' }
    const beds = { shower: { sound: 'rain-steady', dial: 'rain' } }
    const gull = { every: [15, 60], when: { rain: [0, 0.3] } }
    const its = {
      dials: { danger: 0, rain: 0, late: 0 },
      sounds: { gull: { sound: 'gulls' } },
      ambience: { quay: { beds, now_and_then: { gull } } },
    }
    expect(saidOf({ ...its, music: { calm, chase } })).toBe(
      'dials: "danger" turns music.calm.layers.drums. "rain" turns ambience.quay.beds.shower and ambience.quay.now_and_then.gull. "late" turns nothing. No dial changes which piece of music plays: the game asks for each by its name, as in audio.music("calm").',
    )
    // With one piece nobody thinks so, and with no dial there is nothing to say.
    expect(saidOf({ ...its, music: { calm } })).toMatch(/"late" turns nothing\.$/)
    expect(saidOf({ music: { chase } })).toBeUndefined()
  })

  it('has every file that is not used any more by its name, for whoever takes them away', async () => {
    const { said } = baking()
    const steps = (variations: number): JsonObject => ({
      sounds: { step: { sound: KNOCK, variations } },
    })
    expect(await said(steps(32))).not.toContain('not used any more')
    const line = lineOf(await said(steps(1)), 'not used any more') ?? ''
    for (let n = 2; n <= 32; n += 1) expect(line).toContain(`sounds/step_${n}.wav`)
    expect(line).toContain('Take them away before the folder goes out')
  })

  it('has how many of those went, and what they weighed, where they were to be taken away', async () => {
    const { said, files } = baking()
    const steps = (variations: number): JsonObject => ({
      sounds: { step: { sound: KNOCK, variations } },
    })
    await said(steps(3))
    const weighed = (): number =>
      [...files].reduce((sum, [name, { length }]) => sum + (name.endsWith('.wav') ? length : 0), 0)
    const before = weighed()
    const text = await said(steps(1), { tidy: true })
    expect(lineOf(text, 'taken away')).toBe(
      `taken away: 2 files of earlier bakes that this bank does not name, ${sizeSaid(before - weighed())} in all.`,
    )
    expect(text).not.toContain('not used any more')
    expect(await said(steps(1), { tidy: true })).toContain(
      'taken away: nothing, since every file that a bake wrote here is named by this bank.',
    )
  })

  it('is that there was nothing to make, where a bank has nothing of which a file is made', async () => {
    // Nothing packs sound here, which is of no matter where there is none.
    const { said } = baking({ ...withFiles({}), games: heldGames().games })
    const banks: [others: JsonObject, why: string][] = [
      [{}, 'there is nothing in it to make'],
      // Here there is, once somebody has spoken it.
      [{ lines: { hello: { file: './hello.wav' } } }, 'there is no recording of its lines'],
    ]
    for (const [others, why] of banks) {
      const text = await said({ rooms: { hall: { space: 'hall' } }, ...others })
      expect(text.split('\n')[0]).toContain(why)
      expect(text).not.toContain('stood there already')
      expect(text).not.toContain('A player fetches')
      expect(text).not.toContain('WAV')
    }
  })

  it('has what was left out of music before what came of that', async () => {
    const piece = {
      ...{ feel: STRICT, tempo: 240, form: 'a', parts: { bell: 'fm-glass' } },
      // It is struck while the piece is still coming in.
      sections: { a: { bars: 2, play: { bell: 'C5:1 r:3 | r:4' } } },
      mix: { fadeIn: 6 },
    }
    const text = await baking().said({ music: { village: { piece } } })
    expect(lookAt(text, 'music.village')).toMatch(
      /comes in over 6 beats.* left out\. Its mix came out [\d.]+ dB louder for that/,
    )
  })

  it('tells of WAV files where something else was asked for, and why', async () => {
    const { files, said } = baking({ games: heldGames().games })
    const bank = { ambience: { night: { beds: { wind: { sound: AROUND } } } } }
    const why = lineOf(await said(bank), 'WAV') ?? ''
    expect(why).toContain('Nothing here packs sound.')
    // A short effect is a WAV file in any case, so it is not all of it that is larger for that.
    expect(why).toMatch(/Music, beds, stings, lines and long effects .* eight times/)
    expect(files.size).toBe(0)
    expect(await baking().said(bank)).not.toContain('WAV')
    expect(await baking().said(bank, { format: 'wav' })).not.toContain('WAV')
  })

  it('tells of none where nothing in the bank would be packed: that is effects of a few seconds', async () => {
    const files = withFiles({ './five.wav': toneOf(5, 0.1), './more.wav': toneOf(5.1, 0.1) })
    for (const [file, isLong] of [
      ['./five.wav', false],
      ['./more.wav', true],
    ] as const) {
      const sounds = { door: { sound: file }, knock: { sound: KNOCK } }
      const plain = await baking({ ...files, games: heldGames().games }).said({ sounds })
      expect(plain.includes('Nothing here packs sound.'), file).toBe(isLong)
      // It is so by what is packed where something does that.
      const { files: written, said } = baking(files)
      await said({ sounds })
      const packed = [...written.keys()].filter((name) => name.endsWith('.webm'))
      expect(packed.length > 0, file).toBe(isLong)
    }
  })
})

describe('what is said of music that a game plays note by note', () => {
  const piece = {
    ...{ feel: STRICT, tempo: 240, form: 'a', parts: { bell: 'fm-glass', low: 'string-bass' } },
    sections: { a: { bars: 1, play: { bell: 'C5:4', low: 'C2:4' } } },
  }

  it('is no word on what it takes to fetch, nor on how that is packed: it has no file', async () => {
    const { said } = baking({ games: heldGames().games })
    const text = await said({ music: { village: { piece, live: true } } })
    expect(text.split('\n')[0]).toContain('1 thing was made')
    expect(text).not.toMatch(/fetches|WAV/)
  })

  it('is what the game hands in for that, and where it finds it', async () => {
    const text = await baking().said({ music: { village: { piece, live: true } } })
    const line = lineOf(text, 'music.village is played live') ?? ''
    const [, ids = ''] = /which finds (.+) by their ids/.exec(line) ?? []
    const found = ids
      .split(/, | and /)
      .map((id) => describeStockWasmDevice(id) ?? NODE_DEVICES.find((each) => each.id === id))
    expect(found.length).toBeGreaterThan(1)
    expect(found).not.toContain(undefined)
    // The code below has it whole, and nothing is found under a part of a name.
    expect([...text.matchAll(/^import .+ from '(.+)'$/gm)].map(([, from]) => from)).toEqual([
      '@kieranklaassen/live-mix/game',
      '@kieranklaassen/live-mix',
      '@kieranklaassen/live-mix/dsp',
    ])
    expect(text).toContain('\nconst device = (id) => ')
    expect(text).toContain('createGameAudio({ bank, base, device })')
  })
})

describe('what is said of the code that plays it', () => {
  it('is the page of the guide that has it', async () => {
    const text = await baking().said({ sounds: { knock: { sound: KNOCK } } })
    const [, topic] =
      /music_guide under "([\w-]+)"/.exec(lineOf(text, 'createGameAudio') ?? '') ?? []
    const page = GUIDE_PAGES.find((each) => each.topic === topic)
    expect(page?.text).toContain('createGameAudio({ bank, base })')
  })
})

describe('what is said of music that the code of the game plays', () => {
  it('is that the game hands in what plays it, by the names that the bank has for that', async () => {
    const music = { village: { player: 'radio' }, chase: { player: 'band' } }
    const text = await baking().said({ music })
    expect(lineOf(text, 'createGameAudio')).toContain(
      'music.village and music.chase are played by the code of the game, so it also hands in "players", with "radio" and "band" in it.',
    )
    // Nothing of it is fetched, and the lines on that leave no gap where they are not.
    expect(text).not.toContain('\n\n\n')
    expect(await baking().said({ sounds: { knock: { sound: KNOCK } } })).not.toContain('"players"')
  })
})

describe('what was rejected and is in the bank all the same', () => {
  it('is told above everything else, each at its place in the bank', async () => {
    const { host, said } = baking()
    const sounds = { knock: { sound: KNOCK }, step: { sound: 'footstep-gravel', variations: 1 } }
    expect(await said({ sounds })).toMatch(/^harbour is baked/)
    await say(host, { reject: ['footstep-gravel'], said: 'not again' })
    const lines = (await said({ sounds })).split('\n')
    expect(lines[0]).toContain('They asked never to hear this again, and it is played all the same')
    expect(lines[1]).toMatch(
      /^- sounds\.step\.sound: footstep-gravel .*was rejected \("not again"\)$/,
    )
    expect(lines.slice(3, 5)).toEqual(['', expect.stringMatching(/^harbour is baked/)])
  })

  const CLANG = filed('Dusty/Clang One.wav', toneOf(0.3, 0.2))
  const inPiece = (sound: string): JsonObject => ({
    music: { town: { piece: { ...pieceOf({ hit: { sound } }), loop: true } } },
  })
  it.each<readonly [how: string, bank: JsonObject, line: string]>([
    ['the title of what was made', { sounds: { gate: { sound: 'Gate' } } }, 'sounds.gate.sound: '],
    ['its bare name', { sounds: { gate: { sound: 'gate' } } }, 'sounds.gate.sound: gate@1 '],
    [
      'its name in the library',
      { ambience: { yard: { beds: { clang: { sound: 'Clang One' } } } } },
      `ambience.yard.beds.clang.sound: ${CLANG.found.id} `,
    ],
    [
      'its name in a piece that is written out',
      inPiece('clang one'),
      `music.town.piece.parts.hit.sound: ${CLANG.found.id} `,
    ],
    [
      'its name in a sound that is written out',
      { sounds: { hit: { sound: { layers: { a: { kind: 'recorded', sound: 'Clang One' } } } } } },
      `sounds.hit.sound.layers.a.sound: ${CLANG.found.id} `,
    ],
  ])('is told where the bank calls it by %s', async (_, bank, line) => {
    const { host, said } = baking({ library: libraryOf({ '/home/me/Samples': [CLANG] }) })
    await host.works.keep(workOf('Gate'), [toneOf(0.2, 0.2)])
    await say(host, { reject: ['gate@1', CLANG.found.id], said: 'not again' })
    const lines = (await said(bank)).split('\n')
    expect(lines[0]).toContain('They asked never to hear this again')
    expect(lines[1]).toMatch(`- ${line}`)
    expect(lines[1]).toMatch(/was rejected \("not again"\)$/)
  })
})

describe('what is worth a look', () => {
  it('is a held sound that is no loop, a line that nobody recorded, and a layer with nothing in it', async () => {
    const files = withFiles({ './thud.wav': quieter(0.5), './bell.wav': quieter(0.1) })
    const { said } = baking(files)
    const text = await said({
      ...{ dials: { danger: 0 } },
      sounds: { drill: { sound: KNOCK, held: true } },
      lines: { hello: { file: './hello.wav' } },
      music: {
        village: {
          piece: {
            ...{ feel: STRICT, tempo: 240, form: 'a', loop: true },
            parts: { thud: './thud.wav', bell: './bell.wav' },
            sections: { a: { bars: 1, play: { thud: 'x...x...x...x...' } } },
          },
          layers: { tune: { parts: ['bell'], when: { danger: 0.5 } } },
        },
      },
    })
    expect(lookAt(text, 'sounds.drill')).toContain('does not go round')
    expect(lookAt(text, 'lines.hello')).toContain('There is no file "./hello.wav"')
    expect(lookAt(text, 'music.village')).toMatch(/"tune".*silent/)
  })

  it('is an effect that is far louder than the others are, with its level counted', async () => {
    // Ten times as much is 20 dB. A soft one can be meant so.
    const gains = { a: 0.08, b: 0.085, c: 0.075, d: 0.08, loud: 0.8, soft: 0.008, mended: 0.8 }
    const files = Object.fromEntries(
      Object.entries(gains).map(([name, gain]) => [`./${name}.wav`, quieter(gain)]),
    )
    const sounds = Object.fromEntries(
      Object.keys(gains).map((name) => [
        name,
        { sound: `./${name}.wav`, ...(name === 'mended' && { level: -20 }) },
      ]),
    )
    const text = await baking(withFiles(files)).said({ sounds })
    expect(lookAt(text, 'sounds.loud')).toContain('20 dB louder')
    expect(lookAt(text, 'sounds.loud')).toContain('"level": -20')
    for (const name of ['a', 'b', 'c', 'd', 'soft', 'mended']) {
      expect(lookAt(text, `sounds.${name}`)).toBeUndefined()
    }
  })

  it('is a line that its own level takes far from the others', async () => {
    const files = withFiles({ './hello.wav': quieter(0.02), './bye.wav': quieter(0.02) })
    const lines = { hello: { file: './hello.wav' }, bye: { file: './bye.wav', level: 3 } }
    const its = baking(files)
    const look = lookAt(await its.said({ lines }), 'lines.bye') ?? ''
    expect(look).toMatch(/"level" is 3.* dB softer than the other lines/)
    const level = Number(/"level": ([\d.]+)/.exec(look)?.[1])
    expect(level).toBeGreaterThan(15)
    // It is the level that the other one was given. One that is near to it is meant so.
    const { lines: baked } = JSON.parse(String(its.files.get('harbour/bank.json'))) as {
      lines: Record<string, { level: number }>
    }
    expect(Math.abs(baked.hello.level - level)).toBeLessThan(0.1)
    const nearer = { ...lines, bye: { ...lines.bye, level: level + 4 } }
    expect(await its.said({ lines: nearer })).not.toContain('worth a look')
  })

  it('is an effect that was left out of music, with the setting by which a tone stays', async () => {
    const hits = 'x...x...x...x...'
    const files = withFiles({ './low.wav': toneOf(0.4, 0.1), './high.wav': toneOf(0.4, 0.1) })
    const lookWith = async (device: string, params: JsonObject = {}): Promise<string> => {
      const piece = {
        ...{ feel: STRICT, tempo: 240, form: 'a', loop: true },
        parts: { low: './low.wav', high: './high.wav' },
        sections: { a: { bars: 2, play: { low: hits, high: hits } } },
        mix: { effects: [{ device, params }] },
      }
      const layers = { alarm: { parts: ['high'], when: { danger: 0.5 } } }
      const bank = { dials: { danger: 0 }, music: { watch: { piece, layers } } }
      return lookAt(await baking(files).said(bank), 'music.watch') ?? ''
    }
    const stays = 'An ambient-eq stays where it is with "clear": 0.'
    const tone = await lookWith('ambient-eq', { air: 2 })
    expect(tone).toContain('Left out: the ambient-eq of the mix.')
    expect(tone).toContain(stays)
    expect(await lookWith('ambient-eq', { air: 2, clear: 0 })).not.toContain('Left out')
    const other = await lookWith('compressor')
    expect(other).toContain('Left out: the compressor of the mix.')
    expect(other).not.toContain(stays)
  })

  it('is a recording that is cut off at its end, or is silent', async () => {
    const files = withFiles({ './cut.wav': toneOf(0.2, 0.1), './none.wav': quieter(0) })
    const text = await baking(files).said({
      sounds: { cut: { sound: './cut.wav' }, none: { sound: './none.wav' } },
    })
    expect(lookAt(text, 'sounds.cut')).toContain('no end to it')
    expect(lookAt(text, 'sounds.none')).toMatch(/othing is heard in it[^.]*\.$/)
  })
})

describe('what is to be put right in the music of a bank', () => {
  // A bar lasts for a second.
  const music = (bars: number, form = 'a'): JsonObject => ({
    piece: {
      ...{ feel: STRICT, tempo: 240, form, parts: { thud: './thud.wav', tock: './thud.wav' } },
      sections: Object.fromEntries(
        [...new Set(form.split(' '))].map((name) => [
          name,
          { bars, play: { thud: 'x...............', tock: '....x...x...x...' } },
        ]),
      ),
    },
  })
  const files = withFiles({ './thud.wav': quieter(0.5), './hello.wav': quieter(0.1) })
  const TOLD = 'to put right in the bank:'

  it('is numbered above what is worth a look, with the change to each, and is not there once that is done', async () => {
    const its = baking(files)
    const bank = {
      // It is held and does not go round, which is worth a look.
      sounds: { hum: { sound: './hello.wav', held: true } },
      ...{ music: { calm: music(20), storm: music(15, 'a b a') }, mix: { music: -10 } },
    }
    const text = await its.said(bank)
    const at = text.indexOf(`${TOLD}\n1. music.storm: It is a danger by its name`)
    expect(at).toBeGreaterThan(0)
    expect(text.indexOf('worth a look:')).toBeGreaterThan(at)
    expect(text.slice(at)).toContain(
      '\n   change: {"music":{"calm":{"level":-6}}} in the bank\n2. music.calm: Nothing new comes in it after 20 s.',
    )
    expect(text.slice(at)).toContain('\n   change: {"music":{"calm":{"piece":{"sections":')
    // It is so of what stood there already as well.
    expect(await its.said(bank)).toContain(
      text.slice(at, text.indexOf('\nThen bake the bank again.', at)),
    )
    // Whoever gets the folder is told what of it nobody has put right, in a sentence for each.
    const plays = 'How long the music plays before nothing new comes: "calm" 20 s and "storm" 30 s.'
    const forThem = text.slice(text.indexOf('For the person, with the folder:'))
    expect(forThem.split('\n').slice(1, 8)).toEqual([
      plays,
      'Not put right yet:',
      '- music.storm: It is a danger by its name, and no louder than music.calm.',
      '- music.calm: Nothing new comes in it after 20 s.',
      '- music.storm: It can only be left where a section ends, and each lasts 15 s: what the game asks for next begins up to 17 s later.',
      '- mix: Nobody speaks in this game, and the music is 10 dB under the rest as if somebody did: turn it up.',
      '```sh',
    ])

    const changes = [...text.matchAll(/^ {3}change: (\{.*\}) in the bank$/gm)].map(
      ([, change]) => JSON.parse(change) as JsonObject,
    )
    expect(changes).toHaveLength(4)
    const obeyed = changes.reduce((done, each) => applyChange(done, each) as JsonObject, bank)
    const after = await its.said(obeyed)
    expect(after).not.toContain(TOLD)
    expect(after).not.toContain('Nothing new')
    expect(after).toMatch(/\nHow long the music plays before nothing new comes: .* s\.\n```sh\n/)
  })

  it('tells the person how long the music takes to follow a dial, where a layer goes by one', async () => {
    const alarm = (when: JsonObject, more: JsonObject = {}): JsonObject => ({
      layers: { alarm: { parts: ['tock'], when, ...more } },
    })
    const { said } = baking(files)
    const text = await said({
      dials: { danger: 0 },
      music: {
        cave: { ...music(4, 'a b c d e'), ...alarm({ danger: 0.5 }) },
        tower: { ...music(8, 'a b c d'), ...alarm({ danger: 1 }) },
        // No dial has a say in these two.
        meadow: music(4, 'a b c d e'),
        ruin: { ...music(4, 'a b c d e'), ...alarm({}, { chance: 0.5 }) },
      },
    })
    // The section that has begun a second before is played to its end. A dial that is turned down leaves
    // what comes at 0.5 below 0.45, and one that is turned up reads 1 once less than 0.005 is left.
    const [cave, tower] = [4 + 1 + Math.log(1 / 0.45), 8 + 1 + Math.log(1 / 0.005)]
    const upTo = (seconds: number): string => `up to ${(Math.ceil(seconds * 10) / 10).toFixed(1)} s`
    const lines = text.slice(text.indexOf('For the person, with the folder:')).split('\n')
    expect(lines.slice(1, 3)).toEqual([
      expect.stringMatching(/^How long the music plays before nothing new comes: /),
      `How long until the music follows a dial that is turned from one end to the other: "cave" ${upTo(cave)} and "tower" ${upTo(tower)}, since a layer comes and goes where a section ends.`,
    ])
    expect(lines.filter((line) => line.includes('follows a dial'))).toHaveLength(1)
    const plain = await said({ music: { cave: music(4, 'a b c d e') } })
    expect(plain).toContain('How long the music plays')
    expect(plain).not.toContain('follows a dial')
    // Of more pieces than a dozen the rest is counted.
    const caves = Array.from({ length: 14 }, (_, n) => [
      `cave ${n + 1}`,
      { ...music(1), ...alarm({ danger: 0.5 }) },
    ])
    const many = await said({ dials: { danger: 0 }, music: Object.fromEntries(caves) })
    expect(lineOf(many, 'follows a dial')).toMatch(
      /: "cave 1" up to \S+ s, .*"cave 12" up to \S+ s and 2 more, since a layer comes/,
    )
  })

  describe('where its notes do not go together', () => {
    const chords = '[D4 F4 A4]:4 | [D4 F4 A4]:4'
    const piece = (voice: string): JsonObject => ({
      ...{ key: 'D minor', tempo: 120, feel: STRICT },
      parts: { keys: { sound: 'tine-piano' }, voice: { sound: 'flute' } },
      sections: { A: { bars: 2, chords: 'Dm | Dm', play: { keys: chords, voice } } },
    })
    const RUBS =
      '"voice" rubs with "keys": Eb4 beside D4, a half step apart, for 3 beats in A, bar 2, beat 1 (0:02).'
    const bank = (voice: string): JsonObject => ({
      ...{ music: { harbour: { piece: piece(voice) } }, stings: { won: { piece: piece(voice) } } },
    })
    const [wrong, right] = [bank('r:4 | Eb4:3 r:1'), bank('r:4 | F4:3 r:1')]

    it('is told before anything is made and after it in the same lines, and to the person', async () => {
      const { files, said } = baking()
      const looked = await said(wrong, { check: true })
      expect(files.size).toBe(0)
      const at = looked.indexOf(
        `${TOLD}\n1. music.harbour: ${RUBS}\n   Write D4 or F4 for Eb4 in A`,
      )
      expect(at).toBeGreaterThan(0)
      const [lines, after] = looked.slice(at).split('\nThen bake the bank.\n')
      expect(lines).toContain(`\n2. stings.won: ${RUBS}\n`)
      expect(after).toBeDefined()

      const text = await said(wrong)
      expect(text).toContain(`${lines}\nThen bake the bank again.\n`)
      const forThem = text.slice(text.indexOf('For the person'))
      expect(forThem).toContain(
        `\nNot put right yet:\n- music.harbour: ${RUBS}\n- stings.won: ${RUBS}\n`,
      )
      // It is so of what stood there already as well, and is over with the note, baked or not.
      expect(await said(wrong)).toContain(lines)
      expect(await said(right, { check: true })).not.toContain('rubs')
      expect(await said(right)).not.toContain('rubs')
      expect(await said(right, { check: true })).not.toContain('rubs')
    })

    it('is told of what stands there with no instrument struck again, until other parts are heard together', async () => {
      const { games } = heldGames(UNPACKED)
      /** A bake by a program that has only just begun, and what its workers were given to do. */
      const anew = async (upTo: number) => {
        const { workers, jobs } = watched()
        const text = await baking({ games, workers }).said({
          dials: { danger: 0 },
          music: {
            harbour: {
              piece: piece('r:4 | Eb4:3 r:1'),
              layers: {
                calm: { parts: ['keys'], when: { danger: [0, upTo] } },
                near: { parts: ['voice'], when: { danger: 0.5 } },
              },
            },
          },
        })
        return { jobs, text }
      }
      expect((await anew(0.7)).text).toContain(`\n1. music.harbour: ${RUBS}\n`)
      const again = await anew(0.7)
      expect(again.text).toContain('nothing was changed')
      expect(again.text).toContain(`\n1. music.harbour: ${RUBS}\n`)
      expect(again.jobs).toEqual([])
      // Only a range is another one: the music is not made again, and its notes are looked at anew.
      const apart = await anew(0.44)
      expect(apart.text).toContain('the bank alone was written again')
      expect(apart.text).not.toContain('rubs')
      expect((await anew(0.44)).jobs).toEqual([])
    })
  })

  describe('where a dial leaves a hole in it', () => {
    const [low, high] = [{ low: 'x...x...x...x...' }, { high: 'x...x...x...x...' }]
    const tones = withFiles({
      ...{ './low.wav': toneOf(0.4, 0.1), './high.wav': toneOf(0.4, 0.1) },
      './pulse.wav': toneOf(0.4, 0.1),
    })
    /** Music of 40 s that goes round, so that nothing else is wrong with it. */
    const watch = (calm: JsonObject, when: JsonObject, name = 'calm'): JsonObject => {
      const piece = {
        ...{ feel: STRICT, tempo: 240, form: [name, 'near', 'far', 'over', 'on'], loop: true },
        parts: { low: './low.wav', high: './high.wav' },
        sections: {
          [name]: { bars: 8, play: calm },
          ...Object.fromEntries(
            ['near', 'far', 'over', 'on'].map((each) => [
              each,
              { bars: 8, play: { ...low, ...high } },
            ]),
          ),
        },
      }
      const layers = {
        still: { parts: ['low'], when },
        alarm: { parts: ['high'], when: { danger: 0.5 } },
      }
      return { dials: { danger: 0 }, music: { watch: { piece, layers } } }
    }
    const listOf = (text: string): string =>
      text.includes(TOLD) ? text.slice(text.indexOf(TOLD), text.indexOf('\nThen bake')) : ''
    const forThem = (text: string): string => text.slice(text.indexOf('For the person'))

    it('is told by the bank as it is now, to the assistant and to the person', async () => {
      const its = baking(tones)
      const hole = [
        TOLD,
        '1. music.watch: With "danger" at 1 its section "calm" is silent, for 8 of every 40 s.',
        '   Write notes for "high" in "calm". They go into the bank as {"music":{"watch":{"piece":{"sections":{"calm":{"play":{…}}}}}}}. Sections go round whatever a dial says, so each layer needs notes in every one. Where a rest is meant, let every layer rest there.',
      ].join('\n')
      const text = await its.said(watch(low, { danger: [0, 0.5] }))
      expect(listOf(text)).toBe(hole)
      expect(lookAt(text, 'music.watch')).toBeUndefined()
      expect(forThem(text)).toContain(
        'Not put right yet:\n- music.watch: With "danger" at 1 its section "calm" is silent, for 8 of every 40 s.\n',
      )
      // It is told again of music that stood there already, and not once the calm stays when the danger comes.
      expect(listOf(await its.said(watch(low, { danger: [0, 0.5] })))).toBe(hole)
      expect(listOf(await its.said(watch(low, { danger: 0 })))).toBe('')
      const both = await its.said(watch({ ...low, ...high }, { danger: [0, 0.5] }))
      expect(listOf(both)).toBe('')
      expect(forThem(both)).not.toContain('Not put right yet')
    })

    it('is only worth a look as a break, in which a part of each layer that is in plays on', async () => {
      // Both are the same tone, one of them a third as high: with the other it is four times that, 12 dB.
      const pulse = { play: { pulse: 'x...x...x...x...' } }
      const piece = {
        parts: { high: { sound: './high.wav', level: -9.5 }, pulse: './pulse.wav' },
        sections: { near: pulse, far: pulse, over: pulse, on: pulse },
      }
      const layers = { alarm: { parts: ['high', 'pulse'] } }
      const both = watch({ ...low, ...high }, { danger: [0, 0.5] })
      const bank = applyChange(both, { music: { watch: { piece, layers } } }) as JsonObject
      const its = baking(tones)
      // It is told again of music that stood there already.
      for (const text of [await its.said(bank), await its.said(bank)]) {
        expect(lookAt(text, 'music.watch')).toBe(
          '- music.watch: With "danger" at 1 its section "calm" is 12 dB softer than "near", for 8 of every 40 s: only "alarm" is heard there. That is fine as a break. Else write notes for "pulse" in "calm".',
        )
        expect(listOf(text)).toBe('')
        expect(forThem(text)).not.toContain('Not put right yet')
      }
    })

    it('has the change with which the ranges of two layers meet, which can be sent as it is told', async () => {
      const its = baking(tones)
      const bank = watch({ ...low, ...high }, { danger: [0, 0.3] })
      const text = await its.said(bank)
      const [, told = ''] = /^ {3}change: (\{.*\}) in the bank$/m.exec(text) ?? []
      expect(told).toBe('{"music":{"watch":{"layers":{"still":{"when":{"danger":[0,0.5]}}}}}}')
      const obeyed = applyChange(bank, JSON.parse(told) as JsonObject) as JsonObject
      expect(listOf(await its.said(obeyed))).toBe('')
    })

    it('is told to the person in a whole sentence with each hole, also of a section with a full stop in its name', async () => {
      const text = await baking(tones).said(watch(low, { danger: [0, 0.3] }, 'part no. 1'))
      expect(forThem(text)).toContain(
        '\n- music.watch: With "danger" at 1 its section "part no. 1" is silent, for 8 of every 40 s, and with "danger" between 0.3 and 0.5 none of its layers is in, so it is silent.\n',
      )
    })
  })

  it('is told to the person in whole sentences, also of a name with a full stop in it', async () => {
    const bank = { music: { 'cave no. 2': music(10, 'a b'), storm: music(6, 'a b c d e') } }
    const text = await baking(files).said(bank)
    expect(text.slice(text.indexOf('Not put right yet:')).split('\n').slice(1, 4)).toEqual([
      '- music.storm: It is a danger by its name, and no louder than music.cave no. 2.',
      '- music.cave no. 2: Nothing new comes in it after 20 s.',
      '```sh',
    ])
  })

  it.each<[string, JsonObject | string, RegExp]>([
    ['by its name', 'lake', /^\{"from":"lake@1","change":\{"sections":/],
    // The bank that was sent still has both, and what was changed there says something of the form as well.
    [
      'with a change to it',
      { from: 'lake', change: { form: 'a', tempo: 230 } },
      /^\{"sections":\{.*"form":/,
    ],
  ])(
    'is so of a piece %s too, whose change goes into the bank as it was told',
    async (_, piece, begins) => {
      const its = baking(files)
      const document = { title: 'Lake', ...(music(20).piece as JsonObject) }
      const report = { title: 'Lake', problems: [] } as never
      await its.host.works.keep({ kind: 'piece', title: 'Lake', document, report }, [])
      const bank = { music: { hall: { piece } } }
      const text = await its.said(bank)
      const [, told] = /^ {3}change: (\{.*\}) in the bank$/m.exec(text) ?? []
      const change = JSON.parse(told) as { music: { hall: { piece: JsonObject } } }
      expect(JSON.stringify(change.music.hall.piece)).toMatch(begins)
      expect(await its.said(applyChange(bank, change) as JsonObject)).not.toContain(TOLD)
    },
  )

  it('has its changes sent to the rehearsal where that was baked', async () => {
    const { host, call } = baking(files)
    const bank = { title: 'Harbour', music: { hall: music(8, 'a b c') }, mix: { music: -10 } }
    const script = [{ at: 0, music: 'hall' }]
    const made = await callTool(rehearseGameAudio, { bank, script, seconds: 2 }, host)
    // Nothing above the list says that all is well, and what is asked for is to answer it.
    expect(made.text).toMatch(
      /^Harbour: 2 things to put right in its bank\. .*\n1\. music\.hall: Nothing/m,
    )
    expect(made.text).not.toContain('no problem found')
    expect(made.text).toContain('Answer what is to be put right, in three rounds at most')
    const { text } = await call({ from: 'harbour@1' })
    expect(text).toContain(
      '\n   change: rehearse_game_audio with {"from":"harbour","change":{"mix":{"music":0}}}\n',
    )
    expect(text).toContain('\nThen bake harbour again.\n')
    // The same music in both answers has nothing new after the same second.
    const [said, again] = [made.text, text].map(
      (its) => /Nothing new comes in it after [\d.]+ s/.exec(its)?.[0],
    )
    expect(said).toBe('Nothing new comes in it after 24 s')
    expect(again).toBe(said)
  })

  it('is no room for a voice where there is a line, though nobody has recorded that yet', async () => {
    const its = baking(files)
    const long = { hall: music(10, 'a b c d e f') }
    const mixes: [JsonObject, JsonObject][] = [
      [{ mix: { music: -10 } }, { mix: { music: 0 } }],
      [
        {
          mix: { music: -12, ambience: -6, effects: -9 },
          ambience: { night: { beds: { wind: { sound: AROUND } } } },
        },
        { mix: { music: -6 } },
      ],
    ]
    for (const [bank, change] of mixes) {
      const text = await its.said({ music: long, ...bank })
      expect(text).toContain(
        `${TOLD}\n1. mix: Nobody speaks in this game, and the music is ${bank.ambience ? 6 : 10} dB under the rest as if somebody did: turn it up.\n   change: ${JSON.stringify(change)} in the bank\n`,
      )
    }
    // All of it turned down or up alike makes room for nobody, and a little is a matter of taste.
    const alike = [-10, 11].map((level) => ({ music: level, effects: level + 2 }))
    const none: JsonObject[] = [{}, ...[{ music: -5 }, ...alike].map((mix) => ({ mix }))]
    // What the bank has none of is not the rest, and nor is it said where there is a line.
    none.push({ mix: { music: -10, effects: -8, ambience: 0 } })
    for (const file of ['./hello.wav', './not-yet.wav']) {
      none.push({ mix: { music: -10 }, lines: { hello: { file } } })
    }
    for (const bank of none) {
      expect(await its.said({ music: long, ...bank }), JSON.stringify(bank)).not.toContain(TOLD)
    }
  })
})

describe('the code that plays a bank, as a file beside it', () => {
  const PLAY = 'harbour/how-to-play.md'
  const bank = { sounds: { door: { sound: KNOCK } } }
  const CLAUSE = ', which lies there as how-to-play.md too'

  it('is the code of the answer, is named there, and is no file that a player fetches', async () => {
    const { files, said } = baking()
    const text = await said(bank)
    const lies = String(files.get(PLAY))
    expect(text).toContain(CLAUSE)
    const [, code] = /```js\n([^]*?)```/.exec(text) ?? []
    expect(lies).toContain(`\`\`\`js\n${code}\`\`\``)
    expect(lies).toContain("audio.play('door')")
    expect(text).toContain(' in 1 file. ')
  })

  it('is written again when the names of the bank are others, and at no other time', async () => {
    const { files, written, said } = baking()
    await said(bank)
    written.length = 0
    await said(bank)
    expect(written).toEqual([])
    await said({ sounds: { gate: { sound: KNOCK } } }, { tidy: true })
    expect(written.filter((file) => file === PLAY)).toHaveLength(1)
    expect(String(files.get(PLAY))).toContain("audio.play('gate')")
    // It is none of the files that a bake takes away or tells of as not used.
    expect(await said({ sounds: { hatch: { sound: KNOCK } } })).not.toContain('how-to-play.md, ')
    expect(files.has(PLAY)).toBe(true)
  })

  it('comes to a folder that was baked before there was one, though nothing is made', async () => {
    const { files, said } = baking()
    await said(bank)
    files.delete(PLAY)
    expect(await said(bank)).toContain('nothing was changed since the last time')
    expect(files.has(PLAY)).toBe(true)
  })

  it('is never written over one that somebody put there or changed', async () => {
    const { files, said } = baking()
    files.set(PLAY, 'How we play it.\n')
    expect(await said(bank)).not.toContain(CLAUSE)
    expect(files.get(PLAY)).toBe('How we play it.\n')

    files.delete(PLAY)
    await said(bank)
    const theirs = `${String(files.get(PLAY))}\nThe keys are in the office.\n`
    files.set(PLAY, theirs)
    await said({ sounds: { gate: { sound: KNOCK } } }, { tidy: true })
    expect(files.get(PLAY)).toBe(theirs)
  })
})

describe('what stands under the name of that file and is of somebody else', () => {
  const PLAY = 'harbour/how-to-play.md'
  const bank = { sounds: { door: { sound: KNOCK } } }

  it('is left alone in other letters too, since on many disks it is the same file', async () => {
    const { files, said } = baking()
    files.set('harbour/How-To-Play.md', 'How we play it.\n')
    expect(await said(bank)).not.toContain('how-to-play.md')
    expect(files.get('harbour/How-To-Play.md')).toBe('How we play it.\n')
    expect(files.has(PLAY)).toBe(false)
  })

  it('is left alone where it was put there while the bake ran', async () => {
    const { files, said } = baking()
    const set = files.set.bind(files)
    files.set = (file, content) => {
      if (file.startsWith('harbour/sounds/')) set(PLAY, 'How we play it.\n')
      return set(file, content)
    }
    expect(await said(bank)).not.toContain('how-to-play.md')
    expect(files.get(PLAY)).toBe('How we play it.\n')
  })

  it('stops no bake where it is a folder, or a link that is not read', async () => {
    const folder = baking()
    folder.files.set(`${PLAY}/first.txt`, 'How we play it.\n')
    expect(await folder.said(bank)).not.toContain('how-to-play.md')
    expect(folder.files.has(PLAY)).toBe(false)

    const link = baking()
    link.files.set(PLAY, 'How we play it.\n')
    const get = link.files.get.bind(link.files)
    link.files.get = (file) => (file === PLAY ? undefined : get(file))
    expect(await link.said(bank)).not.toContain('how-to-play.md')
    expect(get(PLAY)).toBe('How we play it.\n')
  })
})

describe('a look at what a bake would do', () => {
  const bank = (seed: number): JsonObject => ({
    title: 'Harbour',
    sounds: { door: { sound: { ...KNOCK, seed } }, step: { sound: KNOCK } },
    lines: { hello: { file: './hello.wav' } },
  })

  it('says what it would make, what stands and what is missing, and makes and writes nothing', async () => {
    const { workers, jobs } = watched()
    const { files, written, call } = baking({ workers, ...withFiles({}) })
    const first = await call({ bank: bank(1), check: true })
    expect(first.data).toEqual({
      ...{ name: 'harbour', folder: '/games/harbour', check: true },
      ...{ make: ['sounds.door', 'sounds.step'], stands: [], missing: ['lines.hello'] },
    })
    expect([jobs, files.size]).toEqual([[], 0])

    await call({ bank: bank(1) })
    jobs.length = 0
    written.length = 0
    const { text, data } = await call({ bank: bank(2), check: true })
    expect(data).toMatchObject({ make: ['sounds.door'], stands: ['sounds.step'] })
    expect(text.split('\n').slice(0, 5)).toEqual([
      'harbour was looked at, and nothing was made or written.',
      'folder: /games/harbour',
      'a bake would make 1 of its 2 things: sounds.door',
      'stands there already: sounds.step',
      '',
    ])
    expect(lookAt(text, 'lines.hello')).toContain('It is not in there.')
    expect([jobs, written]).toEqual([[], []])
    // What was made for a rehearsal is only packed and written.
    expect((await call({ bank: bank(1), check: true })).text).toContain(
      'a bake would make nothing: all of its 2 things stand there already.',
    )
    const other = { ...bank(1), title: 'Forest' }
    expect((await call({ bank: other, check: true })).text).toContain(
      'a bake would make 2 of its 2 things: sounds.door and sounds.step. Both had been made before, and would only be packed and written.',
    )
  })

  it('says all that is wrong, as a bake does', async () => {
    const { call } = baking()
    const wrong = { title: 'Harbour', sounds: { step: { sound: 'footstep-gravl' } } }
    const looked = await call({ bank: wrong, check: true })
    expect(looked).toEqual(await call({ bank: wrong }))
    expect(looked.failed).toBe(true)
  })
})

describe('what cannot be baked', () => {
  it('is told all at once, with nothing rendered', async () => {
    const { workers, jobs } = watched()
    const { files, call } = baking({ workers })
    const { text, failed } = await call({
      bank: {
        sounds: { step: { sound: 'footstep-gravl' }, door: { sound: KNOCK, levl: 2 } },
        stings: { won: {} },
      },
    })
    expect(failed).toBe(true)
    expect(text.split('\n')[0]).toMatch(/^Nothing was baked: \d things are wrong\.$/)
    for (const path of ['title', 'sounds.step.sound', 'sounds.door.levl', 'stings.won']) {
      expect(lineOf(text, path)).toBeDefined()
    }
    expect(lineOf(text, 'sounds.step.sound')).toContain('footstep-gravel')
    expect([jobs, files.size]).toEqual([[], 0])
  })

  it('is a line by its whole place, which is told with how it is sent', async () => {
    const { call, files } = baking(withFiles({ '/voices/hello.wav': toneOf(0.5, 0.1) }))
    const bankOf = (file: string) => ({ title: 'Harbour', lines: { hello: { file } } })
    const { text, failed } = await call({ bank: bankOf('/voices/hello.wav') })
    expect(failed).toBe(true)
    expect(lineOf(text, 'lines.hello.file')).toContain('"folder"')
    await call({ bank: bankOf('hello.wav'), folder: '/voices' })
    expect(
      [...files.keys()].filter((name) => name.startsWith('harbour/lines/hello.')),
    ).toHaveLength(1)
  })

  it('is said where nothing is written to a disk', async () => {
    const { text, failed } = await callTool(
      bakeGameAudio,
      { bank: { title: 'Harbour', sounds: { knock: { sound: KNOCK } } } },
      hostOf(),
    )
    expect(failed).toBe(true)
    expect(text).toContain('disk')
  })
})

describe('a bank by its name', () => {
  const bank = { sounds: { knock: { sound: KNOCK } } }

  it('is that of a rehearsal, or of one that was not made yet', async () => {
    const { host, files, call } = baking()
    const { report } = workOf('Harbour') as { report: Report }
    const document = { bank: { ...bank, title: 'Harbour' }, script: [] }
    await host.works.keep({ kind: 'rehearsal', title: 'Harbour', document, report }, [quieter(0.1)])
    // A piece has the same title, and is no bank.
    await host.works.keep(workOf('Harbour night'), [quieter(0.1)])
    expect((await call({ from: 'harbour' })).failed).toBeUndefined()
    expect([...files.keys()]).toContain('harbour/sounds/knock.wav')
    expect((await call({ from: 'harbour@1' })).text).toContain('nothing was changed')
    const other = await call({ from: 'harbour-night' })
    expect([other.failed, other.text]).toEqual([true, expect.stringContaining('a piece') as string])
    const lost = await call({ from: 'harbor' })
    expect([lost.failed, lost.text]).toEqual([true, expect.stringContaining('harbour') as string])
    await host.works.draft({
      kind: 'rehearsal',
      title: 'Forest',
      document: { title: 'Forest', bank },
    })
    expect((await call({ from: 'forest@draft' })).text).toContain('forest is baked')
  })

  it('is that of the game where a piece has its title too', async () => {
    const { host, files, call } = baking()
    const { report } = workOf('Harbour') as { report: Report }
    const document = { bank: { ...bank, title: 'Harbour' }, script: [] }
    // The first of them has the name, and the other one gets a number.
    await host.works.keep(workOf('Harbour'), [quieter(0.1)])
    await host.works.keep({ kind: 'rehearsal', title: 'Harbour', document, report }, [quieter(0.1)])
    expect((await call({ from: 'harbour' })).text).toContain('harbour is baked')
    expect([...files.keys()]).toContain('harbour/sounds/knock.wav')
    expect((await call({ from: 'harbour@1' })).text).toContain('harbour@1 is a piece')
  })

  it('is said to be baked where it was sent whole, with where it is and how it is changed', async () => {
    const { call } = baking()
    await call({ bank: { ...bank, title: 'Harbour' } })
    const { text, failed } = await call({ from: 'harbour' })
    expect(failed).toBe(true)
    expect(text).toContain('harbour is baked')
    expect(text).toContain('/games/harbour/bank.json')
    expect(text).toContain('"bank"')
    expect((await call({ from: 'harbor' })).text).not.toContain('is baked')
  })

  it('is waited for while it is baked, ended by it, and not baked twice at once', async () => {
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
    const making = new Making(0)
    const { files, call } = baking({ workers: slow, making })
    const whole = { ...bank, title: 'Harbour' }
    const { text, failed } = await call({ bank: whole })
    expect(failed).toBeUndefined()
    expect(text).toContain('harbour is being baked')
    expect(text).toContain('Send the same call again')
    expect(text).toContain('{"from":"harbour","stop":true} ends it')
    const other = { ...whole, sounds: { knock: { sound: { ...KNOCK, seed: 2 } } } }
    const twice = await call({ bank: other })
    expect([twice.failed, twice.text]).toEqual([
      true,
      expect.stringContaining('Wait for it') as string,
    ])
    expect((await call({ from: 'harbour', stop: true })).text).toContain('was ended')
    expect((await call({ from: 'harbour', stop: true })).failed).toBe(true)
    expect([...files.keys()]).not.toContain('harbour/bank.json')

    await call({ bank: whole })
    letGo()
    const isOver = async () => expect(await making.madeAs('game harbour')).toBeDefined()
    await vi.waitFor(isOver, { timeout: 20_000 })
    // There is nothing to stop any more, and what came of it is told all the same.
    expect((await call({ from: 'harbour', stop: true })).text).toBe(
      'The baking of harbour is over already, so there is nothing to stop. {"from":"harbour"} answers with what came of it.',
    )
    expect((await call({ from: 'harbour' })).text).toContain('harbour is baked')
  })

  it('is told to have failed, and why, where nobody had heard of that before it was to be ended', async () => {
    let fail = (_: Error): void => undefined
    const lost = new Promise<never>((_, reject) => {
      fail = reject
    })
    const workers: ToolHost['workers'] = {
      width: 1,
      run: <Name extends keyof Jobs>() => lost as ReturnType<Jobs[Name]>,
    }
    const making = new Making(0)
    const { call } = baking({ workers, making })
    const { text } = await call({ bank: { ...bank, title: 'Harbour' } })
    expect(text).toContain('harbour is being baked')
    fail(new Error('a worker ran out of memory'))
    await vi.waitFor(() => expect(making.failedAs('game harbour')).toBeDefined())
    expect((await call({ from: 'harbour', stop: true })).text).toBe(
      'The baking of harbour had failed already: sounds.knock could not be made: a worker ran out of memory\nThe next one goes on from there.',
    )
    expect((await call({ from: 'harbour', stop: true })).failed).toBe(true)
  })

  it('is baked with something changed once the one before is done, though nobody has heard of that', async () => {
    const making = new Making(0)
    const { workers, hold, letGo } = heldBack()
    const { files, call } = baking({ workers, making })
    const bankOf = (seed: number) => ({
      title: 'Harbour',
      sounds: { knock: { sound: { ...KNOCK, seed } } },
    })
    const written = new Set<unknown>()
    for (const seed of [1, 2]) {
      hold()
      const { text, failed } = await call({ bank: bankOf(seed) })
      expect([failed, text]).toEqual([undefined, expect.stringContaining('harbour is being baked')])
      letGo()
      await overWith('game harbour', making)
      written.add(String(files.get('harbour/bank.json')))
    }
    expect(written.size).toBe(2)
    // Its name leads to what was baked last, once, and to nothing from before that.
    expect((await call({ from: 'harbour' })).text).toContain('harbour is baked: 1 thing was made.')
    expect((await call({ from: 'harbour' })).text).toContain('was sent whole')
  })

  it('leads to nothing that came of the bank before it, also where that failed and nobody heard', async () => {
    let fail = (_: Error): void => undefined
    const lost = new Promise<never>((_, reject) => (fail = reject))
    const { workers: well, hold, letGo } = heldBack()
    let isWell = false
    const run: ToolHost['workers']['run'] = (name, input, its) =>
      isWell ? well.run(name, input, its) : (lost as ReturnType<Jobs[typeof name]>)
    const making = new Making(0)
    const { call } = baking({ workers: { width: 1, run }, making })
    const sent = (seed: number) => ({
      bank: { title: 'Harbour', sounds: { knock: { sound: { ...KNOCK, seed } } } },
    })
    await call(sent(1))
    fail(new Error('a worker ran out of memory'))
    await vi.waitFor(() => expect(making.failedAs('game harbour')).toBeDefined())
    isWell = true
    hold()
    expect((await call(sent(2))).text).toContain('harbour is being baked')
    letGo()
    await overWith('game harbour', making)
    expect((await call({ from: 'harbour' })).text).toContain('harbour is baked: 1 thing was made.')
    // Nothing is left under its name: it says where the bank is that was sent whole.
    expect((await call({ from: 'harbour' })).text).toContain('was sent whole')
  })

  it('has its lines read once, however long that takes and however often it is asked for', async () => {
    const lines = { hello: { file: './hello.wav' }, bye: { file: './bye.wav' } }
    const spoken = withFiles({ './hello.wav': toneOf(0.5, 0.1), './bye.wav': toneOf(0.4, 0.1) })
    const opened: string[] = []
    let letGo = (): void => undefined
    const held = new Promise<void>((resolve) => (letGo = resolve))
    const openFile: ToolHost['openFile'] = async (place, run) => {
      opened.push(place)
      await held
      return spoken.openFile(place, run)
    }
    const making = new Making(0)
    const { call } = baking({ ...spoken, openFile, making })
    const sent = { bank: { title: 'Harbour', lines, sounds: bank.sounds } }
    for (let n = 0; n < 3; n += 1) {
      expect((await call(sent)).text).toContain(
        'harbour is being baked: 0% is done, what it names is being read.',
      )
    }
    expect(new Set(opened).size).toBe(opened.length)
    letGo()
    await overWith('game harbour', making)
    expect((await call(sent)).text).toContain('harbour is baked: 3 things were made.')
  })

  it('has all its mistakes told to the call that waits, with nothing written', async () => {
    const making = new Making(0)
    const { files, call } = baking({ making })
    const sent = {
      bank: {
        title: 'Harbour',
        sounds: { step: { sound: 'footstep-gravl' }, door: { sound: {} } },
      },
    }
    await call(sent)
    await overWith('game harbour', making)
    const { text, failed } = await call(sent)
    expect(failed).toBe(true)
    expect(text).toMatch(/^Nothing was baked: \d things are wrong\.\n/)
    for (const path of ['sounds.step.sound', 'sounds.door.sound']) {
      expect(lineOf(text, path)).toBeDefined()
    }
    expect(files.size).toBe(0)
  })

  it('is that of the newest rehearsal, which is waited for where it is being made', async () => {
    const making = new Making(0)
    const { workers, hold, letGo } = heldBack()
    const { host, call } = baking({ workers, making })
    const rehearse = (args: JsonObject) => callTool(rehearseGameAudio, args, host)
    const script = [{ at: 0, play: 'knock' }]
    await rehearse({ bank: { ...bank, title: 'Harbour' }, script, seconds: 1 })
    await overWith('rehearsal harbour', making)
    await rehearse({ from: 'harbour' })

    hold()
    const change = { sounds: { knock: { sound: { ...KNOCK, seed: 2 } } } }
    await rehearse({ from: 'harbour', change })
    const { text, failed } = await call({ from: 'harbour' })
    expect([failed, text]).toEqual([
      true,
      'harbour is being made. Wait for it with rehearse_game_audio and {"from":"harbour@draft"}, and then bake. The version before it can be baked now: {"from":"harbour@1"}.',
    ])
    letGo()
    await overWith('rehearsal harbour', making)
    // What was asked of it is there, whether or not anybody has heard of that.
    await call({ from: 'harbour' })
    await overWith('game harbour', making)
    expect(lineOf((await call({ from: 'harbour' })).text, 'from: ')).toBe('from: harbour@2')
  })

  it('is waited for by the name it has where something else has that of its title', async () => {
    const making = new Making(0)
    const { workers, hold, letGo } = heldBack()
    const { host, call } = baking({ workers, making })
    await host.works.keep(workOf('Harbour'), [quieter(0.1)])
    const rehearse = (args: JsonObject) => callTool(rehearseGameAudio, args, host)
    const script = [{ at: 0, play: 'knock' }]
    await rehearse({ bank: { ...bank, title: 'Harbour' }, script, seconds: 1 })
    await overWith('rehearsal harbour', making)

    hold()
    const change = { sounds: { knock: { sound: { ...KNOCK, seed: 2 } } } }
    await rehearse({ from: 'harbour-2', change })
    const { text, failed } = await call({ from: 'harbour-2' })
    expect([failed, text]).toEqual([
      true,
      'harbour-2 is being made. Wait for it with rehearse_game_audio and {"from":"harbour-2@draft"}, and then bake. The version before it can be baked now: {"from":"harbour-2@1"}.',
    ])
    letGo()
    await overWith('rehearsal harbour', making)
    await call({ from: 'harbour-2' })
    await overWith('game harbour', making)
    expect(lineOf((await call({ from: 'harbour-2' })).text, 'from: ')).toBe('from: harbour-2@2')
  })

  it('is told by which rehearsal it is of, and that a change to that is not in there', async () => {
    const { host, call } = baking()
    const { report } = workOf('Harbour') as { report: Report }
    const kept = { kind: 'rehearsal' as const, title: 'Harbour', report }
    const document = { bank: { ...bank, title: 'Harbour' }, script: [] }
    await host.works.keep({ ...kept, document }, [quieter(0.1)])
    const { text, data } = await call({ from: 'harbour' })
    expect(text.split('\n').slice(2, 4)).toEqual([
      'bank: /games/harbour/bank.json',
      'from: harbour@1',
    ])
    expect(data).toMatchObject({ from: 'harbour@1' })
    const changed = { ...document, script: [{ at: 0, play: 'knock' }] }
    const draft = { kind: 'rehearsal' as const, title: 'Harbour', from: 'harbour@1' }
    await host.works.draft({ ...draft, document: changed })
    expect(lineOf((await call({ from: 'harbour' })).text, 'from: ')).toBe(
      'from: harbour@1. A change to it that is not made yet is kept as harbour@draft, and is not in there.',
    )
    // One that was sent whole is of nothing.
    const whole = await call({ bank: { ...bank, title: 'Quay' } })
    expect(lineOf(whole.text, 'from: ')).toBeUndefined()
  })

  it('is not taken for what is being baked where more was sent than its name', async () => {
    const never: ToolHost['workers'] = {
      width: 1,
      run: <Name extends keyof Jobs>() => new Promise(() => undefined) as ReturnType<Jobs[Name]>,
    }
    const slow = baking({ workers: never, making: new Making(0) })
    const { report } = workOf('Harbour') as { report: Report }
    const document = { bank: { ...bank, title: 'Harbour' }, script: [] }
    const kept = { kind: 'rehearsal' as const, title: 'Harbour', document, report }
    await slow.host.works.keep(kept, [quieter(0.1)])
    await slow.call({ from: 'harbour' })
    const asked: JsonObject[] = [{ format: 'wav' }, { folder: '/elsewhere' }, { tidy: true }]
    for (const more of asked) {
      const { text, failed } = await slow.call({ from: 'harbour', ...more })
      expect([failed, text]).toEqual([true, expect.stringContaining('is being baked. Wait for it')])
    }
    // Asked for in the way in which it is made, it is waited for.
    expect((await slow.call({ from: 'harbour' })).failed).toBeUndefined()
    // One that was sent whole is not kept, so there is no bank by its name to be baked in another way.
    const whole = baking({ workers: never, making: new Making(0) })
    await whole.call({ bank: { ...bank, title: 'Quay' } })
    const { text } = await whole.call({ from: 'quay', format: 'wav' })
    expect(text).toContain('quay is being baked. Wait for it')
  })

  it('has a folder of its own beside another title that comes to the same name', async () => {
    const { files, call } = baking()
    const long = 'The long and winding story of the old stone harbour'
    const titles = [`${long}, part one`, `${long}, part two`, '???', '!!!']
    const folders: string[] = []
    for (const title of titles) {
      const { data } = await call({ bank: { ...bank, title } })
      folders.push((data as { name: string }).name)
    }
    expect(new Set(folders).size).toBe(4)
    for (const [i, title] of titles.entries()) {
      const its = files.get(`${folders[i]}/bank.json`)
      expect(JSON.parse(String(its))).toMatchObject({ title })
      // Each finds its own again, and so does one that is only spelled in another way.
      expect((await call({ bank: { ...bank, title } })).text).toContain('nothing was changed')
    }
    await call({ bank: { ...bank, title: 'Harbour town' } })
    const again = await call({ bank: { ...bank, title: 'Harbour Town!' } })
    expect((again.data as { name: string }).name).toBe('harbour-town')
    // Whoever ships a game takes its folder away, and the next one stays where it is.
    for (const name of [...files.keys()]) {
      if (name.startsWith(`${folders[0]}/`)) files.delete(name)
    }
    const second = await call({ bank: { ...bank, title: titles[1] } })
    expect((second.data as { name: string }).name).toBe(folders[1])
    expect(second.text).toContain('nothing was changed')
  })

  it('is waited for by the call it was sent with, which leads there also once the server was ended', async () => {
    const never: ToolHost['workers'] = {
      width: 1,
      run: () => new Promise(() => undefined) as never,
    }
    const sent = { bank: { ...bank, title: 'Harbour' }, format: 'wav' }
    /** A server that was just begun, and what it says to one call after the other. */
    const saidBy = async (...calls: JsonObject[]): Promise<string[]> => {
      const { call } = baking({ workers: never, making: new Making(0) })
      const said: string[] = []
      for (const each of calls) said.push((await call(each)).text)
      return said
    }
    const goesOn = expect.stringMatching(
      /^harbour is being baked: 0% is done.*\nSend the same call again/,
    ) as string
    expect(await saidBy(sent, sent)).toEqual([goesOn, goesOn])
    // Another server knows nothing of what the first one was at, and its name leads nowhere.
    expect(await saidBy({ from: 'harbour' }, sent)).toEqual([
      expect.stringContaining('There is nothing named "harbour"'),
      goesOn,
    ])
  })

  it('is said to have been ended too soon where no bake of it was done, and is gone on with', async () => {
    const { games, files } = heldGames(UNPACKED)
    const { workers } = watched()
    /** They never come to the end of the gate. */
    const stuck: ToolHost['workers'] = {
      width: 1,
      run: (name, input, run) =>
        name === 'sound' && JSON.stringify(input).includes('"seed":2')
          ? (new Promise(() => undefined) as ReturnType<Jobs[typeof name]>)
          : workers.run(name, input, run),
    }
    const gate = { sound: { ...KNOCK, seed: 2 } }
    const sent = { bank: { title: 'Harbour', sounds: { ...bank.sounds, gate } } }
    const first = baking({ games, workers: stuck, making: new Making(0) })
    await first.call(sent)
    // What was made is written down a little after it was.
    const isKept = () => expect(files.get('harbour/bake.json')).toContain('"sounds.knock"')
    await vi.waitFor(isKept, { timeout: 20_000 })
    await first.call({ from: 'harbour', stop: true })
    // Another server knows nothing of what the first one was at, and finds what is there.
    const { call } = baking({ games })
    const { text, failed } = await call({ from: 'harbour' })
    expect(failed).toBe(true)
    expect(text).toContain('The bake of harbour was ended before it was done')
    expect(text).toContain('/games/harbour')
    expect(text).toContain('Send "bank" again')
    expect((await call({ from: 'harbour@1' })).text).toContain('There is nothing named')
    // Where another program is still at it, it was not ended.
    const busy = { wrong: 'Another program is baking into it just now.' }
    const folder: typeof games.folder = (name) => ({
      ...games.folder(name),
      hold: () => Promise.resolve(busy),
    })
    const meanwhile = await baking({ games: { ...games, folder } }).call({ from: 'harbour' })
    expect([meanwhile.failed, meanwhile.text]).toEqual([true, busy.wrong])
    expect((await call(sent)).text).toContain(
      'harbour is baked: 1 thing was made, and 1 stood there already.',
    )
    expect((await call({ from: 'harbour' })).text).toContain('harbour is baked')
  })

  it('is said to have been ended to a call that waits for it, and no sound of it to be wrong', async () => {
    const { workers } = watched()
    /** Another call ends it as soon as there is work to do. */
    const ending: ToolHost['workers'] = {
      width: 1,
      run: (name, input, run) => {
        const ended = waiting.call({ from: 'harbour', stop: true })
        const done = ended.then((): Promise<unknown> => workers.run(name, input, run))
        return done as ReturnType<Jobs[typeof name]>
      },
    }
    const waiting = baking({ workers: ending, making: new Making(Infinity) })
    const { text, failed } = await waiting.call({ bank: { ...bank, title: 'Harbour' } })
    expect(failed).toBe(true)
    expect(text).toBe('bake_game_audio failed: the making of game harbour was stopped')
  })
})

describe('what is told of a bank', () => {
  it('is, in the tool, an example that is right', () => {
    const shown = bakeGameAudio.description.split('\n').filter((line) => line.startsWith('{'))
    const banks = shown.map((line) => (JSON.parse(line) as JsonObject).bank).filter(isMap)
    expect(banks).toHaveLength(1)
    expect(readBank(banks[0]).issues).toEqual([])
  })

  it('is, in the guide, everything that can be written in one', () => {
    const odd = { nonsense: 1 }
    const turn = { dial: 'danger', param: 'tone', from: 0, to: 1 }
    const things = {
      sounds: { owl: { sound: 'owl', ...odd } },
      music: {
        village: {
          ...{ piece: 'village', live: true, ...odd },
          layers: { drums: { parts: ['kit'], ...odd } },
          parts: { lead: { turns: [{ ...turn, ...odd }], ...odd } },
        },
      },
      stings: { won: { piece: 'won', ...odd } },
      ambience: {
        night: {
          ...{ beds: { sea: { sound: 'sea', ...odd } }, ...odd },
          now_and_then: { owl: { every: [8, 20], ...odd } },
        },
      },
      rooms: { hall: { space: 'hall', ...odd } },
      lines: { hello: { file: 'hello.wav', ...odd } },
    }
    const bank = { title: 'Harbour', dials: { danger: 0 }, mix: odd, ...things, ...odd }
    const { issues } = readBank(bank)
    // One for the bank, one for its mix and one for each kind of thing that can be in it.
    expect(issues.map(({ path }) => path).filter((path) => path.endsWith('nonsense'))).toHaveLength(
      13,
    )
    expect(untoldIn(['game-bank', 'game-music', 'game-code'], issues)).toEqual([])
  })

  it('is, in the guide, that something can be in only while a dial is low', () => {
    const [page] = GUIDE_PAGES.filter(({ topic }) => topic === 'game-music')
    expect(page.text).toMatch(/"when": \{ "\w+": \[0, 0\.\d+\] \}/)
  })
})

describe('a call of the tool', () => {
  it('says one thing to do', async () => {
    const { call } = baking()
    const both = await call({ bank: { title: 'Harbour' }, from: 'harbour' })
    expect([both.failed, both.text]).toEqual([
      true,
      expect.stringContaining('one of the two') as string,
    ])
    expect((await call({})).failed).toBe(true)
    expect((await call({ stop: true })).text).toContain('"from"')
  })
})
