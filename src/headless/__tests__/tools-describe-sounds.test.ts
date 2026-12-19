// What a name means to the tool that tells all about a thing: something that
// comes with the package, something that was made here or a sound of a person's
// own, which is told whole, and what else has the name. What is told of each
// kind of thing has tests of its own.

import { type ProfileTrack } from '../report/profile-figures'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { dying, hertz, RATE, shaped, tone } from '../../library/__tests__/fixtures/made-audio'
import { madeId } from '../../library/__tests__/made-sounds'
import { versionIn } from '../../library/instruments/own-file'
import { trackOf } from '../report/profile'
import { describeSoundsTool } from '../tools/describe-sounds'
import { type ToolHost } from '../tools/host'
import { type ToolLibrary } from '../tools/library'
import { memoryWorks } from '../tools/memory-works'
import { profileRecord } from '../tools/profiles'
import { memoryRecords, recordOf } from '../tools/records'
import { callTool, type ToolAnswer } from '../tools/tool'
import { type WorkKind } from '../tools/works'
import { readAssetsFromSource } from './support'
import { hostOf, kitOf, libraryOf, listed } from './tools-support'
import { soundOf, workOf } from './works-cases'

// The first name that is asked for loads all that has one.
vi.setConfig({ testTimeout: 30_000 })

// A preset of a pack is measured when it is told of.
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const PACKS = '/home/me/Packs'
const CELLO = 'Cello Slow 100bpm Emin loop'
const LIBRARY = libraryOf({
  [PACKS]: [
    listed(`Night Strings/${CELLO}.wav`, { number: 1, seconds: 9.6 }),
    listed('Night Strings/Pluck.wav', { number: 2 }),
    listed('Old Wood/Pluck.wav', { number: 3 }),
  ],
})

const describeSounds = (args: JsonObject, over: Partial<ToolHost> = {}): Promise<ToolAnswer> =>
  callTool(describeSoundsTool, args, hostOf({ library: LIBRARY, ...over }))

interface Told {
  readonly asked: string
  readonly from: string
  readonly id: string
  readonly preset?: string
  readonly kind: string
}
/** What some names led to, and what is said. */
async function told(
  sounds: readonly string[],
  over?: Partial<ToolHost>,
  piece: JsonObject = {},
): Promise<{ text: string; found: readonly Told[] }> {
  const { text, data, failed } = await describeSounds({ sounds: [...sounds], ...piece }, over)
  if (failed) throw new Error(text)
  return { text, found: (data as unknown as { sounds: Told[] }).sounds }
}
/** What is said where nothing has the name. */
async function refusedFor(name: string, over?: Partial<ToolHost>): Promise<string> {
  const { text, data, failed } = await describeSounds({ sounds: [name] }, over)
  expect({ failed, data }).toEqual({ failed: true, data: undefined })
  return text
}

/** A host where these were made, each a version of its title, with `over` in its document. */
async function withMade(
  ...titles: readonly (readonly [title: string, kind?: WorkKind, over?: JsonObject])[]
): Promise<{ works: ToolHost['works'] }> {
  const works = memoryWorks()
  for (const [title, kind, over] of titles) {
    const work = workOf(title, 1, kind)
    await works.keep({ ...work, document: { ...work.document, ...over } }, [soundOf(1)])
  }
  return { works }
}

describe('something that comes with the package', () => {
  it('is told whole by its id, however that is written', async () => {
    for (const name of ['felt-piano', 'Felt Piano', ' felt piano ']) {
      const { text, found } = await told([name])
      expect(found, name).toEqual([
        { asked: name, from: 'built-in', id: 'felt-piano', kind: 'sound' },
      ])
      expect(text).toMatch(/^felt-piano: instrument \(keys\), .*\n- to play it: a part with /)
    }
  })

  it('is a preset after its device, also as an answer tells of the two', async () => {
    for (const name of [
      'tape: Hot glue',
      'tape hot glue',
      'tape with the preset "Hot glue"',
      'tape preset Hot glue',
    ]) {
      const { text, found } = await told([name])
      const preset = { id: 'tape', preset: 'Hot glue' }
      expect(found, name).toEqual([{ asked: name, from: 'built-in', kind: 'effect', ...preset }])
      expect(text).toMatch(/^tape with the preset "Hot glue": effect /)
      expect(text).not.toContain('Others are called so')
    }
  })

  it('is asked for as a list gives it, with what it is called after its id', async () => {
    const pack = 'walking-voices-set-sleigh-on-the-ice-road'
    for (const [id, name] of [
      ['door-close', 'Door closes'],
      [pack, 'Sleigh on the ice road'],
      [madeId(1), CELLO],
    ]) {
      const { found } = await told([`${id} "${name}"`])
      expect(found).toMatchObject([{ id }])
    }
    // What is told of as near has it in brackets.
    const near = await told(['door-close ("Door closes")', `${madeId(1)} ("${CELLO}")`])
    expect(near.found).toMatchObject([{ id: 'door-close' }, { id: madeId(1) }])
  })

  it('is told as both where an effect and a sound effect have one id', async () => {
    const { text, found } = await told(['glitch'])
    expect(found.map(({ id, kind }) => `${id} ${kind}`)).toEqual(['glitch effect', 'glitch recipe'])
    expect(text).toMatch(
      /^glitch: effect [^]*\n\nglitch[^\n]*: sound effect [^]*\n- to make it: make_sound with /,
    )
  })

  it('is told with the others of its name in a line each, and no more than four', async () => {
    const two = await told(['Warm glue'])
    expect(two.found).toHaveLength(1)
    expect(two.text).toMatch(/^analog-drive with the preset "Warm glue": effect /)
    expect(two.text).toMatch(
      /\n\nOthers are called so as well:\n- saturator with the preset "Warm glue": effect [^\n]*$/,
    )
    const many = (await told(['Slow bloom'])).text.split('Others are called so as well:')[1]
    expect(many).toMatch(/^(\n- [^\n]* with the preset "Slow bloom": [^\n]*){4}\n- and \d+ more$/)
  })

  it('comes before a preset of its own that is called as it is', async () => {
    const { text, found } = await told(['wind harp'])
    expect(found).toEqual([
      { asked: 'wind harp', from: 'built-in', id: 'wind-harp', kind: 'sound' },
    ])
    expect(text).toContain(
      '\n\nOthers are called so as well:\n- wind-harp with the preset "Wind harp": ',
    )
  })

  it('can be a preset of a pack, by its id and by its name', async () => {
    const id = 'walking-voices-set-sleigh-on-the-ice-road'
    for (const name of [` ${id} `, 'Sleigh on the ice road']) {
      const { text, found } = await told([name])
      expect(found, name).toEqual([{ asked: name, from: 'built-in', id, kind: 'sound' }])
      expect(text).toMatch(/^[a-z-]* "Sleigh on the ice road": instrument \(bell\), /)
    }
  })

  it('has less room for its settings the more is asked for at once', async () => {
    const alone = (await told(['glitch'])).text
    const names = ['felt-piano', 'glitch', 'tape', 'dusk', 'aurora', 'feedback']
    const { text, found } = await told(names)
    expect(found).toHaveLength(7)
    expect(text).toContain('\n  - time, 20 to 2000 ms (250): Length of the slices')
    expect(alone).toContain('Short slices stutter and buzz')
    expect(text).not.toContain('Short slices stutter and buzz')
  })
})

describe('something that was made here', () => {
  it('is its newest version, or the one that is named', async () => {
    const made = await withMade(['Harbour at six'], ['Harbour at six'])
    for (const [name, id] of [
      ['harbour-at-six', 'harbour-at-six@2'],
      ['Harbour at six', 'harbour-at-six@2'],
      ['harbour-at-six@1', 'harbour-at-six@1'],
    ]) {
      const { text, found } = await told([name], made)
      expect(found, name).toEqual([{ asked: name, from: 'made', id, kind: 'piece' }])
      expect(text.split('\n- ').slice(0, 2)).toEqual([
        `${id} "Harbour at six": a piece that was made here, 0.01 s`,
        'there are versions 1 and 2 of it',
      ])
    }
    expect(await refusedFor('harbour-at-six@7', made)).toContain(
      '"harbour-at-six" has no version 7. It has versions 1 and 2.',
    )
  })

  it('can be one that was not made yet', async () => {
    const works = memoryWorks()
    await works.draft({ kind: 'piece', title: 'Nine lanterns', document: { format: 1 } })
    const { text, found } = await told(['Nine lanterns'], { works })
    expect(found).toEqual([
      { asked: 'Nine lanterns', from: 'made', id: 'nine-lanterns@draft', kind: 'draft' },
    ])
    expect(text).toMatch(/^nine-lanterns@draft "Nine lanterns": a piece that was not made yet\n- /)
  })

  it('has a long document whole where it is asked for alone', async () => {
    const about = 'so much of it '.repeat(800)
    const made = await withMade(['Harbour at six', 'piece', { about }])
    expect((await told(['harbour-at-six'], made)).text).toContain(about)
    const beside = await told(['harbour-at-six', 'tape'], made)
    expect(beside.text).not.toContain(about)
    expect(beside.text).toContain('its document')
  })

  it('says which recordings a piece is read beside, and each version after it', async () => {
    const records = memoryRecords()
    const over = { ...(await withMade(['Short'])), records }
    const { document } = workOf('Short')
    const goBy = (profile: string | null): Promise<void> =>
      records.keep('beside', recordOf({ name: 'short@1', document }), { profile })
    const tracks = [4, 6].map((bass) => ({
      ...{ loudness: -16, range: 6, width: -12, overLoudness: 14, seconds: 200 },
      balance: [0, bass, 0, 0, 0, 0, 0],
    }))
    const said = async (): Promise<readonly string[]> =>
      (await told(['short'], over)).text.split('\n').filter((line) => /profile|beside/.test(line))
    expect(await said()).toEqual([])
    await records.keep('profiles', 'late pianos', { format: 1, title: 'late pianos', tracks })
    await goBy('late pianos')
    expect(await said()).toEqual([
      '- it goes by the profile "late pianos": its report is read beside those recordings, and so is that of each version after it',
    ])
    await records.drop('profiles', 'late pianos')
    expect(await said()).toEqual([
      '- The profile "late pianos" was forgotten, so this is read beside an even mix until there is one of that name again. "profile" in make_music names another one, or "none".',
    ])
    await goBy(null)
    expect(await said()).toEqual([])
  })

  it('says of a piece that is the only recording of what it goes by, and of no other one, that it is read beside an even mix', async () => {
    const [works, records] = [memoryWorks(), memoryRecords()]
    const { report, ...work } = workOf('Short')
    const whole = { ...report.whole, balance: [0, 2, 0, 0, 0, -3, -6] }
    const kept = await works.keep({ ...work, report: { ...report, whole } }, [soundOf(1)])
    const title = 'this one'
    await records.keep('beside', recordOf(kept), { profile: title })
    const goBy = async (track: ProfileTrack): Promise<string | undefined> => {
      await records.keep('profiles', title, profileRecord({ title, tracks: [track] }))
      return /^- it goes by .*$/m.exec((await told(['short'], { works, records })).text)?.[0]
    }
    const its = trackOf(whole)
    expect(await goBy(its)).toBe(
      '- it goes by the profile "this one", and is the only recording of it: its report is read beside an even mix, and that of each version after it beside this one',
    )
    expect(await goBy({ ...its, seconds: its.seconds + 60 })).toBe(
      '- it goes by the profile "this one": its report is read beside those recordings, and so is that of each version after it',
    )
  })

  it('says which notes a part can ask a sound for, where it has one of its own', async () => {
    const works = memoryWorks()
    const rung = { channels: [shaped(tone(0.5, hertz(69)), dying(0.5))], sampleRate: RATE }
    await works.keep(workOf('Bowl', 1, 'sound'), [rung])
    await works.keep(workOf('Grit', 1, 'sound'), [soundOf(1)])
    const { text } = await told(['bowl', 'grit'], { works })
    const played = text.split('\n').filter((line) => line.startsWith('- to play it'))
    expect(played).toEqual([
      '- to play it in a piece: a part with {"sound":"bowl@1"}, and in a section "x... x...", or notes from A2 to A6 to play it higher and lower',
      '- to play it in a piece: a part with {"sound":"grit@1"}, and in a section "x... x..."',
    ])
  })

  it('is what a part plays where a sound effect that it began from has its name', async () => {
    const said = 'A part that has this name for its "sound" plays rain-on-roof@1.'
    const { text, found } = await told(['rain-on-roof'], await withMade(['Rain on roof', 'sound']))
    expect(found).toMatchObject([{ from: 'built-in', kind: 'recipe' }])
    expect(text).toContain(
      'Others are called so as well:\n- rain-on-roof@1 "Rain on roof": a sound',
    )
    expect(text.endsWith(`\n${said}`)).toBe(true)
    // A piece is played by the number of its version alone, and no sound effect is an instrument.
    const piece = await told(['rain-on-roof'], await withMade(['Rain on roof']))
    expect(piece.text).not.toContain('A part that has this name')
    const pad = await told(['dusk'], await withMade(['Dusk', 'sound']))
    expect(pad.text).toContain('\n- dusk@1 "Dusk": a sound')
    expect(pad.text).not.toContain('A part that has this name')
  })
})

describe("a sound of a person's own", () => {
  it('is found by its id, by its name and by where it lies', async () => {
    for (const name of [madeId(1), CELLO, `Night Strings/${CELLO}.wav`, `${CELLO}.wav`]) {
      const { text, found } = await told([name])
      expect(found, name).toEqual([{ asked: name, from: 'library', id: madeId(1), kind: 'sound' }])
      expect(text.startsWith(`${madeId(1)} "${CELLO}", in the library:\n- `), name).toBe(true)
    }
  })

  it('is an instrument that was made here, where the file that its answer names is asked for', async () => {
    const folder = '/home/me/.live-mix/instruments'
    const [name, version] = ['attic machine', 2]
    const { instrument: entry } = kitOf(`${name}@${version}.sfz`, [
      [36, 2],
      [38, 3],
    ])
    const library: ToolLibrary = {
      ...LIBRARY,
      instruments: {
        folder,
        named: (asked) => {
          const its = versionIn(asked)
          if (its.name !== name) return undefined
          return its.version === version
            ? { name, version, entry }
            : { wrong: `there is no ${asked}: the newest is ${name}@${version}` }
        },
        byId: () => undefined,
        text: () => Promise.reject(new Error('nobody reads it')),
        keep: () => Promise.reject(new Error('nobody writes it')),
      },
    }
    const { text, found } = await told([`${folder}/attic machine@2.sfz`], { library })
    expect(found).toMatchObject([{ from: 'library', id: entry.id, kind: 'instrument' }])
    expect(text).toContain('made of: 2 recordings')
    expect(await refusedFor(`${folder}/attic machine@9.sfz`, { library })).toBe(
      'There is no attic machine@9: the newest is attic machine@2.',
    )
    // A file of that name that lies elsewhere is another one.
    const other = '/home/me/Other/attic machine@2.sfz'
    expect(await refusedFor(other, { library })).toMatch(/^The library has no /)
  })

  it('is told of where it is like the name of a version that nothing has', async () => {
    const library = libraryOf({ [PACKS]: [listed('Loops/kick @120.wav', { number: 8 })] })
    const made = { library, ...(await withMade(['Harbour at six'])) }
    expect((await told(['kick @120'], made)).found).toMatchObject([{ id: madeId(8) }])
    const text = await refusedFor('kick @130', made)
    expect(text).toMatch(/^There is nothing named "kick @130"\. Nearest: .*find_sounds looks for/)
    expect(text).toContain(`${madeId(8)} ("kick @120")`)
    expect(text).not.toContain('harbour')
    expect(await refusedFor('harbor-at-six@2', made)).toMatch(/ Nearest: harbour-at-six[.,]/)
  })

  it('is told for a piece with a tempo and a key', async () => {
    expect((await told([CELLO])).text).not.toContain('\n- in a piece')
    const { text } = await told([CELLO], {}, { tempo: 110, key: 'F# minor' })
    expect(text).toContain('\n- in a piece at 110 BPM in F# minor: ')
    const wrong = await describeSounds({ sounds: [CELLO], key: 'H minor' })
    expect(wrong.failed).toBe(true)
    expect(wrong.text).toContain('"H minor"')
  })

  it('is told with the others that are called so', async () => {
    const { text, found } = await told(['Pluck'])
    expect(found).toMatchObject([{ id: madeId(2) }])
    expect(text).toContain(
      `\n- 2 sounds are called "Pluck", and the one in "Night Strings" was taken. The others: ${madeId(3)} in "Old Wood"`,
    )
    expect((await told(['Old Wood/Pluck'])).found).toMatchObject([{ id: madeId(3) }])
  })

  it('comes after what a part takes for the name, and before what is only called so', async () => {
    const library = libraryOf({
      [PACKS]: [
        listed('Tape.wav', { number: 4 }),
        listed('Hot glue.wav', { number: 5 }),
        // An instrument is written by its name as well, and a sound effect is not.
        listed('Glass.wav', { number: 6 }),
        listed('Light rain.wav', { number: 7 }),
      ],
    })
    const tape = await told(['tape'], { library })
    expect(tape.found).toMatchObject([{ from: 'built-in', id: 'tape' }])
    expect(tape.text).toContain(`\n\nOthers are called so as well:\n- ${madeId(4)} "Tape"`)
    const glue = await told(['Hot glue'], { library })
    expect(glue.found).toMatchObject([{ from: 'library', id: madeId(5) }])
    expect(glue.text).toContain('\n- tape with the preset "Hot glue": effect ')
    expect((await told(['Glass'], { library })).found).toMatchObject([{ id: 'fm-glass' }])
    const rain = await told(['Light rain'], { library })
    expect(rain.found).toMatchObject([{ from: 'library', id: madeId(7) }])
    expect(rain.text).toContain('\n- rain-light "Light rain": sound effect ')
    const made = { library, ...(await withMade(['Glass', 'sound'], ['Hot glue', 'sound'])) }
    expect((await told(['Glass'], made)).found).toMatchObject([{ id: 'fm-glass' }])
    const own = await told(['Hot glue'], made)
    expect(own.found).toMatchObject([{ from: 'made', id: 'hot-glue@1' }])
    expect(own.text).toContain(`\n- ${madeId(5)} "Hot glue"`)
  })

  it('is told for the piece also where it is one of the others', async () => {
    const facts = { beats: 16, tempo: 100 }
    const library = libraryOf({ [PACKS]: [listed('Tape.wav', { number: 4, seconds: 9.6, facts })] })
    const { text } = await told(['tape'], { library }, { tempo: 104 })
    expect(text).toMatch(/\n- lib:[a-z2-7]{12} "Tape": [^\n]*, fits the piece 4% faster, [^\n]*$/)
  })

  it('is looked for in what other programs have written since', async () => {
    const late = libraryOf({ [PACKS]: [listed('Old Wood/Pluck.wav', { number: 3 })] }, [])
    const refresh = async (): Promise<void> => void (await late.add(PACKS))
    const { found } = await told(['Pluck'], { library: { ...late, refresh } })
    expect(found).toMatchObject([{ from: 'library', id: madeId(3) }])
  })

  it('is not said to be nothing where the library cannot be opened', async () => {
    const refresh = () => Promise.reject(new Error('The library is of a later version.'))
    const library = { ...libraryOf({}), refresh }
    expect(await refusedFor(CELLO, { library })).toContain('The library is of a later version.')
  })
})

describe('a name that nothing has', () => {
  const FIND = 'find_sounds looks for something by what it is.'

  it('is told with the names that it is nearly', async () => {
    const said = await refusedFor('felt-paino')
    expect(said).toMatch(/^There is nothing called "felt-paino"\. Nearest: felt-piano, /)
    expect(said.endsWith(FIND)).toBe(true)
    expect(await refusedFor('tape: hot gluee')).toContain('Nearest: tape: Hot glue, ')
    // What has no word in it that the search knows is found by its letters alone.
    expect(await refusedFor('chrod-clock')).toContain('Nearest: chord-clock, ')
    expect(await refusedFor('old puright')).toContain('Nearest: felt-piano: Old upright')
    // Of several that are called so it is the one that the name means when it is written right.
    expect(await refusedFor('warm gleu')).toContain('Nearest: analog-drive: Warm glue')
    const made = await withMade(['Harbour at six'])
    expect(await refusedFor('harbor at six', made)).toContain('Nearest: harbour-at-six, ')
  })

  it('is told with each that is near once, however it was found', async () => {
    for (const name of ['felt-paino', 'harpp', 'hall revrb']) {
      const [, near] = /Nearest: (.*)\. find_sounds/.exec(await refusedFor(name)) ?? []
      const all = near.split(', ')
      expect(all.length, name).toBeGreaterThan(2)
      expect(new Set(all).size, name).toBe(all.length)
    }
  })

  it('is told with what the words say where it is no name at all', async () => {
    const said = await refusedFor('slow sad cello')
    expect(said).toContain(` Nearest: ${madeId(1)} ("${CELLO}"), `)
    expect(said).toMatch(/, [a-z-]*cello[a-z-]*[,.]/)
    expect(await refusedFor('qwertzuiop')).toBe(`There is nothing called "qwertzuiop". ${FIND}`)
  })

  it('is told for a chain of the whole mix where it is one, with all that it stands for', async () => {
    const said = await refusedFor('breaks with Strings')
    expect(said).toMatch(
      /^"Breaks with strings" is a chain for the whole mix of a piece, and stands there: "mix": \{"preset": "Breaks with strings"\}\. For broken beats /,
    )
    const [, stands] = / It stands for (\{.*\})\.$/.exec(said) ?? []
    expect(JSON.parse(stands)).toMatchObject({
      ...{ loudness: -14, peak: -1 },
      effects: [{ device: 'ambient-eq' }, {}, {}, {}, { params: { driveDb: 9, outputDb: -9 } }],
    })
  })

  it('is told for what it is: an id, a file, a folder or nothing at all', async () => {
    const nobody = 'lib:aaaaaaaaaaaa'
    expect(await refusedFor(nobody)).toBe(`${nobody} is the id of nothing in the library.`)
    expect(await refusedFor(nobody, { library: undefined })).toBe(
      `${nobody} is the id of a sound in a library, and there is none here.`,
    )
    for (const file of ['/home/me/Other/Bell.wav', 'Bell.wav', '~/Bell', `${PACKS}/Bell.wav`]) {
      expect(await refusedFor(file), file).toBe(
        `The library has no "${file}". measure_audio hears a file by its place, and add_sounds takes in the folder it lies in.`,
      )
    }
    for (const folder of ['Night Strings', PACKS, `${PACKS}/Old Wood`]) {
      expect(await refusedFor(folder), folder).toBe(
        `"${folder}" is a folder of the library. sound_folders with {"in":"${folder}"} tells what lies in it.`,
      )
    }
    // A word of its name is not yet that folder.
    expect(await refusedFor('Old')).toMatch(/^There is nothing called "Old"\./)
    expect(await refusedFor('  ')).toMatch(/^No name was given\./)
  })
})

describe('several names at once', () => {
  it('are told one after another, each once', async () => {
    const { text, found } = await told(['dusk', madeId(1), 'dusk'])
    expect(found.map(({ id }) => id)).toEqual(['dusk', madeId(1)])
    expect(text.indexOf('dusk: instrument')).toBe(0)
    expect(text).toContain(`\n\n${madeId(1)} "${CELLO}"`)
    expect(text.split('dusk: instrument')).toHaveLength(2)
  })

  it('are answered where one of them leads nowhere, which is said in its place', async () => {
    const { text, found } = await told(['qwertzuiop', 'dusk'])
    expect(found).toMatchObject([{ asked: 'dusk' }])
    expect(text).toMatch(/^There is nothing called "qwertzuiop"\. [^]*\n\ndusk: instrument/)
    const { failed, text: none } = await describeSounds({ sounds: ['qwertzuiop', 'Bell.wav'] })
    expect(failed).toBe(true)
    expect(none).toMatch(/"qwertzuiop"[^]*\n\nThe library has no "Bell\.wav"/)
  })

  it('are six at most', async () => {
    const { failed, text } = await describeSounds({ sounds: 'a b c d e f g'.split(' ') })
    expect(failed).toBe(true)
    expect(text).toContain('describe_sounds was not run:')
  })
})
