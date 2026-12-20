// Everything that ships with the package is searched at once, and a part of a
// piece is played by what its words find. The packs are opened for a word that
// the rest has not, and what is found there is measured before it is given back.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { setAssetReader } from '../../dsp/assets'
import { loadFactoryPacks } from '../../dsp/factory'
import { CHARACTERS } from '../catalogue/characters'
import { describeEntry } from '../catalogue/describe'
import { catalogueEntries, entryOfPreset } from '../catalogue/entries'
import { FAULTS } from '../catalogue/faults'
import { findInBank } from '../catalogue/find'
import { bankByWords } from '../catalogue/finder'
import { listingOf } from '../catalogue/listing'
import { packedFor } from '../catalogue/packs'
import { plainWords } from '../catalogue/stems'
import { THINGS } from '../catalogue/synonyms'
import { mendingOf, sensesOf } from '../catalogue/thesaurus'
import { type CatalogueHit } from '../catalogue/types'
import { issueLine } from '../issues'
import { type Jobs, type PatchJob, type Workers } from '../jobs'
import { bankFinder, checkPiece, renderPiece } from '../piece'
import { readAssetsFromSource } from './support'

vi.mock('../../dsp/factory', { spy: true })

beforeAll(readAssetsFromSource)
// Their sources are read and made ready here, which takes longer than a test may.
beforeAll(() => loadFactoryPacks(), 60_000)
afterAll(() => setAssetReader(undefined))
beforeEach(() => void vi.mocked(loadFactoryPacks).mockClear())

const RATE = 48_000

/** Workers for whom every sound is a short tone at 440 Hz, and the ids of what they were asked to play. */
function tones(): Workers & { readonly asked: Set<string> } {
  const asked = new Set<string>()
  const tone = Float32Array.from(
    { length: RATE / 2 },
    (_, i) => 0.3 * Math.sin((2 * Math.PI * 440 * i) / RATE),
  )
  return {
    ...{ width: 4, asked },
    run: <Name extends keyof Jobs>(_: Name, input: Parameters<Jobs[Name]>[0]) => {
      asked.add((input as PatchJob).patch.id)
      return Promise.resolve({ channels: [tone, tone], sampleRate: RATE }) as ReturnType<Jobs[Name]>
    },
  }
}

const peakOf = (channel: Float32Array): number =>
  channel.reduce((most, x) => Math.max(most, Math.abs(x)), 0)

const idsOf = (hits: readonly CatalogueHit[]): string[] => hits.map(({ entry }) => entry.id)

describe('what the rest has', () => {
  it('is found with no pack opened', async () => {
    const { hits, unused } = await findInBank({ text: 'a warm felt piano' })
    expect(hits).toHaveLength(8)
    expect(unused).toEqual([])
    expect(hits[0].entry.name).toMatch(/felt/i)
    expect(hits.filter(({ entry }) => entry.pack !== undefined)).toEqual([])
    // Every bass is what plays a bass line, and what is not wanted is not looked for.
    for (const text of ['a bassline', 'a harp, no banjo']) await findInBank({ text })
    expect(loadFactoryPacks).not.toHaveBeenCalled()
  })

  it('is all there is for a sound effect and for what a sound goes through', async () => {
    await findInBank({ text: 'harpsichord', kind: 'effect' })
    await findInBank({ text: 'harpsichord', kind: 'recipe' })
    await findInBank({ text: 'harpsichord', family: 'weather' })
    expect(loadFactoryPacks).not.toHaveBeenCalled()
  })
})

describe('what only a pack has', () => {
  it.each(['harpsichord', 'banjo', 'bassoon'])('%s: is found by that name', async (word) => {
    const { hits, unused } = await findInBank({ text: word, limit: 2 }, { workers: tones() })
    expect(unused).toEqual([])
    expect(hits).toHaveLength(2)
    for (const { entry, why } of hits) {
      expect(entry.name.toLowerCase()).toContain(word)
      expect(entry).toMatchObject({ kind: 'sound', pack: expect.any(String) as string })
      expect(why).toContain(`named ${word}`)
    }
  })

  it('is not said to be nowhere, where there is no room for it among the hits', async () => {
    const query = { text: 'a skylight and chandeliers', limit: 1 }
    const { hits, unused } = await findInBank(query, { workers: tones() })
    expect(hits[0].entry.pack).toBeDefined()
    expect(unused).toEqual([])
  })

  it('is found where the rest has it as another kind of thing', async () => {
    expect((await findInBank({ text: 'typewriter' })).hits[0].entry.kind).toBe('recipe')
    const query = { text: 'typewriter', kind: 'sound', limit: 2 } as const
    const { hits } = await findInBank(query, { workers: tones() })
    for (const { entry } of hits) {
      expect(entry.pack).toBeDefined()
      expect(`${entry.name} ${entry.about}`).toMatch(/typ(?:ing|ewriter)/i)
    }
  })

  it('is found by a name that is written wrong', async () => {
    const { hits } = await findInBank({ text: 'harpsicord', limit: 1 }, { workers: tones() })
    expect(hits[0].entry.name).toMatch(/harpsichord/i)
    expect(hits[0].why).toEqual(['named harpsichord, the nearest to harpsicord'])
  })

  it('is opened for no more than has all the words of it, wherever they are said', async () => {
    const some = await packedFor({ text: 'sleigh bells', kind: 'sound' })
    expect(some.map(({ name }) => name)).toContain('Sleigh on a dry road')
    for (const { name, description } of some) {
      expect(`${name} ${description}`).toMatch(/sleigh/i)
      expect(`${name} ${description}`).toMatch(/bell/i)
    }
  })

  it('is found by every form of a word, and by one that the rest would take for a slip', async () => {
    for (const [text, name] of [
      ['chandeliers', /chandelier/i],
      ['skylight', /skylight/i],
    ] as const) {
      const { hits } = await findInBank({ text, limit: 1 }, { workers: tones() })
      expect(hits[0].entry.name, text).toMatch(name)
    }
  })

  it('is told with how it measures', async () => {
    const { hits } = await findInBank({ text: 'mandolin', limit: 1 })
    const { name, pack, facts } = hits[0].entry
    expect(name).toMatch(/mandolin/i)
    expect(pack).toBeDefined()
    // What is plucked is there at once, and a note of it has more over its pitch than under it.
    expect(facts?.attack).toBeLessThan(0.05)
    expect(facts?.brightness).toBeGreaterThan(262)
    expect(facts?.loudness).toBeGreaterThan(-50)
    expect(facts?.lowest).toBeLessThan(60)
    expect(facts?.highest).toBeGreaterThan(60)
    // To as many digits as what is kept of the others.
    const { loudness = 0.5, brightness = 0, attack = 0, tail = 0, seconds = 0 } = facts ?? {}
    const figures = [brightness, attack, tail, seconds]
    expect(figures).toEqual(figures.map((figure) => Number(figure.toPrecision(2))))
    expect(loudness).toBe(Math.round(loudness))
  })

  it('is measured by the workers, only as far as it is given back, and once', async () => {
    const workers = tones()
    const { hits } = await findInBank({ text: 'oboe', limit: 2 }, { workers })
    expect(idsOf(hits)).toHaveLength(2)
    expect([...workers.asked].sort()).toEqual(idsOf(hits).sort())
    const again = tones()
    expect((await findInBank({ text: 'oboe', limit: 2 }, { workers: again })).hits).toEqual(hits)
    expect(again.asked.size).toBe(0)
    // Nor is it a word that nothing has, where none is to be given back.
    expect(await findInBank({ text: 'oboe', limit: 0 })).toEqual({ hits: [], unused: [] })
  })

  it('holds what is asked of every hit', async () => {
    const at440 = { text: 'harmonica', brightness: [400, 500] } as const
    const bright = { text: 'harmonica', brightness: [4000, 9000] } as const
    const heard = await findInBank(at440, { workers: tones() })
    expect(heard.hits[0].entry.name).toMatch(/harmonica/i)
    const { hits } = await findInBank(bright, { workers: tones() })
    expect(hits).toHaveLength(8)
    for (const { entry } of hits) {
      expect(entry.pack).toBeUndefined()
      expect(entry.facts?.brightness).toBeGreaterThanOrEqual(4000)
    }
  })

  it('is no longer measured once it is called off, and can be asked for again', async () => {
    const query = { text: 'ocarina', limit: 1 }
    await expect(findInBank(query, { signal: AbortSignal.abort() })).rejects.toThrow()
    expect((await findInBank(query, { workers: tones() })).hits[0].entry.facts).toBeDefined()
  })
})

describe('what nothing has', () => {
  it('is named, beside the hits for the other words', async () => {
    const { hits, unused } = await findInBank({ text: 'qwzx harp' })
    expect(hits[0].entry.name).toMatch(/harp/i)
    expect(unused).toEqual(['qwzx'])
    expect(loadFactoryPacks).toHaveBeenCalled()
  })

  it('is all named where there is nothing else, and the nearest are answered', async () => {
    const { hits, unused } = await findInBank({ text: 'qwzx bvrrk' })
    expect(hits).toHaveLength(8)
    expect(unused).toEqual(['qwzx', 'bvrrk'])
  })

  it('leaves the list of what loads at once as it was', () => {
    expect(catalogueEntries().filter(({ pack }) => pack !== undefined)).toEqual([])
  })
})

describe('the tables of what people say', () => {
  it('call things by words that something of their families has', async () => {
    const entries = [...catalogueEntries(), ...(await loadFactoryPacks()).map(entryOfPreset)]
    const listing = listingOf(entries)
    const saidIn = (tables: readonly string[]): string[][] =>
      tables
        .flatMap((table) => table.split('\n'))
        .flatMap((row) => row.replace('?', '').split('=')[0].split(',').map(plainWords))
    const said = saidIn([...Object.values(THINGS), CHARACTERS]).flatMap(
      (one) => sensesOf(one) ?? [],
    )
    const wrong = saidIn(Object.values(FAULTS)).flatMap((one) => mendingOf(one) ?? [])
    expect(new Set(said).size).toBeGreaterThan(400)
    const idle = [...new Set([...said, ...wrong])].flatMap((sense) =>
      [...sense.same, ...sense.near].filter(({ stems }) => {
        const found = [...listing.matches(stems).keys()].map((index) => entries[index])
        // What a thing is like can be said of any, and only an effect mends a sound.
        return !found.some(
          ({ family, kind }) =>
            sense.of === 'character' ||
            (sense.families.includes(family) && (kind === 'effect' || !wrong.includes(sense))),
        )
      }),
    )
    expect(idle.map(({ text }) => text)).toEqual([])
  })
})

// --- One of them in full ------------------------------------------------------------------

describe('a preset of a pack in full', () => {
  it('has what one of the bank has, and is measured for it', async () => {
    const preset = (await loadFactoryPacks()).find(({ name }) => /harpsichord/i.test(name))
    const workers = tones()
    const found = await describeEntry(preset?.id ?? '', undefined, { workers })
    expect(found).toMatchObject({
      of: 'preset',
      entry: {
        id: preset?.id,
        pack: preset?.pack,
        facts: { seconds: expect.any(Number) as number },
      },
      instrument: { device: preset?.instrument.deviceId },
    })
    expect([...workers.asked]).toEqual([preset?.id])
  })

  it('is nothing where no pack has it, or not as it is asked for', async () => {
    expect(await describeEntry('qwzx')).toBeUndefined()
    const [{ id, name }] = await loadFactoryPacks()
    expect(name).not.toBe(id)
    expect(await describeEntry(name)).toBeUndefined()
    expect(await describeEntry(id, 'Soft')).toBeUndefined()
    expect(await describeEntry(id, undefined, { kind: 'effect' })).toBeUndefined()
  })
})

// --- The sound of a part ------------------------------------------------------------------

const finder = bankByWords()

/** What comes of a piece with one part that has this sound and plays a bar of a tune. */
const pieceWith = (sound: string, also: Record<string, string> = {}) =>
  checkPiece(
    {
      ...{ title: 'One part', tempo: 120, parts: { tune: { sound, ...also } } },
      ...{ sections: { A: { bars: 1, play: { tune: 'C4 E4 G4 E4' } } }, form: 'A' },
    },
    { finder },
  )

describe('the sound of a part', () => {
  it('is found by an id and by a name, as the finder of the bank does it, with nothing to say', async () => {
    for (const asked of ['felt-piano', 'Felt Piano', 'low-monks-cathedral']) {
      const found = await finder.find(asked)
      expect(found).toEqual(await bankFinder.find(asked))
      expect(found).not.toHaveProperty('said')
    }
    expect(loadFactoryPacks).not.toHaveBeenCalled()
  })

  it('is a preset of a pack by its id or its name', async () => {
    const presets = await loadFactoryPacks()
    const preset = presets[12_345]
    for (const asked of [preset.id, preset.name, preset.name.toUpperCase()]) {
      const found = await finder.find(asked)
      expect(found).toMatchObject({ sound: { id: preset.id, name: preset.name } })
      expect(found).not.toHaveProperty('said')
    }
  })

  it.each([
    ['grand piano', 'keys'],
    ['808 bass', 'bass'],
    ['lonely violin', 'strings'],
    ['monks in a cave', 'voice'],
    ['a warm pad that swells slowly', 'pad'],
    ['hi hats', 'drums'],
    ['sitar', 'drone'],
    ['rain on a tin roof', 'texture'],
  ])('is the nearest to plain words, which is said: %s', async (asked, family) => {
    const found = await finder.find(asked)
    if ('wrong' in found) throw new Error(found.wrong)
    const entry = catalogueEntries().find(
      ({ kind, id, preset }) =>
        kind === 'sound' && id === found.sound.id && preset === found.preset,
    )
    expect(entry?.family).toBe(family)
    expect(found.said).toContain(`"${asked}"`)
    expect(found.said).toContain(found.sound.id)
    if (found.preset !== undefined) expect(found.said).toContain(`"${found.preset}"`)
  })

  it.each([
    ['fat analog', 'ember'],
    ['analog synth', 'ember'],
    ['poly synth', 'dusk'],
    ['mono synth', 'ladder-bass'],
    ['hoover', 'ember', 'Super Saw'],
    ['fm electric', 'fm-glass', 'Tine keys'],
  ])('is a synthesizer for what people call one: %s', async (asked, id, preset?: string) => {
    expect(await finder.find(asked)).toMatchObject({ sound: { id }, ...(preset && { preset }) })
    // A search that asks for no kind of thing has it first too, before any effect.
    const { hits } = await findInBank({ text: asked, limit: 1 })
    expect(hits[0].entry).toMatchObject({ kind: 'sound', id })
  })

  it('is the one that a name with a slip in it is of, which is said', async () => {
    expect(await finder.find('ladder-bas')).toMatchObject({
      sound: { id: 'ladder-bass' },
      said: '"ladder-bas" is the name of no sound, and the nearest to it was taken: ladder-bass',
    })
    // A short one is refused, and what it may have been meant for is named first.
    for (const [asked, id] of [
      ['dusc', 'dusk'],
      ['embe', 'ember'],
    ]) {
      const found = await finder.find(asked)
      expect('near' in found && found.near?.[0], asked).toBe(id)
    }
  })

  it.each([
    ['Driven grand', 'felt-piano', 'Driven grand'],
    ['worn TAPE', 'club-kit', 'Worn tape'],
  ])(
    'is the preset that a name is of, which is said with what is written to have it: %s',
    async (asked, id, preset) => {
      const written = `${id}: ${preset}`
      expect(await finder.find(asked)).toMatchObject({
        ...{ sound: { id }, preset },
        said: `"${asked}" is a preset of ${id}, which was taken with it: write "${written}"`,
      })
      const again = await finder.find(written)
      expect(again).toMatchObject({ sound: { id }, preset })
      expect(again).not.toHaveProperty('said')
    },
  )

  it('is no name where there is one word more, though it leads to that preset', async () => {
    expect(await finder.find('a driven grand')).toMatchObject({
      said: '"a driven grand" is the name of no sound, and the nearest to it was taken: felt-piano with the preset "Driven grand"',
    })
  })

  it.each(['door slam', 'huge reverb', 'an old zorblatt'])(
    'is refused where nothing that a part plays is it, with the nearest: %s',
    async (asked) => {
      const found = await finder.find(asked)
      expect(found).toMatchObject({
        wrong: expect.stringContaining(`"${asked}"`) as string,
        near: [expect.any(String), expect.any(String), expect.any(String)],
      })
    },
  )

  it.each(['a helicopter', 'qwzx'])(
    'has none near to it where nothing is like it: %s',
    async (asked) => {
      const found = await finder.find(asked)
      expect(found).toEqual({ wrong: `there is no sound "${asked}" here`, near: [] })
    },
  )

  it('is kept in the document as what was chosen, and is the same when it is read again', async () => {
    const { piece, document, issues } = await pieceWith('monks in a cave')
    expect(issues.map(({ kind, path }) => [kind, path])).toEqual([['mended', 'parts.tune.sound']])
    const { sound } = (document?.parts as { tune: { sound: string } }).tune
    expect(issueLine(issues[0])).toContain('"monks in a cave"')
    expect(issueLine(issues[0])).toContain(sound)
    expect(piece?.parts[0].sound.id).toBe(sound)
    const again = await checkPiece(document, { finder })
    expect(again.issues).toEqual([])
    expect(again.document).toEqual(document)
  })

  it('is kept as an instrument and the preset of it, where that is the nearest', async () => {
    const { piece, document, issues } = await pieceWith('a koto')
    expect(issues.map(({ kind, path }) => [kind, path])).toEqual([['mended', 'parts.tune.sound']])
    const { sound, preset } = (document?.parts as { tune: Record<string, string> }).tune
    expect(preset).toMatch(/koto/i)
    expect(issueLine(issues[0])).toContain(`${sound} with the preset "${preset}"`)
    expect(piece?.parts[0].sound.plays).toMatchObject({
      patch: { instrument: { deviceId: sound, preset } },
    })
    const again = await checkPiece(document, { finder })
    expect(again.issues).toEqual([])
    expect(again.document).toEqual(document)
  })

  it('says that a preset beside it goes before the one that the name or the words led to', async () => {
    const before = '. The preset that stands beside it goes before that one'
    for (const asked of ['Driven grand', 'a driven grand']) {
      const [{ issues }, other] = await Promise.all([
        pieceWith(asked),
        pieceWith(asked, { preset: 'Bare' }),
      ])
      expect(other.document?.parts).toMatchObject({ tune: { sound: 'felt-piano', preset: 'Bare' } })
      expect(other.issues.map(issueLine)).toEqual([`${issueLine(issues[0])}${before}`])
      // Its own preset once more is no other one.
      const same = await pieceWith(asked, { preset: 'driven grand' })
      expect(same.issues).toEqual(issues)
    }
    // Of a sound that is written with its preset nothing else is said.
    const [full, twice] = await Promise.all(
      ['Bare', 'driven grand'].map((preset) => pieceWith('felt-piano: Driven grand', { preset })),
    )
    expect(full.document?.parts).toMatchObject({ tune: { sound: 'felt-piano', preset: 'Bare' } })
    expect(full.issues.map(issueLine)).toEqual([
      `parts.tune.sound: names the preset "Driven grand"${before}`,
    ])
    expect(twice.issues).toEqual([])
  })

  it('stops the piece where nothing is like it', async () => {
    const { piece, issues } = await pieceWith('door slam')
    expect(piece).toBeNull()
    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({ kind: 'wrong', path: 'parts.tune.sound' })
    expect(issues[0].near).toHaveLength(3)
  })

  it.each(['harpsichord', 'banjo', 'bassoon'])('is heard, of a pack as well: %s', async (asked) => {
    const { piece, document, issues } = await pieceWith(asked)
    expect(issues.map(({ kind }) => kind)).toEqual(['mended'])
    if (!piece) throw new Error('There is no piece')
    const { name } = piece.parts[0].sound
    expect(name.toLowerCase()).toContain(asked)
    expect((await checkPiece(document, { finder })).issues).toEqual([])
    const { audio } = await renderPiece(piece)
    expect(peakOf(audio.channels[0])).toBeGreaterThan(0.05)
  })
})
