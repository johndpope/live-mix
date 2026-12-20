// What a person calls something that was made for them is hardly ever its name:
// they speak of "the foggy one". No tool takes that for the piece itself, and
// each that finds nothing under it names what can be meant. A search for a
// sound says that something else was made here by those words.

import { describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { describeSoundsTool } from '../tools/describe-sounds'
import { findSoundsTool } from '../tools/find-sounds'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { makeMusic } from '../tools/make-music'
import { makeReel } from '../tools/make-reel'
import { makeSound } from '../tools/make-sound'
import { measureAudio } from '../tools/measure-audio'
import { readNotes } from '../tools/read-notes'
import { callTool, type HeadlessTool } from '../tools/tool'
import { type WorkKind } from '../tools/works'
import { say } from './rejections-support'
import { hostOf, libraryOf, listed } from './tools-support'
import { soundOf, workOf } from './works-cases'

// The first words that are asked load all that can be found by words.
vi.setConfig({ testTimeout: 30_000 })

type Made = readonly [title: string, kind?: WorkKind]

/** A host on which these were made, one after another. Each is a piece where nothing else is said. */
async function hostWith(...made: readonly Made[]): Promise<ToolHost> {
  const host = hostOf()
  for (const [index, [title, kind]] of made.entries()) {
    await host.works.keep(workOf(title, index + 1, kind), [soundOf(index + 1)])
  }
  return host
}

const FOGGY: readonly Made[] = [
  ['Foggy pier'],
  ['The long road'],
  ['Foggy pier'],
  ['Reel of Foggy pier', 'reel'],
]

describe('what a person calls a piece, where that is not its name', () => {
  /** The names that keep_verdict offers for one, or that another tool does. */
  async function nearest(asked: string, host: ToolHost, tool = keepVerdict): Promise<string[]> {
    const { text } = await callTool(tool, { of: asked }, host)
    return / Nearest: (.*)\.$/.exec(text)?.[1].split(', ') ?? []
  }

  it.each<[string, HeadlessTool, (name: string) => JsonObject]>([
    ['keep_verdict', keepVerdict, (of) => ({ of, said: 'nice' })],
    ['make_reel', makeReel, (of) => ({ of })],
    ['measure_audio', measureAudio, (of) => ({ of })],
    ['describe_sounds', describeSoundsTool, (name) => ({ sounds: [name] })],
    ['make_music', makeMusic, (from) => ({ from })],
    ['make_sound', makeSound, (from) => ({ from })],
  ])('is no name to %s, which says what has a word of it for its title', async (_, tool, args) => {
    const host = await hostWith(...FOGGY)
    for (const asked of ['the foggy one', 'Foggy', 'that foggy thing of yesterday']) {
      const { text, failed } = await callTool(tool, args(asked), host)
      expect(failed, asked).toBe(true)
      expect(text, asked).toMatch(/ Nearest: foggy-pier@2, reel-of-foggy-pier[.,]/)
      expect(text, asked).not.toContain('the-long-road')
    }
  })

  it.each<[string, HeadlessTool, (name: string) => JsonObject]>([
    ['keep_verdict', keepVerdict, (of) => ({ of, said: 'nice' })],
    ['make_reel', makeReel, (of) => ({ of })],
    ['measure_audio', measureAudio, (of) => ({ of })],
    ['read_notes', readNotes, (of) => ({ of })],
    ['make_music', makeMusic, (from) => ({ from })],
    ['make_sound', makeSound, (from) => ({ from })],
  ])(
    'is nearest to nothing for %s where it is like nothing, which says what there is',
    async (_, tool, args) => {
      const host = await hostWith(...FOGGY)
      const { text, failed } = await callTool(tool, args('blorptangle'), host)
      expect(failed, text).toBe(true)
      expect(text).toContain('There is nothing named "blorptangle".')
      // Nobody means a reel by a name that says nothing of one, and keep_verdict asks what they heard.
      const reel = tool === keepVerdict ? [] : ['reel-of-foggy-pier']
      const names = / There is: ([a-z-]+(?:, [a-z-]+)*)\.$/m.exec(text)?.[1].split(', ')
      expect(names?.sort()).toEqual(['foggy-pier', ...reel, 'the-long-road'])
      expect(text).not.toContain('Nearest')
    },
  )

  it('has each with its newest version where it has several, and so as keep_verdict takes it', async () => {
    const host = await hostWith(['Foggy pier'], ['Foggy road'], ['Foggy pier'])
    const names = await nearest('the foggy one', host)
    expect(names).toEqual(['foggy-pier@2', 'foggy-road'])
    for (const of of names) {
      const { text, failed } = await callTool(keepVerdict, { of, said: 'nice' }, host)
      expect(failed, text).toBeFalsy()
    }
    // The name alone is answered with the versions, and they would be asked which one they heard.
    const { text } = await callTool(keepVerdict, { of: 'foggy-pier', said: 'nice' }, host)
    expect(text).toContain('"foggy-pier" has several versions: foggy-pier@2 and foggy-pier@1.')
  })

  it('names three at most, and of those that fit as well the last ones made', async () => {
    const titles = ['Foggy day', 'Foggy night', 'Foggy road', 'Foggy field']
    const host = await hostWith(...titles.map((title): Made => [title]))
    expect(await nearest('the foggy one', host)).toEqual([
      ...['foggy-field', 'foggy-road', 'foggy-night'],
    ])
  })

  it('names what has the most of the words first', async () => {
    const host = await hostWith(['A harbour in the fog'], ['Foggy road'], ['Foggy field'])
    expect((await nearest('that foggy harbour', host))[0]).toBe('a-harbour-in-the-fog')
  })

  it('names a piece before the reels and the trials', async () => {
    const host = await hostWith(['Night, foggy'], ['Foggy cuts', 'reel'], ['Foggy pads', 'trial'])
    expect(await nearest('the foggy one', host)).toEqual([
      ...['night-foggy', 'foggy-pads', 'foggy-cuts'],
    ])
    // What they say of a reel has more in common with that.
    const reels = await hostWith(...FOGGY)
    expect(await nearest('the foggy reel', reels)).toEqual([
      ...['reel-of-foggy-pier', 'foggy-pier@2'],
    ])
  })

  it('has a slip in a name lead to that name before the others with a word of it', async () => {
    const titles = ['Harbour at six', 'Harbour bells', 'Harbour lights', 'Harbour song']
    const host = await hostWith(...titles.map((title): Made => [title]))
    expect((await nearest('harbour-at-sixt', host))[0]).toBe('harbour-at-six')
    // describe_sounds looks for a slip before all else, and names what it found once.
    await host.works.keep(workOf('Harbour at six', 5), [])
    const { text } = await callTool(describeSoundsTool, { sounds: ['harbour-at-sixt'] }, host)
    expect(text).toContain(' Nearest: harbour-at-six, harbour-song, harbour-lights, ')
  })

  it('has what is only spelled like it behind what has a word of it', async () => {
    const host = await hostWith(['Rain on tin'], ['Drizzle'])
    expect(await nearest('drizzel rain', host)).toEqual(['rain-on-tin', 'drizzle'])
    // With no word of it anywhere, that is all there is.
    expect(await nearest('drizzel', host)).toEqual(['drizzle'])
    // Where nothing is like it in any way, what was made is told of all the same, and is not near.
    expect(await nearest('that waltz', host)).toEqual([])
    const { text } = await callTool(keepVerdict, { of: 'that waltz' }, host)
    expect(text).toMatch(/ There is: (?:drizzle, rain-on-tin|rain-on-tin, drizzle)\.$/)
  })

  it('is read by its letters alone where it asks for a version, as only a name does', async () => {
    const host = await hostWith(['Harbour at six'], ['Six bells'])
    expect(await nearest('harbor-at-six@1', host)).toEqual(['harbour-at-six'])
    expect(await nearest('harbor-at-six', host)).toEqual(['harbour-at-six', 'six-bells'])
    // "Kick @130" is read like one, and is the name of a recording to whoever sends it.
    const asked = async (name: string): Promise<string> =>
      (await callTool(describeSoundsTool, { sounds: [name] }, host)).text
    expect(await asked('those bells')).toContain(' six-bells')
    expect(await asked('those bells @130')).not.toContain('six-bells')
    // Of what is there it is told of the versions.
    for (const number of [2, 3, 4]) await host.works.keep(workOf('Six bells', number), [])
    expect(await nearest('six-bells@20', host)).toEqual([
      ...['six-bells@4', 'six-bells@3', 'six-bells@2'],
    ])
  })

  it('never leads to a draft, which nobody has heard', async () => {
    const host = await hostWith(['Foggy pier'])
    await host.works.draft({ kind: 'piece', title: 'A long walk in the fog', document: {} })
    expect(await nearest('the foggy one', host)).toEqual(['foggy-pier'])
    // A slip in its name does, also where something else has a word of that.
    await host.works.keep(workOf('Long road'), [])
    expect(await nearest('a-long-walk-in-the-fgo', host)).toEqual([
      ...['long-road', 'a-long-walk-in-the-fog'],
    ])
  })

  it('is told nothing of what was turned down, where it is like nothing', async () => {
    const host = await hostWith(['Foggy road', 'sound'], ['Foggy pier', 'sound'])
    await say(host, { reject: ['foggy-road@1'], said: 'never that one' })
    const { text } = await callTool(makeReel, { of: 'blorptangle' }, host)
    expect(text).toMatch(/ There is: foggy-pier\.$/)
    await say(host, { reject: ['foggy-pier@1'], said: 'nor that' })
    const { text: none } = await callTool(makeReel, { of: 'blorptangle' }, host)
    expect(none).toMatch(/^There is nothing named "blorptangle"\./)
    expect(none).not.toMatch(/There is: |Nearest|foggy/)
  })

  it('leads to what was turned down only where that can be spoken of again', async () => {
    const host = await hostWith(['Foggy roof', 'sound'], ['Foggy road', 'sound'])
    await say(host, { reject: ['foggy-road@1'], said: 'never that one' })
    expect(await nearest('the foggy one', host, measureAudio)).toEqual(['foggy-roof'])
    expect(await nearest('the foggy one', host)).toEqual(['foggy-road', 'foggy-roof'])
  })
})

describe('a search for a sound by the words of a title', () => {
  const library = libraryOf({
    '/home/me/Packs': [listed('Field/Foggy Pier.wav', { number: 1, seconds: 9 })],
  })
  const find = async (args: JsonObject, host: ToolHost): Promise<string> =>
    (await callTool(findSoundsTool, args, host)).text
  const lineOf = (names: string): string =>
    `"from":"made" finds what was made here with these words in its title: ${names}.`
  const START = '"from":"made" finds'

  it('says what was made here under it, and what finds that', async () => {
    const host = await hostWith(...FOGGY)
    const text = await find({ text: 'the foggy pier' }, host)
    expect(text.split('\n\n')).toContain(lineOf('foggy-pier@2 and reel-of-foggy-pier@1'))
    // The call finds them.
    const found = await find({ text: 'the foggy pier', from: 'made' }, host)
    for (const name of ['foggy-pier@2', 'reel-of-foggy-pier@1']) {
      expect(found).toContain(`\n- ${name} "`)
    }
  })

  it('says it where nothing else has to do with the words, and not that nothing has', async () => {
    const host = await hostWith(['Zibble'])
    expect(await find({ text: 'zibble' }, host)).toBe(
      [
        'Nothing is really that. A "kind" alone lists what comes with Live Mix.',
        lineOf('zibble@1'),
      ].join('\n\n'),
    )
  })

  it.each<[string, JsonObject]>([
    ['of a kind', { kind: 'one-shot' }],
    ['of a length', { seconds: [0, 20] }],
    ['for the tempo of a piece', { tempo: 90 }],
    ['for the key of a piece', { key: 'C minor' }],
    ['in a folder', { in: 'Field' }],
    ['like another', { like: 'Foggy Pier' }],
    ["among a person's own", { from: 'library' }],
    ['among what comes with the package', { from: 'built-in' }],
  ])('says nothing of it to who looks for a sound %s', async (_, args) => {
    const host = { ...(await hostWith(...FOGGY)), library }
    expect(await find({ text: 'foggy pier', ...args }, host)).not.toContain(START)
    expect(await find({ text: 'foggy pier' }, host)).toContain(START)
  })

  it('says nothing of what has one of the words alone, or none in its title', async () => {
    const host = hostOf()
    const { document, ...its } = workOf('Slow evening')
    await host.works.keep({ ...its, document: { ...document, tags: ['foggy', 'pier'] } }, [])
    await host.works.keep(workOf('Foggy road'), [])
    expect(await find({ text: 'foggy pier' }, host)).not.toContain(START)
    // "The" and "one" are words of a title that say nothing of it.
    await host.works.keep(workOf('The one'), [])
    expect(await find({ text: 'the one' }, host)).not.toContain(START)
  })

  it('tells of a sound that was made here with the others, and not again', async () => {
    const host = await hostWith(['Foggy pier', 'sound'], ['Foggy pier'])
    const text = await find({ text: 'foggy pier' }, host)
    expect(text).toContain('Made here before:\n- foggy-pier@1 "Foggy pier": a sound')
    expect(text).toContain(lineOf('foggy-pier-2@1'))
  })

  it('names four of them at most, the pieces first, and says how many more there are', async () => {
    const host = await hostWith(
      ...[1, 2, 3, 4].map((number): Made => [`Zibble ${number}`]),
      ['Reel of Zibble', 'reel'],
      ['Trial of zibble', 'trial'],
    )
    expect(await find({ text: 'zibble' }, host)).toContain(
      lineOf('zibble-4@1, zibble-3@1, zibble-2@1, zibble-1@1 and 2 more'),
    )
  })

  it('leaves out what was turned down of it, and says so', async () => {
    const host = await hostWith(['Foggy cuts', 'rehearsal'], ['Foggy pier'], ['Foggy pier'])
    await say(host, { reject: ['foggy-pier@2'], said: 'never that one' })
    const text = await find({ text: 'foggy pier' }, host)
    expect(text).toContain(lineOf('foggy-pier@1'))
    expect(text).toContain(
      '1 was left out, because it was rejected: foggy-pier@2 "Foggy pier" ("never that one").',
    )
  })
})
