// What a call to make_instrument is told where something in it is wrong: all of
// it at once, where it stands, and with what would be right. Nothing is made.

import { mkdir, readdir, readFile, rm, truncate, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { hostOf } from '../../headless/__tests__/tools-support'
import { soundOf, workOf } from '../../headless/__tests__/works-cases'
import { addSounds } from '../../headless/tools/add-sounds'
import { makeInstrument } from '../../headless/tools/make-instrument'
import { callTool } from '../../headless/tools/tool'
import {
  harmonics,
  hertz,
  laid,
  noise,
  shaped,
  thump,
  tone,
} from '../../library/__tests__/fixtures/made-audio'
import { pluck } from '../../library/instruments/__tests__/made-plucks'
import { type Attic, atticOf, beat, plainly, RECORDINGS, song } from './instrument-kit'
import { wavHead } from './library-kit'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 60_000 })

/** One note that is held for five seconds and begun anew every `every` of them, which can be as even as a beat. */
const blown = (every: number) => (): Float32Array =>
  shaped(
    tone(
      5.1,
      hertz(57),
      harmonics(1, 8).map(([ratio, gain]) => [ratio, 0.3 * gain]),
    ),
    (at) => (at > every / 2 ? Math.min(1, 0.05 + (at % every) / 0.03) : Math.min(1, at / 0.02)),
  )

/** What lies in one folder in two kinds of files. */
const TWICE = ['oak', 'elm', 'ash', 'fir', 'yew'] as const

let attic: Attic

beforeAll(async () => {
  attic = await atticOf({
    ...RECORDINGS,
    'Loops/Attic Beat 120.wav': beat,
    'Takes/whole evening.wav': song,
    'Takes/two strokes.wav': () =>
      laid(
        22,
        [0.5, 12].map((at) => [at, thump(160, 52, 0.4)]),
      ),
    'Takes/rattle.wav': () =>
      laid(
        3,
        [0.1, 0.42, 0.66, 1.05, 1.31, 1.72, 1.93, 2.4, 2.62].map((at) => [
          at,
          shaped(noise(0.25, 0.3), (sec) => Math.exp(-sec / 0.05)),
        ]),
      ),
    'Takes/blown.wav': blown(1.3),
    'Takes/hiss.wav': () => noise(4, 0.05, 5),
    'Loops/Attic Air Loop 120.wav': () => noise(4, 0.05, 6),
    'Takes/blown again.wav': blown(1.7),
    'Takes/one chord.wav': () =>
      laid(
        1.6,
        [48, 52, 55].map((key) => [0.1, pluck({ key, rings: 1.2 }, 1.5)]),
      ),
    'Other/BD 04.wav': () => thump(120, 45, 0.3),
    'Other/moved.wav': () => shaped(noise(0.2, 0.3, 7), (at) => Math.exp(-at / 0.03)),
    ...Object.fromEntries(
      TWICE.flatMap((name, n) =>
        ['wav', 'bwf'].map((ending, i) => [
          `Twice/${name}.${ending}`,
          () => shaped(noise(0.2, 0.3, 8 + 2 * n + i), (at) => Math.exp(-at / 0.03)),
        ]),
      ),
    ),
  })
  await attic.call({
    name: 'attic machine',
    drums: { kick: 'Machine/BD 04', snare: 'SD 1', 'open hat': 'OH 1' },
  })
  await attic.call({ name: 'evening guitar', notes: { E2: 'low e', D3: 'open d' } })
})
afterAll(() => attic.close())

const made = () => readdir(join(attic.base, 'home/instruments'))

/** What a call that makes nothing is told, without its first line where that only counts. */
async function wrong(sent: JsonObject): Promise<string[]> {
  const before = await made()
  const answer = await attic.call(sent)
  expect(answer.failed, answer.text).toBe(true)
  expect(await made()).toEqual(before)
  const [head, ...lines] = plainly(answer.text, attic.base).split('\n')
  const mended = lines.indexOf('filled in or mended:')
  const those = mended < 0 ? lines : lines.slice(0, mended)
  if (!head.startsWith('Nothing was made: ')) return [head, ...lines]
  expect(head).toBe(
    those.length === 1
      ? 'Nothing was made: one thing is wrong.'
      : `Nothing was made: ${those.length} things are wrong.`,
  )
  return lines
}

const drums = (its: JsonObject) => wrong({ name: 'new machine', drums: its })

describe('a recording', () => {
  it('that does not exist is told with those that are like it', async () => {
    expect(await drums({ kick: 'BD 44', snare: 'SD 1' })).toEqual([
      '- drums.kick: the library has no recording called "BD 44". find_sounds finds one by words, and add_sounds with the folder it lies in takes it in or tells why it was passed over. Nearest: lib:… ("BD 04"), lib:… ("BD 04").',
    ])
    expect(await drums({ kick: 'lib:aaaaaaaaaaaa' })).toEqual([
      '- drums.kick: the library has nothing with the id lib:…. find_sounds finds one by words, and add_sounds with the folder it lay in takes it in again',
    ])
    // One of those is taken as it is written there, and only the other is wrong.
    const { text } = await attic.call({ name: 'new machine', drums: { kick: 'BD 44' } })
    const [near] = / Nearest: (lib:\S+ \("BD 04"\))/.exec(text)?.slice(1) ?? []
    expect(await drums({ kick: near, snare: 'lib:aaaaaaaaaaaa' })).toEqual([
      '- drums.snare: the library has nothing with the id lib:…. find_sounds finds one by words, and add_sounds with the folder it lay in takes it in again',
    ])
  })

  it('that does not exist is told with what is written most like it first, by the folder before it', async () => {
    const nearest = async (snare: string): Promise<string | undefined> => {
      const { text } = await attic.call({ name: 'new machine', drums: { snare } })
      return / Nearest: (lib:\S+)/.exec(text)?.[1]
    }
    const lying = async (folder: string, named: string): Promise<string> => {
      const { hits } = await attic.library.search({ named, within: { path: folder } })
      return hits[0].entry.id
    }
    // All that is called so is a snare by its letters, and a kick is one of two with that name.
    expect(await nearest('SD 11')).toBe(await lying('Machine', 'SD 1'))
    expect(await nearest('SD 22')).toBe(await lying('Machine', 'SD 2'))
    expect(await nearest('Machine/BD 44')).toBe(await lying('Machine', 'BD 04'))
    expect(await nearest('Other/BD 44')).toBe(await lying('Other', 'BD 04'))
  })

  it('that is longer than any sound of a library is told with what says so', async () => {
    const folder = join(attic.base, 'sounds/Evenings')
    const bytes = 40 * 60 * 8000 * 2
    await mkdir(folder)
    // Forty minutes, of which nothing but the head is on the disk.
    await writeFile(join(folder, 'forty minutes.wav'), wavHead(bytes, 8000, 1, 2))
    await truncate(join(folder, 'forty minutes.wav'), 44 + bytes)
    await attic.library.add(folder)
    expect(await wrong({ name: 'evening', of: 'forty minutes' })).toEqual([
      '- of: the library has no recording called "forty minutes". find_sounds finds one by words, and add_sounds with the folder it lies in takes it in or tells why it was passed over',
    ])
    const { text } = await callTool(addSounds, { folder }, attic.host)
    expect(text).toContain('"forty minutes.wav". These are longer than ten minutes')
  })

  it('that is a loop, or a whole song, is told with a stroke of it and what finds the others', async () => {
    expect(await drums({ kick: 'Attic Beat 120', snare: 'whole evening' })).toEqual([
      '- drums.kick: "Attic Beat 120" is a loop of 4 s with 8 strokes heard in it, and a drum is one stroke, such as {"sound":"Attic Beat 120","from":0,"to":0.49}. {"name":"new machine","of":"Attic Beat 120","check":true} tells the drums in it, where it plays drums',
      '- drums.snare: "whole evening" is 24 s long with 40 strokes heard in it, and a drum is one stroke, such as {"sound":"whole evening","from":0.38,"to":0.96}. {"name":"new machine","of":"whole evening","check":true} tells the drums in it, where it plays drums',
    ])
    // So few strokes for so long are no beat, and nothing tells which drums are in it.
    expect(await drums({ kick: 'two strokes' })).toEqual([
      '- drums.kick: "two strokes" is 22 s long with 2 strokes heard in it, and a drum is one stroke, such as {"sound":"two strokes","from":0.49,"to":2.49}. find_sounds finds one by words',
    ])
    // The stroke that it was told of is taken.
    const stroke = { sound: 'Attic Beat 120', from: 0, to: 0.49 }
    const answer = await attic.call({ name: 'a', drums: { kick: stroke }, check: true })
    expect(answer.failed, answer.text).toBeUndefined()
  })

  it('that is a roll is told with a stroke of it, and with what takes it whole', async () => {
    expect(await drums({ shaker: 'rattle' })).toEqual([
      '- drums.shaker: "rattle" is 3 s long with 9 strokes heard in it, and a drum is one stroke, such as {"sound":"rattle","from":0.09,"to":0.41}. {"name":"new machine","of":"rattle","check":true} tells the drums in it, where it plays drums. {"sound":"rattle","from":0} takes it whole',
    ])
    const whole = { shaker: { sound: 'rattle', from: 0 } }
    const answer = await attic.call({ name: 'a', drums: whole, check: true })
    expect(answer.failed, answer.text).toBeUndefined()
  })

  it('that holds one note is none, however evenly it swells', async () => {
    const sent = { name: 'winds', notes: { A3: ['blown', 'blown again'] }, check: true }
    const answer = await attic.call(sent)
    expect(answer.failed, answer.text).toBeUndefined()
    // As a drum it is what it sounds like: strokes that come to a beat.
    expect(await drums({ kick: 'blown again' })).toEqual([
      '- drums.kick: "blown again" is a loop of 5.1 s with 2 strokes heard in it, and a drum is one stroke, such as {"sound":"blown again","from":1.71,"to":3.41}. {"name":"new machine","of":"blown again","check":true} tells the drums in it, where it plays drums',
    ])
  })

  it('of drums makes no instrument with notes, and is told with the kit that is in it', async () => {
    const [line] = await wrong({ name: 'beat machine', of: 'Attic Beat 120' })
    const [, kit] =
      /A kit of what seems to be struck by itself in it, where .* for one, is (\{.*\})$/.exec(
        line,
      ) ?? []
    expect(JSON.parse(kit)).toEqual({
      name: 'beat machine',
      drums: {
        kick: { sound: 'Attic Beat 120', from: expect.any(Number), to: expect.any(Number) },
        snare: { sound: 'Attic Beat 120', from: expect.any(Number), to: expect.any(Number) },
      },
    })
    const { text, failed } = await attic.call({ ...(JSON.parse(kit) as JsonObject), check: true })
    expect(failed, text).toBeUndefined()
  })

  it('with nothing in it that is a note alone is told with what its strokes are', async () => {
    expect(await wrong({ name: 'chords', of: 'one chord' })).toEqual([
      '- of: several notes sound at once in "one chord". A recording of single notes, each with some time to ring, gives an instrument',
    ])
    // What is held or rushes can be a note all the same.
    const whole = { name: 'air', notes: { C4: 'hiss' } }
    expect(await wrong({ name: 'air', of: 'hiss' })).toEqual([
      `- of: no stroke is heard in "hiss", which is as loud all along. As one note it is ${JSON.stringify(whole)}`,
    ])
    const { text } = await attic.call({ ...whole, check: true })
    expect(text).toMatch(/^"air" would be an instrument of 1 key out of one recording/)
    // Somebody called this one a loop, so it is no note.
    expect(await wrong({ name: 'air', of: 'Attic Air Loop 120' })).toEqual([
      '- of: no stroke is heard in "Attic Air Loop 120", which is as loud all along',
    ])
    expect(await wrong({ name: 'nothing', of: 'silence' })).toEqual([
      '- of: there is nothing to hear in "silence"',
    ])
    expect(await wrong({ name: 'nothing', of: ' ' })).toEqual([
      '- of: is "", where the name or the id of one recording is meant',
    ])
  })

  it('is one where all of its notes are played in it, and each of several is a note', async () => {
    const some = ['low e', 'a soft', 'open d']
    expect(await wrong({ name: 'some', of: some })).toEqual([
      '- of: is one recording in which somebody plays all of the notes. Recordings of one note each are "notes":["low e","a soft","open d"]',
    ])
    expect((await wrong({ name: 'some', of: [...some, 'a hard', 'low e'] }))[0]).toMatch(
      /are "notes":\["low e","a soft","open d","a hard",…\]$/,
    )
    expect(await wrong({ name: 'some', of: { sound: 'low e' } })).toEqual([
      '- of: is an object, where the name or the id of one recording is meant',
    ])
    // One in a list is that one.
    expect(await wrong({ name: 'some', of: ['silence'] })).toEqual([
      '- of: there is nothing to hear in "silence"',
    ])
  })

  it('with nothing to hear in it is no drum and no note', async () => {
    expect(await drums({ kick: 'silence', snare: 'SD 1' })).toEqual([
      '- drums.kick: there is nothing to hear in "silence"',
    ])
    expect(await wrong({ name: 'quiet', notes: ['silence', 'CH 1'] })).toEqual([
      '- notes: No sure note was heard in "CH 1", so it is left out. "notes" with its key takes it in: {"<its key>":"CH 1"}. There is nothing to hear in "silence", so it is left out.',
    ])
  })

  it('is no folder, and nothing that is made of recordings already', async () => {
    expect(await drums({ kick: 'Machine', snare: 'attic machine' })).toEqual([
      '- drums.kick: "Machine" is a folder, and a drum is a recording. sound_folders with {"in":"Machine"} tells what lies in it',
      '- drums.snare: "attic machine" is an instrument, and a drum is a recording, such as lib:… ("BD 04"), which is one of its own',
    ])
  })

  it('that several are called by the name of is told of, and one of them taken', async () => {
    const { text } = await attic.call({ name: 'b', drums: { kick: 'BD 04' }, check: true })
    expect(text).toMatch(
      /filled in or mended:\n- drums\.kick: 2 sounds are called "BD 04", and the one in ".*" was taken\. The others: lib:\S+ in "\w+"$/,
    )
  })

  it('that lies in two kinds of files beside each other is told by its file, and many such are told once', async () => {
    const said = await attic.said({
      name: 'b',
      drums: { kick: TWICE.slice(0, 3), snare: TWICE[3], clap: TWICE[4] },
      check: true,
    })
    const [, mended] = said.split('filled in or mended:\n')
    const lines = mended.split('\n')
    expect(lines).toHaveLength(4)
    lines.slice(0, 3).forEach((line, i) => {
      const file = `"Twice" as "${TWICE[i]}\\.(?:wav|bwf)"`
      expect(line).toMatch(
        new RegExp(
          `^- drums\\.kick\\[${i}\\]: 2 sounds are called "${TWICE[i]}", and the one in ${file} was taken\\. The others: lib:… in ${file}$`,
        ),
      )
    })
    const [, one] =
      /^- drums\.snare: 2 more names lead to a sound in the same way\. One file is meant by its folder and its name, such as "(Twice\/fir\.(?:wav|bwf))"$/.exec(
        lines[3],
      ) ?? []
    // Named so, it is that file and no other.
    expect(await attic.said({ name: 'b', drums: { kick: one }, check: true })).not.toContain(
      'mended',
    )
  })

  it('that has gone since is told with what finds it where it is now', async () => {
    const path = join(attic.base, 'sounds/Other/moved.wav')
    const [bytes] = await Promise.all([readFile(path), rm(path)])
    const [said] = await drums({ kick: 'moved' })
    await writeFile(path, bytes)
    expect(said).toMatch(
      /^- drums\.kick: "moved" cannot be played: its file was at ".*moved\.wav" and is not there any more\. .+ add_sounds looks through a folder, also through one that it knows\./,
    )
  })
})

describe('a drum or a key', () => {
  it('that is misspelled is asked for again, and one that nobody knows is taken by its name', async () => {
    expect(await drums({ snarre: 'SD 1', kick: 'BD 04' })).toContain(
      '- drums.snarre: is no drum. Was "snare" meant? A name of your own can be "snarre 1"',
    )
    const said = await attic.said({
      name: 'c',
      drums: { wobble: 'CP', snare: 'SD 1' },
      check: true,
    })
    expect(said).toContain('- wobble: "CP"')
    expect(said).toContain(
      '- drums.wobble: no drum is known by that word, so steps write "wobble" for it',
    )
    expect(said).toContain('{"steps":{"snare":"x... x...","wobble":".... x..."}}')
    expect(await drums({ kick: 'Machine/BD 04', '?!': 'SD 1' })).toEqual([
      '- drums.?!: is "?!", and the name of a drum has a letter or a digit in it',
    ])
  })

  it('is played by a name in a kit, and by a key in an instrument with notes', async () => {
    const said = [
      'is a key, and steps play the drums of a kit by their names, such as "kick", "snare" and "closed hat".',
      'Each lies on its key by itself. What is played by notes has "notes"',
    ].join(' ')
    expect(await drums({ C2: 'CP', 38: 'SD 1' })).toEqual([
      `- drums.38: ${said}`,
      `- drums.C2: ${said}`,
    ])
  })

  it('that is named twice has both in one list', async () => {
    expect(await wrong({ name: 'd', notes: { Eb3: 'low e', 'D#3': 'open d' } })).toEqual([
      '- notes.Eb3: "Eb3" and "D#3" are one key. Give it both in a list, which is played in turn: "Eb3":["low e","open d"]',
    ])
    expect(await drums({ snare: 'SD 1', SD: 'SD 2' })).toEqual([
      '- drums.SD: "snare" and "SD" are one drum. Give it both in a list, which is played in turn, or call one "snare 2"',
    ])
  })

  it('is told with all that is wrong in the call at once', async () => {
    const lines = await drums({
      ...{ kick: { sound: 'SD 2', cents: -8 }, snare: [], hat: 7, clap: { sound: 'CP', from: 9 } },
      tom: { sound: 'CP', from: 0.1, to: 0.05, level: 90 },
    })
    expect(lines).toHaveLength(6)
    expect(lines[0]).toBe(
      '- drums.kick.cents: "tune" takes them as a part of a half step: -8 cents are -0.08',
    )
    expect(lines.at(-1)).toBe('- drums.clap: begins 9 s into "CP", which is 0.2 s long')
  })
})

describe('a call', () => {
  it('that says nothing of what it is made of, or too much, is shown the ways there are', async () => {
    const ways = [
      '- {"name":"attic machine","drums":{"kick":"BD 04","snare":["SD 1","SD 2"]}} is a kit',
      '- {"name":"evening guitar","notes":{"E2":"low e","A2":"open a"}} has a recording on each key',
      '- {"name":"evening guitar","of":"guitar take 3"} is made of the notes that are played in one recording',
      '- {"from":"attic machine","change":{"drums":{"open hat":{"level":-2}}}} is a change to one that was made',
    ]
    expect(await wrong({ name: 'e' })).toEqual([
      'What the instrument is made of is not said:',
      ...ways,
    ])
    expect(await wrong({ name: 'e', drums: { kick: 'BD 04' }, of: 'low e' })).toEqual([
      '"drums" and "of" are each an instrument of its own, so one of them is sent:',
      ...ways,
    ])
  })

  it('has a name that leads to the instrument and to nothing else', async () => {
    expect(await wrong({ drums: { kick: 'SD 1' } })).toEqual([
      '- name: is missing: it is what a piece calls the instrument by, such as "attic machine"',
    ])
    expect(await wrong({ name: '...', drums: { kick: 'SD 1' } })).toEqual([
      '- name: is "...", and a name has a letter or a digit in it',
    ])
    expect(await wrong({ name: 'Felt Piano', of: 'low e' })).toEqual([
      '- name: "Felt Piano" is a sound that comes with Live Mix, and a piece that says it plays that. Another name is free, such as "my Felt Piano"',
    ])
    // A piece has this name here, and the sound is called so all the same.
    for (const kind of ['piece', 'sound'] as const) {
      await attic.host.works.keep(workOf('Old gate', 1, kind), [soundOf(1)])
    }
    expect(await wrong({ name: 'old gate', of: 'low e' })).toEqual([
      '- name: "old gate" is a sound that was made here, and a piece that says it plays that. Another name is free, such as "my old gate"',
    ])
    // A file is called by so many signs, and two that are alike in all of these would be one.
    const long = 'a kit out of everything that was ever recorded in the attics'
    expect(await wrong({ name: `${long}, first`, drums: { kick: 'SD 1' } })).toEqual([
      `- name: is 67 signs long, and it has 60 at most: "${long}" would be one`,
    ])
    const { data } = await attic.call({ name: long, drums: { kick: 'SD 1' } })
    expect(data).toMatchObject({ name: long, version: `${long}@1` })
    const { text } = await attic.call({ name: 'f@4', drums: { kick: 'SD 1' }, check: true })
    expect(text).toContain('"f" would be a kit of 1 drum out of one recording.')
    expect(text).toContain('- name: versions are numbered as they are made, so it is called "f"')
  })

  it('has "stops" for a kit alone, by the drums that are in it', async () => {
    expect(await wrong({ name: 'g', notes: { E2: 'low e' }, stops: {} })).toEqual([
      '- stops: is for a kit: it says which of its drums ends another one. An instrument with notes has none',
    ])
    expect(await wrong({ name: 'g', drums: { kick: 'SD 1' }, stops: { clap: ['kick'] } })).toEqual([
      '- stops.clap: "clap" is no drum of this kit, which has kick',
    ])
  })
})

describe('a change', () => {
  it('has the instrument beside it that it changes, and that was made here', async () => {
    expect(await wrong({ change: { drums: {} } })).toEqual([
      '"change" needs "from": the name of the instrument that it changes, such as {"from":"attic machine","change":{"drums":{"open hat":{"level":-2}}}}.',
    ])
    expect(await wrong({ from: 'attic machin', change: {} })).toEqual([
      'No instrument that was made here is called "attic machin". Nearest: attic machine.',
    ])
    expect(await wrong({ from: 'attic machine@9', change: {} })).toEqual([
      'There is no version 9 of "attic machine": the newest is attic machine@1.',
    ])
    expect(await wrong({ from: 'low e', change: {} })).toEqual([
      '"low e" is a recording, and "from" is an instrument that was made here. One is made of it with {"name":"low e keys","of":"low e"}, or with "drums" or "notes".',
    ])
    expect(await wrong({ from: 'attic machine', of: 'low e' })).toEqual([
      '"of" makes a new instrument, and "from" is one that was made and is to be changed. Send one of the two.',
    ])
  })

  it('is told where each thing in it belongs', async () => {
    const lines = await wrong({
      from: 'attic machine',
      change: {
        kick: 'BD 04',
        name: 'h',
        notes: { E2: 'low e' },
        drums: { cowbell: { level: 1 } },
      },
    })
    expect(lines).toEqual([
      '- change.kick: stands one step further in: "change":{"drums":{"kick":…}}',
      '- change.name: there is no "name" here, where drums, notes and stops can stand',
      '- change.notes: is for an instrument with notes, and attic machine@1 is a kit. Its change has "drums"',
      '- change.drums.cowbell: "cowbell" is no drum of this kit, which has kick, snare and open hat',
    ])
    expect(
      await wrong({ from: 'evening guitar', change: { drums: {}, notes: { A2: { level: 1 } } } }),
    ).toEqual([
      '- change.drums: is for a kit, and evening guitar@1 is played by notes. Its change has "notes"',
      '- change.notes.A2: no recording lies on that key: evening guitar@1 has E2 and D3',
    ])
    expect(
      await wrong({ from: 'attic machine', change: { stops: {} }, drums: { kick: null } }),
    ).toEqual([
      'What is to be different stands in "change", and "drums" beside it: {"from":"attic machine","change":{"drums":{…}}} has all of it.',
    ])
  })

  it('that brings more drums than there are keys for is told which are too many', async () => {
    const many = (from: number, count: number) =>
      Object.fromEntries(Array.from({ length: count }, (_, i) => [`hit ${from + i}`, 'CH 1']))
    const full = await attic.call({ name: 'full machine', drums: many(1, 127) })
    expect(full.failed, full.text).toBeUndefined()
    expect(await wrong({ from: 'full machine', change: { drums: many(127, 3) } })).toEqual([
      '- change.drums.hit 129: is one more than the 128 drums that a kit has keys for',
      'filled in or mended:',
      '- change.drums.hit 128: no drum is known by that word, so steps write "hit 128" for it',
    ])
  })

  it('that calls a drum by a word that no piece can write is told so', async () => {
    const drums = Object.fromEntries(['__proto__', 'constructor'].map((word) => [word, 'CH 1']))
    expect(await wrong({ name: 'odd machine', drums })).toEqual([
      '- drums.__proto__: is a key no document can use, so no steps could play it',
      '- drums.constructor: is a key no document can use, so no steps could play it',
    ])
  })

  it('that takes all of it away is none', async () => {
    const all = { kick: null, snare: null, 'open hat': null }
    expect(await wrong({ from: 'attic machine', change: { drums: all } })).toEqual([
      '- change: takes away all that is in it, and an instrument has one drum at least. One that nobody needs any more can stay: only what names it plays it',
    ])
  })

  it('that stands beside "from" is read as one', async () => {
    const said = await attic.said({ from: 'attic machine', drums: { snare: null }, check: true })
    expect(said).toMatch(/^"attic machine" would be a kit of 2 drums/)
    expect(said).toContain(
      '- drums: stands beside "from", so it was read as a change: {"from":"attic machine","change":{"drums":{…}}}',
    )
  })

  it('is not made to a version that cannot be played, or that says no more that it was made here', async () => {
    await attic.call({ name: 'by hand', notes: { E2: 'low e' } })
    const file = join(attic.base, 'home/instruments/by hand@1.sfz')
    const text = await readFile(file, 'utf8')
    await writeFile(file, text.replace('hint_as_written=1', ''))
    expect(await wrong({ from: 'by hand', change: { notes: { E2: { level: 1 } } } })).toEqual([
      'The file of by hand@1 does not say "hint_as_written=1" any more, so it is read as any other instrument file, and it cannot be changed here.',
    ])
    await writeFile(file, '<region> key=40 sample=gone.wav')
    expect(await wrong({ from: 'by hand', change: {} })).toEqual([
      '"by hand@1": The one sound it names was not found: "gone.wav".',
    ])
  })
})

describe('a host', () => {
  it('without a library, or without a folder in it, says what is lacking', async () => {
    const sent = { name: 'i', of: 'low e' }
    const { text, failed } = await callTool(makeInstrument, sent, hostOf())
    expect(failed).toBe(true)
    expect(text).toBe('An instrument is made of the sounds in a library, and there is none here.')
    const empty = await atticOf({})
    try {
      await empty.library.forget(join(empty.base, 'sounds'))
      expect((await empty.call(sent)).text).toBe(
        "None of the person's own sounds are in the library yet. add_sounds takes a folder of them.",
      )
    } finally {
      await empty.close()
    }
  })

  it('that cannot write there says so, and has made nothing', async () => {
    const other = await atticOf({ 'Machine/BD 04.wav': RECORDINGS['Machine/BD 04.wav'] })
    try {
      // What is no folder cannot have a file in it, whoever asks.
      await writeFile(join(other.base, 'home/instruments'), 'something else')
      const sent = { name: 'j', drums: { kick: 'BD 04' } }
      const said = await other.said(sent)
      expect(said).toMatch(/^make_instrument failed: .*~\/home\/instruments/)
      expect(other.library.instruments.named('j')).toBeUndefined()
      expect(await other.said({ ...sent, check: true })).toMatch(/^"j" would be a kit of 1 drum/)
    } finally {
      await other.close()
    }
  })
})
