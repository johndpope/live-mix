// What a part of a piece gets that asks in words, where a person said no to
// what comes nearest to them: the next one there is, and word of what was passed
// over. What is named is played, whatever was said of it.

import { beforeAll, describe, expect, it, vi } from 'vitest'

import { type PlanarAudio } from '../../core/render/encode'
import {
  dying,
  harmonics,
  hertz,
  noise,
  RATE,
  shaped,
  tone,
} from '../../library/__tests__/fixtures/made-audio'
import { inline, type Workers } from '../jobs'
import { type FoundSound } from '../piece'
import { describeSoundsTool } from '../tools/describe-sounds'
import { soundFinder } from '../tools/finder'
import { type ToolHost } from '../tools/host'
import { type ToolLibrary } from '../tools/library'
import { makeMusic } from '../tools/make-music'
import { makeSound } from '../tools/make-sound'
import { readRejections, type SaidOfSounds } from '../tools/rejections'
import { callTool } from '../tools/tool'
import { trySounds } from '../tools/try-sounds'
import { readAssetsFromSource } from './support'
import { type Filed, filed, hostOf, libraryOf, listed } from './tools-support'
import { workOf } from './works-cases'

// The first words that are asked load all that can be found by words, and some open the packs.
vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)

const audioOf = (samples: Float32Array): PlanarAudio => ({ channels: [samples], sampleRate: RATE })
const struck = (pitch: number, seconds = 0.5): PlanarAudio =>
  audioOf(shaped(tone(seconds, hertz(pitch), harmonics(1, 5)), dying(seconds / 2)))
/** A hit, and another one for each number. */
const hit = (number: number): PlanarAudio => audioOf(shaped(noise(0.2, 0.5, number), dying(0.1)))
const hits = (folder: string, names: readonly string[], from: number): Filed[] =>
  names.map((name, index) => filed(`${folder}/${name}.wav`, hit(from + index)))

type Said = Partial<SaidOfSounds>
const reject = (names: readonly string[], more: Said = {}): Said => ({ reject: names, ...more })

/** A host on which a person said this of sounds. */
async function after(said: readonly Said[], over: Partial<ToolHost> = {}): Promise<ToolHost> {
  const host = hostOf(over)
  for (const each of said) {
    const read = await readRejections({ when: '2031-04-05T06:07:08Z', ...each }, host)
    if ('wrong' in read) throw new Error(read.wrong.join('\n'))
    await read.keep()
  }
  return host
}

const found = (host: ToolHost, asked: string): Promise<FoundSound> => soundFinder(host).find(asked)

/** What a part gets that asks for this: the sound by its id, with its preset, and what is said of it. */
async function taken(host: ToolHost, asked: string) {
  const its = await found(host, asked)
  if ('wrong' in its) throw new Error(its.wrong)
  return { id: its.sound.id, preset: its.preset, name: its.sound.name, said: its.said ?? '' }
}

const PIANOS = '/home/me/Pianos'
const NOTES = ['C2', 'E2', 'G#2', 'C3', 'E3', 'G#3', 'C4', 'E4', 'G#4', 'C5', 'E5', 'G#5']
const UPRIGHT = filed('Room/Upright Piano.wav', struck(60, 1))
const TWELVE = NOTES.map((note, index) =>
  filed(`Old Piano/Piano ${note}.wav`, struck(36 + 4 * index)),
)
/** Both pianos. What is said of a sound can stand in its library too, so each host has one of its own. */
const pianos = (): ToolLibrary => libraryOf({ [PIANOS]: [...TWELVE, UPRIGHT] })

describe('a piece that asks for a piano, where a folder of twelve was rejected', () => {
  const upright = UPRIGHT.found.id
  const FOLDER = reject(['Old Piano'], { whole: 'folder', said: 'tinny, like a toy' })

  const told = async (host: ToolHost, sound: string): Promise<string> => {
    const piece = {
      ...{ title: 'One bar', tempo: 240, parts: { keys: { sound } } },
      sections: { A: { bars: 1, play: { keys: 'C4:2 E4:2' } } },
    }
    const { text, failed } = await callTool(makeMusic, { piece, check: true }, host)
    if (failed) throw new Error(text)
    return text
  }

  it('plays the other one, and says which was passed over and why', async () => {
    const before = await taken(hostOf({ library: pianos() }), 'piano')
    expect(before).toMatchObject({ name: 'Piano', said: '' })
    const host = await after([FOLDER], { library: pianos() })
    const said = `"piano" would be ${before.id} "Piano", which was rejected with the folder "Old Piano" ("tinny, like a toy"): keep_verdict {"allow":["${before.id}"]} offers it again. The next nearest was taken: ${upright} ("Upright Piano")`
    expect(await taken(host, 'piano')).toMatchObject({ id: upright, said })
    expect(await told(host, 'piano')).toContain(`- parts.keys.sound: ${said}\n`)
    // It is not said to be played all the same, since it is not.
    expect(await told(host, 'piano')).not.toContain('played all the same')
  })

  it.each(['Piano', 'PIANO', ' piano '])(
    'plays the other one however the word is written: %j',
    async (asked) => {
      const host = await after([FOLDER], { library: pianos() })
      const its = await taken(host, asked)
      expect(its.id).toBe(upright)
      expect(its.said).toContain('"Piano", which was rejected with the folder "Old Piano"')
    },
  )

  it('plays it as well where the instrument was rejected that the twelve make', async () => {
    const { id } = await taken(hostOf({ library: pianos() }), 'piano')
    const its = await taken(await after([reject(['Piano'])], { library: pianos() }), 'piano')
    expect(its.id).toBe(upright)
    expect(its.said).toContain(
      `"piano" would be ${id} "Piano", which was rejected (no reason was given): keep_verdict {"allow":["${id}"]} offers it again. `,
    )
  })

  it('has one that comes with the package where nothing of the library is left', async () => {
    const host = await after([FOLDER, reject([upright])], { library: pianos() })
    const its = await taken(host, 'piano')
    expect(its.id).not.toMatch(/^lib:/)
    expect(its.said).toMatch(
      /^"piano" would be lib:\w+ "Piano", which was rejected with the folder "Old Piano" \(.*\): .* The next nearest was taken: [a-z]/,
    )
  })

  it('is told of the other one alone where it asks for a version that nobody made', async () => {
    const near = async (host: ToolHost): Promise<string> => {
      const its = await found(host, 'piano@7')
      return 'wrong' in its ? (its.near ?? []).join(', ') : 'found'
    }
    expect(await near(hostOf({ library: pianos() }))).toContain(' ("Piano"), ')
    const host = await after([FOLDER], { library: pianos() })
    expect(await near(host)).toBe(`${upright} ("Upright Piano")`)
  })

  it('has it again once that is lifted', async () => {
    const host = await after([FOLDER, { allow: [`${PIANOS}/Old Piano`] }], { library: pianos() })
    expect(await taken(host, 'piano')).toEqual(await taken(hostOf({ library: pianos() }), 'piano'))
  })

  it('plays what is named by its id or by more than the word for its kind, and is told so', async () => {
    const { id } = await taken(hostOf({ library: pianos() }), 'piano')
    const host = await after([FOLDER, reject(['Upright Piano'])], { library: pianos() })
    const names = [id, 'Old Piano/Piano', 'Piano C4', 'Upright Piano', 'upright-piano.wav', upright]
    for (const name of names) {
      const its = await taken(host, name)
      expect(its).toEqual(await taken(hostOf({ library: pianos() }), name))
      expect(await told(host, name)).toMatch(
        /it is played all the same:\n- parts\.keys\.sound: lib:\w+ ".*" was rejected/,
      )
    }
  })
})

describe('words for something a person has', () => {
  const SNARES = '/home/me/Snares'

  it('lead to the next that is as much what they say, and then to what comes with the package', async () => {
    const names = ['Snare Dusty', 'Dusty Snare Two', 'Snare Three Dusty', 'Dusty Snare Four']
    const library = libraryOf({ [SNARES]: hits('One', names, 1) })
    const asked = 'a dusty snare'
    const host = hostOf({ library })
    const seen: string[] = []
    while (seen.length < names.length) {
      const its = await taken(host, asked)
      expect(its.id).toMatch(/^lib:/)
      expect(seen).not.toContain(its.id)
      seen.push(its.id)
      const read = await readRejections({ reject: [its.id], said: 'no', when: 'now' }, host)
      if ('keep' in read) await read.keep()
    }
    const last = await taken(host, asked)
    expect(last.id).not.toMatch(/^lib:/)
    // It is told of the one that comes nearest, and not of all four.
    expect(last.said).toContain(`"${asked}" would be ${seen[0]} `)
    expect(last.said.match(/lib:/g)).toHaveLength(2)
  })

  it('lead away from what lies beside a rejected one, where something else is as near', async () => {
    const library = libraryOf({
      [SNARES]: [
        ...hits('One', ['Snare Bright', 'Snare Old'], 1),
        ...hits('Two', ['Snare Dark'], 3),
      ],
    })
    expect(await taken(hostOf({ library }), 'a snare')).toMatchObject({ name: 'Snare Bright' })
    const host = await after([reject(['Snare Old'])], { library })
    const its = await taken(host, 'a snare')
    expect(its.name).toBe('Snare Dark')
    // What would have been taken was not rejected.
    expect(its.said).toBe(
      `"a snare" is the name of no sound, and the nearest to it in the library was taken: ${its.id} ("Snare Dark")`,
    )
  })

  it('lead away from it where it lies in another folder too, which was rejected', async () => {
    // Of a folder that it is not offered from any more nobody asks what lies beside it there.
    const library = libraryOf({
      [SNARES]: [
        ...hits('Old', ['Snare Bright'], 1),
        ...hits('One', ['Snare Bright', 'Snare Old'], 1),
        ...hits('Two', ['Snare Dark'], 3),
      ],
    })
    const host = await after([reject(['Old'], { whole: 'folder' })], { library })
    expect(await taken(host, 'a snare')).toMatchObject({ name: 'Snare Bright' })
    const both = [reject(['Old'], { whole: 'folder' }), reject(['Snare Old'])]
    expect(await taken(await after(both, { library }), 'a snare')).toMatchObject({
      name: 'Snare Dark',
    })
  })

  it('lead to it all the same before what is only of its kind, however much was rejected beside it', async () => {
    const old = Array.from({ length: 30 }, (_, index) => `Cello Old ${index + 1}`)
    const others = ['Viola', 'Viola Dark', 'Violin', 'Violin Dark']
    const library = libraryOf({
      [SNARES]: [...hits('One', ['Cello Bright', ...old], 1), ...hits('Two', others, 50)],
    })
    const host = await after([reject(old)], { library })
    expect(await taken(host, 'a cello')).toMatchObject({ name: 'Cello Bright' })
  })

  it('take one that is there before all that are not, also where it lies beside a rejected one', async () => {
    const gone = hits('Two', ['Snare Dark', 'Snare Dull', 'Snare Dry'], 3)
    const library = libraryOf({
      [SNARES]: [
        ...hits('One', ['Snare Bright', 'Snare Old'], 1),
        ...gone.map(({ found }) => ({
          found: { ...found, place: { ...found.place, away: true } },
        })),
      ],
    })
    const host = await after([reject(['Snare Old'])], { library })
    expect(await taken(host, 'a snare')).toMatchObject({ name: 'Snare Bright' })
  })

  it('are told what comes near without what was rejected, where nothing is what they say', async () => {
    const [vox, other] = hits('Voices', ['Vox 12', 'Vox 13'], 1)
    const library = libraryOf({ [SNARES]: [vox, other] })
    const near = async (host: ToolHost): Promise<string> => {
      const its = await found(host, 'acapella')
      return 'near' in its ? (its.near ?? []).join(', ') : ''
    }
    expect(await near(hostOf({ library }))).toContain('"Vox 12"')
    const host = await after([reject(['Vox 12'])], { library })
    expect(await near(host)).not.toContain('"Vox 12"')
    expect(await near(host)).toContain('"Vox 13"')
    // Nothing would have been taken for it before, so none was passed over.
    expect(await found(host, 'acapella')).toMatchObject({
      wrong: 'there is no sound "acapella" here',
    })
  })
})

describe('a name that is much like that of something made here', () => {
  it('is near to it, and no longer once that was rejected', async () => {
    const host = hostOf()
    await host.works.keep(workOf('Zigzag', 1, 'sound'), [struck(60)])
    const near = async (its: ToolHost): Promise<readonly string[]> => {
      const none = await found(its, 'zigzaag')
      return 'near' in none ? (none.near ?? []) : []
    }
    expect(await near(host)).toContain('zigzag')
    const later = await after([reject(['zigzag@1'])], { works: host.works })
    expect(await near(later)).not.toContain('zigzag')
  })
})

describe('a name in a layer of a sound that is no name of anything', () => {
  it('is told as that, and not as a rejected sound that its words lie near', async () => {
    const door = filed('Doors/Hall Door.wav', hit(1))
    const library = libraryOf({ '/home/me/Doors': [door] })
    const host = await after([reject([door.found.id])], { library })
    const layer = await soundFinder(host, { namesAreNames: true }).find('old-hall-door')
    const none = expect.stringMatching(/^there is no sound "old-hall-door" here\./) as string
    expect(layer).toMatchObject({ wrong: none })
    // As words it would have been that one.
    const { said } = await taken(host, 'old hall door')
    expect(said).toContain('"old hall door" would be ')
    expect(said).toContain('"Hall Door", which was rejected')
  })
})

describe('a sound that is not where it was', () => {
  it('is told what is near to it without what was rejected, in a piece and where all is told of it', async () => {
    const gone = listed('Dry/Snare Dry 01.wav', { number: 1 })
    const others = hits('Dry', ['Snare Dry 02', 'Snare Dry 03', 'Snare Dry 04'], 2)
    const ids = others.map((each) => each.found.id)
    const shelf = libraryOf({ '/home/me/Snares': [gone, ...others] })
    const library: ToolLibrary = {
      ...shelf,
      // A library says which of the others are like it.
      missing: (id) =>
        id === gone.found.id
          ? Promise.resolve({ said: '"Snare Dry 01" is not where it was', near: ids })
          : shelf.missing(id),
    }
    const near = async (host: ToolHost): Promise<readonly (readonly string[])[]> => {
      const its = await found(host, 'Snare Dry 01')
      const { text } = await callTool(describeSoundsTool, { sounds: ['Snare Dry 01'] }, host)
      const line = text.split('\n').find((each) => each.includes('it cannot be played now'))
      const told = 'near' in its ? (its.near ?? []).join() : ''
      return [told, line ?? ''].map((each) => each.match(/lib:\w+/g) ?? [])
    }
    expect(await near(hostOf({ library }))).toEqual([ids, ids])
    const [first, ...left] = ids
    expect(await near(await after([reject([first])], { library }))).toEqual([left, left])
  })
})

describe('a name that several sounds have', () => {
  it('is that of the one that was not rejected', async () => {
    const [one, other] = [filed('One/Kick 1.wav', hit(1)), filed('Two/Kick 1.wav', hit(2))]
    const library = libraryOf({ '/home/me/Kicks': [one, other] })
    const first = await taken(hostOf({ library }), 'Kick 1')
    const host = await after([reject([first.id], { whole: 'folder' })], { library })
    const its = await taken(host, 'Kick 1')
    expect([one.found.id, other.found.id].filter((id) => id !== first.id)).toEqual([its.id])
    expect(its.said).toContain('2 sounds are called "Kick 1"')
    // The other one is not offered in its place, and how it is told that there is one.
    expect(its.said).toMatch(/and the one in ".*" was taken\. 1 more was rejected$/)
    // With both of them out it is a name as any other.
    const none = await after([reject([first.id, its.id])], { library })
    expect(await taken(none, 'Kick 1')).toMatchObject({ id: first.id })
  })

  it('has all told of the one that was not rejected', async () => {
    const both = [filed('One/Kick 1.wav', hit(1)), filed('Two/Kick 1.wav', hit(2))]
    const library = libraryOf({ '/home/me/Kicks': both })
    const told = async (host: ToolHost): Promise<string> =>
      (await callTool(describeSoundsTool, { sounds: ['Kick 1'] }, host)).text
    for (const { found: no } of both) {
      const [left] = both.filter(({ found: its }) => its.id !== no.id)
      const text = await told(await after([reject([no.id])], { library }))
      expect(text.startsWith(`${left.found.id} "Kick 1", in the library:\n`)).toBe(true)
      expect(text).toMatch(/2 sounds are called "Kick 1", .* was taken\. 1 more was rejected$/m)
    }
  })
})

describe('words for something that comes with the package', () => {
  it.each<[asked: string, no: string, was: string, next: string, lift: string]>([
    [
      ...(['an accordion', 'organ: Accordion'] as const),
      ...(['organ with the preset "Accordion"', 'organ with the preset "Harmonium"'] as const),
      'organ: Accordion',
    ],
    // A sound effect can be nearer than the next instrument.
    [
      ...(['static', 'shortwave: Storm static'] as const),
      ...(['shortwave with the preset "Storm static"', 'radio-static'] as const),
      'shortwave: Storm static',
    ],
  ])('%s: lead to the next, where %s was rejected', async (asked, no, was, next, lift) => {
    const before = await taken(hostOf(), asked)
    expect(before.said).toContain(`was taken: ${was}`)
    const { said } = await taken(await after([reject([no], { said: 'it wheezes' })]), asked)
    expect(said).toBe(
      `"${asked}" would be ${was}, which was rejected ("it wheezes"): keep_verdict {"allow":["${lift}"]} offers it again. The next nearest was taken: ${next}`,
    )
  })

  it('lead to another sound effect, and the one that is passed over is not made for it', async () => {
    const made: string[] = []
    const workers: Workers = {
      width: 1,
      run: (name, input, run) => {
        made.push(JSON.stringify(input))
        return inline.run(name, input, run)
      },
    }
    const asked = 'footsteps on gravel'
    const host = await after([reject(['footstep-gravel'], { said: 'too sharp' })], { workers })
    const its = await taken(host, asked)
    expect(its.id).toMatch(/^footstep-(?!gravel)/)
    expect(its.said).toBe(
      `"${asked}" would be footstep-gravel "Step on gravel", which was rejected ("too sharp"): keep_verdict {"allow":["footstep-gravel"]} offers it again. The next nearest was taken: ${its.id}`,
    )
    expect(made.length).toBeGreaterThan(0)
    expect(made.filter((each) => each.includes('gravel'))).toEqual([])
  })

  it('lead to another of a pack', async () => {
    const first = await taken(hostOf(), 'oboe')
    const its = await taken(await after([reject([first.id])]), 'oboe')
    expect(its.id).not.toBe(first.id)
    expect(its.name).toMatch(/oboe/i)
    expect(its.said).toContain(`"oboe" would be ${first.id} "${first.name}", which was rejected`)
  })

  it('lead nowhere where nothing else is near, and say what was passed over', async () => {
    const host = await after([reject(['organ'], { said: 'no organs' })])
    const its = await found(host, 'accordion')
    expect(its).toMatchObject({
      wrong:
        '"accordion" would be organ with the preset "Accordion", which was rejected with organ "Reed Organ" ("no organs"): keep_verdict {"allow":["organ: Accordion"]} offers it again. Beside it, there is no sound "accordion" here',
    })
    const near = 'near' in its ? (its.near ?? []) : []
    expect(near.length).toBeGreaterThan(0)
    expect(near.filter((each) => /^organ\b/.test(each))).toEqual([])
  })

  it('are the name of what is called just so, which is played', async () => {
    const before = await taken(hostOf(), 'whale song')
    expect(before.id).toBe('whale-song')
    expect(await taken(await after([reject(['whale-song'])]), 'whale song')).toEqual(before)
    // A name is one however it is written.
    const quiet = await after([reject(['door-close'])])
    for (const name of ['door-close', 'door close', 'Door-Close', 'Door closes']) {
      const its = await taken(quiet, name)
      expect(its.id).toBe('door-close')
      expect(its.said).not.toContain('would be')
    }
    expect((await taken(quiet, 'a door that closes')).id).not.toBe('door-close')
    const bare = await after([reject(['felt-piano: Bare'])])
    for (const name of ['Felt Piano: Bare', 'felt-piano: Bare']) {
      expect(await taken(bare, name)).toMatchObject({ id: 'felt-piano', preset: 'Bare' })
      expect((await taken(bare, name)).said).not.toContain('was rejected')
    }
  })
})

describe('whoever else finds a sound by words', () => {
  it('passes over a kit with its preset', async () => {
    const asked = 'a muffled drum kit'
    expect(await taken(hostOf(), asked)).toMatchObject({ id: 'drum-kit', preset: 'Muffled' })
    const host = await after([reject(['drum-kit: Muffled'], { said: 'boxy' })])
    const its = await taken(host, asked)
    expect([its.id, its.preset]).not.toEqual(['drum-kit', 'Muffled'])
    expect(its.said).toContain(
      `"${asked}" would be drum-kit with the preset "Muffled", which was rejected ("boxy"): keep_verdict {"allow":["drum-kit: Muffled"]} offers it again.`,
    )
    const { text, data } = await callTool(trySounds, { sounds: [asked], as: 'drums' }, host)
    expect(text).toContain(its.said)
    expect(data).toMatchObject({ sounds: [{ id: its.id, preset: its.preset }] })
  })

  it('passes over the same', async () => {
    const names = ['Snare Dusty', 'Dusty Snare Two']
    const library = libraryOf({ '/home/me/Hits': hits('One', names, 1) })
    const asked = 'a dusty snare'
    const first = await taken(hostOf({ library }), asked)
    const host = await after([reject([first.id], { said: 'boxy' })], { library })
    const { id } = await taken(host, asked)
    const said = `"${asked}" would be ${first.id} "${first.name}", which was rejected ("boxy")`

    const trial = await callTool(trySounds, { sounds: [asked] }, host)
    expect(trial.text).toContain(`1. ${id} `)
    expect(trial.text).toContain(said)
    const sound = { title: 'Crack', layers: { hit: { kind: 'recorded', sound: asked } } }
    const effect = await callTool(makeSound, { sound, check: true }, host)
    expect(effect.failed).toBeFalsy()
    expect(effect.text).toContain(`- layers.hit.sound: ${said}`)
  })
})

describe('where nothing was rejected', () => {
  it('words lead where they lead without records', async () => {
    for (const asked of [
      'piano',
      'accordion',
      'footsteps on gravel',
      'whale song',
      'nothing such',
    ]) {
      const [kept, none] = await Promise.all([
        found(hostOf({ library: pianos() }), asked),
        found(hostOf({ library: pianos(), records: undefined }), asked),
      ])
      expect(JSON.stringify(kept)).toBe(JSON.stringify(none))
    }
  })
})

describe('what was rejected', () => {
  it('is read once for all the parts of a piece', async () => {
    const host = await after([reject(['Upright Piano'])], { library: pianos() })
    const { records } = host
    if (!records) throw new Error('the host has no records')
    let read = 0
    const all: typeof records.all = (kind) => {
      read += 1
      return records.all(kind)
    }
    const finder = soundFinder({ ...host, records: { ...records, all } })
    await Promise.all(['piano', 'a piano', 'accordion'].map((asked) => finder.find(asked)))
    expect(read).toBe(1)
  })
})
