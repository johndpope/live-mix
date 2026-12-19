// What a person or a model says a sound is: what that changes and what follows
// from it, whose word stands where two of them differ, what cannot be true, and
// which sound is meant.

import { beforeAll, describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { loadFactoryPacks } from '../../dsp/factory'
import { madeId } from '../../library/__tests__/made-sounds'
import { type FitPlan, planFit } from '../../library/fit'
import { loopOf } from '../../library/loop'
import { type LibraryEntry, type LibrarySound } from '../../library/types'
import { findSoundsTool } from '../tools/find-sounds'
import { type ToolHost } from '../tools/host'
import { labelSound } from '../tools/label-sound'
import { type ToolLibrary } from '../tools/library'
import { entryNamed } from '../tools/named'
import { entryLine } from '../tools/say-entry'
import { callTool, type ToolAnswer } from '../tools/tool'
import { type Disk, hostOf, kitOf, libraryOf, listed } from './tools-support'

const PACK = '/home/me/Sunday Pack'
/** Eight beats at 100 BPM. */
const EIGHT_SEC = (8 * 60) / 100
const HITS = { onsetsSec: Array.from({ length: 8 }, (_, beat) => (beat * 60) / 100) }

const BREAK = madeId(1)
const TAILED = madeId(2)
const GUITAR = madeId(3)
const KICK = madeId(4)
const SNARES = [madeId(5), madeId(6)]
const RAIN = madeId(7)
const KEYS = madeId(8)
const PENCIL = madeId(9)

const DISK: Disk = {
  [PACK]: [
    // Its name has another tempo than its length, as a pack that was renamed has.
    listed('Loops/Crumb Break 92bpm.wav', { number: 1, seconds: EIGHT_SEC, heard: HITS }),
    listed('Loops/Kiln Break 100bpm.wav', { number: 2, seconds: 5.1, heard: HITS }),
    listed('Loops/Brook Guitar Loop Cmaj.wav', { number: 3, seconds: EIGHT_SEC, heard: HITS }),
    listed('Hits/Crumb Kick.wav', { number: 4, seconds: 0.4 }),
    listed('Hits/Torn Snare.wav', { number: 5, seconds: 0.4 }),
    listed('More/Torn Snare.wav', { number: 6, seconds: 0.3 }),
    listed('Umbrella Rain Loop.wav', { number: 7, seconds: 30 }),
    listed('Notes/Puddle Keys C3.wav', { number: 8, seconds: 2 }),
    listed('One/Pencil.wav', { number: 9, seconds: 1 }),
    kitOf('Cardboard Kit.sfz', [
      [36, 4],
      [38, 5],
    ]),
  ],
}

interface Its {
  readonly host: ToolHost
  readonly library: ToolLibrary
  entry(id: string): LibraryEntry
  sound(id: string): LibrarySound
  /** How a loop comes to a piece. */
  fit(id: string, bpm: number): FitPlan | { readonly refused: string }
  line(id: string): string
  say(args: JsonObject): Promise<ToolAnswer>
}

function its(over: Partial<ToolHost> = {}): Its {
  const library = over.library ?? libraryOf(DISK)
  const host = hostOf({ ...over, library })
  const entry = (id: string): LibraryEntry => {
    const found = library.get(id)
    if (!found) throw new Error(`there is no ${id}`)
    return found
  }
  const sound = (id: string): LibrarySound => {
    const found = entry(id)
    if (found.type !== 'sound') throw new Error(`${id} is an instrument`)
    return found
  }
  return {
    ...{ host, library, entry, sound },
    fit(id, bpm) {
      const loop = loopOf(sound(id))
      if (loop === undefined || loop === 'bed') throw new Error(`${id} has no beat`)
      return planFit(loop, { bpm })
    },
    line: (id) => entryLine(library, entry(id)),
    say: (args) => callTool(labelSound, args, host),
  }
}

/** The text of an answer to what was done, or of one to what was refused. */
function textOf({ text, failed = false }: ToolAnswer, isRefused = false): string {
  expect(failed, text).toBe(isRefused)
  return text
}

// -----------------------------------------------------------------------------------------------

describe('what is said of a sound', () => {
  it('makes a loop go round in a piece that did not at the tempo in its name', async () => {
    const { say, fit, line, sound } = its()
    expect(fit(BREAK, 100)).toHaveProperty('refused')
    const answer = await say({ sound: 'Crumb Break 92bpm', tempo: 100 })
    const text = textOf(answer)
    expect(text).toContain('- tempo: 100 BPM (before: 92 BPM, by its name)')
    expect(text).toContain('- beats: 8 (before: none that was known)')
    expect(text).toContain(line(BREAK))
    expect(line(BREAK)).toContain('loop of 8 beats at 100 BPM')
    expect(text).toContain(
      'In a piece at 100 BPM: it holds 8 beats at 100 BPM and is played as it is.',
    )
    expect(fit(BREAK, 100)).toMatchObject({ beats: 8, how: 'as it is' })
    expect(sound(BREAK).tempo).toMatchObject({ value: 100, from: 'model' })
    expect(answer.data).toEqual({ id: BREAK, changed: ['tempo', 'beats'], overruled: [] })
  })

  it('has the tempo from the beats, and the beats from the tempo, by the last word', async () => {
    const { say, sound } = its()
    const time = (): unknown => [sound(BREAK).tempo?.value, sound(BREAK).beats?.value ?? null]
    // 4.8 s have so many beats at each of these.
    expect(textOf(await say({ sound: BREAK, beats: 8 }))).toContain('- tempo: 100 BPM (before: 92')
    expect(time()).toEqual([100, 8])
    textOf(await say({ sound: BREAK, tempo: 50 }))
    expect(time()).toEqual([50, 4])
    textOf(await say({ sound: BREAK, beats: 6 }))
    expect(time()).toEqual([75, 6])
    // At 94 they have seven and a half, which no piece plays round.
    const text = textOf(await say({ sound: BREAK, tempo: 94 }))
    expect(time()).toEqual([94, null])
    expect(text).toContain('- beats: none (before: 6, as a model said)')
    expect(text).toContain('only a whole number of beats goes round')
    expect(text).toContain('"beats"')
    // It is so with the words of the person as well.
    textOf(await say({ sound: BREAK, beats: 6, person: true }))
    textOf(await say({ sound: BREAK, tempo: 94, person: true }))
    expect(time()).toEqual([94, null])
  })

  it('leaves the tempo where the beats are over before the sound is', async () => {
    const { say, sound } = its()
    const text = textOf(await say({ sound: TAILED, beats: 8 }))
    expect(sound(TAILED).tempo?.value).toBe(100)
    expect(text).not.toContain('- tempo')
    expect(text).toContain('In a piece at 100 BPM: it is 5.1 s long, 4.8 s for its 8 beats')
    // Whoever says that tempo again does not mean that it has no beats, though 5.1 s hold eight and a half.
    textOf(await say({ sound: TAILED, tempo: 100 }))
    expect(sound(TAILED).beats?.value).toBe(8)
    // Of its 4.8 s seven beats at 94 BPM take 4.5, and an eighth is not over any more.
    textOf(await say({ sound: BREAK, tempo: 94 }))
    textOf(await say({ sound: BREAK, beats: 7 }))
    expect(sound(BREAK)).toMatchObject({ tempo: { value: 94 }, beats: { value: 7 } })
  })

  it('can have both its tempo and its beats said, also where it was cut a little short', async () => {
    // Eight beats take 4 s at 120 BPM, and 4.85 at 99.
    for (const tempo of [120, 99]) {
      const { say, sound } = its()
      textOf(await say({ sound: BREAK, tempo, beats: 8 }))
      expect(sound(BREAK)).toMatchObject({ tempo: { value: tempo }, beats: { value: 8 } })
    }
  })

  it('is told how to say that a sound only rings on, where its length makes no whole bars', async () => {
    const { say, sound } = its()
    const hint =
      'If it only rings on after its last beat, send "beats" as well, together with "tempo".'
    // 4.8 s are six beats at 75 BPM, and seven and a half at 94.
    for (const tempo of [75, 94]) {
      expect(textOf(await say({ sound: BREAK, tempo }))).toContain(hint)
    }
    expect(textOf(await say({ sound: BREAK, tempo: 75, beats: 4 }))).not.toContain(hint)
    expect(sound(BREAK)).toMatchObject({ tempo: { value: 75 }, beats: { value: 4 } })
    // Eight beats at 100 are two bars of four.
    expect(textOf(await say({ sound: BREAK, tempo: 100 }))).not.toContain(hint)
  })

  it('is told how to keep the tempo it had, where so many beats at that are over before the sound is', async () => {
    const told = async (said: JsonObject): Promise<string> =>
      textOf(await its().say({ sound: BREAK, ...said }))
    const hint =
      'If 92 BPM is right all the same and it only rings on after its last beat, send "tempo" as well, together with "beats".'
    // At 92 BPM five beats take 3.3 of its 4.8 s, and eight take 5.2.
    expect(await told({ beats: 5 })).toContain(hint)
    expect(await told({ beats: 8 })).not.toContain(hint)
    // Three take 2, and nobody takes the larger half of a sound for what rings on.
    expect(await told({ beats: 3 })).not.toContain(hint)
    // With seven, which take 4.6, it keeps that tempo, and here another one is said with them.
    expect(await told({ beats: 7 })).not.toContain(hint)
    expect(await told({ beats: 5, tempo: 75 })).not.toContain(hint)
  })

  it('can be that it has no key, no note and no tempo', async () => {
    const { say, sound } = its()
    expect(textOf(await say({ sound: GUITAR, key: null }))).toContain(
      '- key: none (before: C major, by its name)',
    )
    expect(sound(GUITAR).key).toBeNull()
    expect(textOf(await say({ sound: KEYS, note: null }))).toContain(
      '- note: none (before: C3, by its name)',
    )
    expect(sound(KEYS).note).toBeNull()
    textOf(await say({ sound: BREAK, beats: 8 }))
    const text = textOf(await say({ sound: BREAK, tempo: null }))
    expect(text).toContain('- tempo: none (before: 100 BPM, as a model said)')
    expect(text).toContain('- beats: none (before: 8, as a model said)')
    expect(text).toContain('counts its beats')
    expect(sound(BREAK)).toMatchObject({ tempo: null, beats: null })
    // The next word is about both again.
    textOf(await say({ sound: BREAK, tempo: 100 }))
    expect(sound(BREAK)).toMatchObject({ tempo: { value: 100 }, beats: { value: 8 } })
  })

  it('has a key and a note as they are written elsewhere', async () => {
    const { say, sound } = its()
    const text = textOf(await say({ sound: GUITAR, key: 'Gm' }))
    expect(text).toContain('- key: G minor (before: C')
    // It goes round as it did, so nothing is said of that.
    expect(text).not.toContain('a piece')
    expect(sound(GUITAR).key).toMatchObject({ value: { root: 7, mode: 'minor' } })
    // D dorian has the notes of C major.
    const mode = textOf(await say({ sound: GUITAR, key: 'D dorian' }))
    expect(mode).toContain('- key: C major (before: G minor, as a model said)')
    expect(mode).toContain('"D dorian" is kept as C major, which has the same notes.')
    textOf(await say({ sound: KEYS, note: 'A2' }))
    // 60 is C4, so A2 is three semitones under C3, which is 48.
    expect(sound(KEYS).note?.value).toBe(45)
  })

  it('settles the key of a loop of which the letter alone is known', async () => {
    const lettered = 'Loops/Brook Guitar Loop 100bpm E.wav'
    const library = libraryOf({
      [PACK]: [listed(lettered, { number: 3, seconds: EIGHT_SEC, heard: HITS })],
    })
    for (const key of ['E minor', null] as const) {
      const { say, sound } = its({ library })
      const before = key ? 'E, major or minor not heard, by its name' : 'E minor, as a model said'
      expect(sound(GUITAR).keyRoot?.value).toBe(key ? 4 : undefined)
      const text = textOf(await say({ sound: GUITAR, key }))
      expect(text).toContain(`- key: ${key ?? 'none'} (before: ${before})`)
      expect(sound(GUITAR).key?.value).toEqual(key ? { root: 4, mode: 'minor' } : undefined)
      expect(sound(GUITAR)).not.toHaveProperty('keyRoot')
    }
  })

  it('is what it is found by from then on', async () => {
    const { say, library, line } = its()
    const text = textOf(
      await say({
        ...{ sound: KICK, family: 'tom', name: ' Small  Tom ' },
        ...{ tags: ['Dusty', 'dusty '], untag: ['crumb'] },
      }),
    )
    expect(text).toContain('- family: tom (before: kick, by its name)')
    expect(text).toContain('- name: "Small Tom" (before: "Crumb Kick")')
    expect(text).toContain('- tags: "dusty" put on, "crumb" taken off')
    expect(text).toContain('No file is renamed')
    expect(text).toContain(line(KICK))
    const found = async (text: string): Promise<string> =>
      (await library.search({ text, type: 'sound' })).hits[0].entry.id
    expect([await found('small tom'), await found('dusty')]).toEqual([KICK, KICK])
  })

  it('leaves the ending of a file off a name, since nobody would find it by that', async () => {
    const { say } = its()
    for (const name of ['Small Tom.wav', 'Big Kick 1.5.AIFF']) {
      const plain = name.slice(0, name.lastIndexOf('.'))
      expect(textOf(await say({ sound: KICK, name }))).toContain(`- name: "${plain}" (before: `)
      for (const sound of [name, plain]) textOf(await say({ sound, loop: false }))
    }
    expect(textOf(await say({ sound: KICK, name: 'Kick 1.5' }))).toContain('- name: "Kick 1.5"')
  })

  it('that was so already is told as that', async () => {
    const { say, sound, line } = its()
    const answer = await say({ sound: KICK, family: 'kick', loop: false })
    const text = textOf(answer)
    expect(text).toContain('Nothing is different')
    expect(text).toContain('So already: family (kick, by its name) and loop (no, by its name).')
    expect(text).not.toContain('before:')
    expect(text).toContain(`In the library it is ${line(KICK)}`)
    expect(answer.data).toMatchObject({ changed: [] })
    expect(sound(KICK).family.from).toBe('model')
    const some = textOf(await say({ sound: KICK, family: 'kick', loop: true }))
    expect(some).toContain('- loop: yes (before: no, as a model said)')
    expect(some).toContain('So already: family (kick, as a model said).')
  })

  it('of the time of what is played once is told with how it would go round', async () => {
    const { say, line } = its()
    // A second at 120 BPM has two beats.
    expect(textOf(await say({ sound: PENCIL, tempo: 120 }))).toContain('"loop": true')
    expect(textOf(await say({ sound: PENCIL, tempo: 120, loop: false }))).not.toContain('"loop"')
    const text = textOf(await say({ sound: PENCIL, loop: true }))
    expect(line(PENCIL)).toContain('loop of 2 beats at 120 BPM')
    expect(text).toContain('In a piece at 120 BPM: it holds 2 beats')
    expect(text).not.toContain('"loop": true')
  })

  it('can be said of an instrument as well, as far as it has that', async () => {
    const { say, library } = its()
    const kit = library.folders()[0]
    const { hits } = await library.search({ within: { folder: kit.id }, type: 'instrument' })
    const { id } = hits[0].entry
    const text = textOf(await say({ sound: 'Cardboard Kit', family: 'kit', name: 'Boxes' }))
    expect(text).toContain('- family: kit (before: percussion, by its name)')
    expect(library.get(id)?.name).toBe('Boxes')
    const no = textOf(await say({ sound: id, tempo: 100, note: 'A2' }), true)
    expect(no).toContain('"tempo" and "note"')
    expect(no).toContain('instrument')
  })
})

describe('a word that has a limit or another name', () => {
  it('is a kit where it is called drums, which is told', async () => {
    const { say } = its()
    const text = textOf(await say({ sound: 'Cardboard Kit', family: 'drums' }))
    expect(text).toContain('- family: kit (before: percussion, by its name)')
    expect(text).toContain('"drums" is kept as "kit".')
    expect(textOf(await say({ sound: 'Cardboard Kit', family: 'kit' }))).not.toContain(
      'is kept as "kit"',
    )
  })

  it('is a tempo that a search takes too, and one that is kept stays', async () => {
    const { say, sound, library } = its()
    expect(findSoundsTool.input.properties?.tempo.maximum).toBe(300)
    textOf(await say({ sound: BREAK, tempo: 300 }))
    expect(sound(BREAK).tempo?.value).toBe(300)
    // From before there was one limit for both.
    await library.correct(BREAK, { by: 'model', tempo: 350, beats: null })
    textOf(await say({ sound: BREAK, tags: ['fast'] }))
    expect(sound(BREAK).tempo).toMatchObject({ value: 350, from: 'model' })
  })
})

describe('the note of a recording that makes an instrument with others', () => {
  const A3 = madeId(20)
  const KIT = '/home/me/Cardboard'

  /** Three files that are named by note, which is how a library knows that they are one instrument. */
  function bells() {
    const notes = ['A3', 'C4', 'E4'].map((note, i) =>
      listed(`Bells/Puddle Bell ${note}.wav`, { number: 20 + i, seconds: 1 }),
    )
    const kits = Array.from({ length: 30 }, (_, i) =>
      kitOf(`Cardboard Kit ${i}.sfz`, [[36 + i, 4]]),
    )
    const kit = [listed('Crumb Kick.wav', { number: 4 }), ...kits]
    const own = libraryOf({ [PACK]: notes, [KIT]: kit }, [PACK])
    // Another folder is read at the same time, and instruments are found in it.
    const correct: ToolLibrary['correct'] = async (...said) => {
      await own.add(KIT)
      return own.correct(...said)
    }
    const { say } = its({ library: { ...own, correct } })
    return {
      label: async (args: JsonObject) => textOf(await say({ sound: A3, ...args })),
      own,
      /** The instrument that they make now, and its line. */
      async whole() {
        const { hits } = await own.search({ type: 'instrument', limit: Infinity })
        const bell = hits.map(({ entry }) => entry).find(({ name }) => name === 'Puddle Bell')
        return { id: bell?.id, line: bell && entryLine(own, bell) }
      },
    }
  }

  it('gives it another id, which is told with the one that a piece may have', async () => {
    const { label, whole } = bells()
    const was = await whole()
    const text = await label({ note: 'F3' })
    const is = await whole()
    expect(is.id).not.toBe(was.id)
    expect(text).toContain(
      `- the instrument it is a part of: ${is.line} (before: ${was.id} "Puddle Bell"). The id before leads to it, so a piece that was made with that one finds it, and what was said of that one holds for it\n`,
    )
    // Nothing else that is said of a recording makes another one.
    expect(await label({ name: 'Tin Lid', loop: true })).not.toContain('a part of')
    expect(await label({ note: 'F3', tags: ['tin'] })).not.toContain('a part of')
  })

  it('leaves what was said of it, and leads there from the id before', async () => {
    const { label, own, whole } = bells()
    const { id = '' } = await whole()
    await label({ sound: id, name: 'Kitchen bells', tags: ['warm'], person: true })
    expect(await label({ note: 'F3' })).toContain('"Kitchen bells": ')
    const now = own.get(id)
    expect(now).toMatchObject({ type: 'instrument', name: 'Kitchen bells' })
    expect(now?.id).not.toBe(id)
    // It is said where a piece or a call names it by the id before.
    expect(await entryNamed(own, id)).toEqual({
      entry: now,
      said: `${id} is ${now?.id} "Kitchen bells" now, since its recordings or their notes have changed`,
    })
    expect(await label({ sound: id, family: 'bell' })).toContain(`${now?.id} "Kitchen bells"`)
  })

  it('can leave none, and bring it back', async () => {
    const { label, whole } = bells()
    const was = await whole()
    // With the C of another file there are two notes, and two make no instrument.
    const gone = await label({ note: 'C4' })
    expect(await whole()).toMatchObject({ id: undefined })
    expect(gone).toContain(
      `- the instrument it is a part of: none (before: ${was.id} "Puddle Bell")\n`,
    )
    expect(await label({ note: 'A3' })).toContain(
      `- the instrument it is a part of: ${was.line} (before: none)\n`,
    )
  })
})

describe('the word of the person', () => {
  it('is what a word becomes with "person": true, as each that is none of theirs is told', async () => {
    const { say, sound } = its()
    const HOW =
      'If the person said so, send it again with "person": true. Nothing that you say later changes it then.'
    expect(textOf(await say({ sound: KICK, tags: ['soft'] }))).toContain(HOW)
    expect(textOf(await say({ sound: KICK, tags: ['soft'], person: true }))).not.toContain(HOW)
    textOf(await say({ sound: KICK, family: 'tom', person: true }))
    // Where theirs stands in the way, that is told with it.
    const no = textOf(await say({ sound: KICK, family: 'snare', tags: ['dull'] }))
    expect(no).toContain('send it again with "person": true.')
    expect(no).not.toContain(HOW)
    expect(sound(KICK).family.value).toBe('tom')
  })

  it('stands over that of a model, which is told so and changes nothing', async () => {
    const { say, sound } = its()
    textOf(await say({ sound: BREAK, tempo: 100, person: true }))
    const before = sound(BREAK)
    const text = textOf(await say({ sound: BREAK, tempo: 92 }), true)
    expect(text).toBe(
      'Nothing was changed. The person has said that its tempo is 100 BPM, and their word stands over yours. If they say otherwise now, send it again with "person": true.',
    )
    expect(sound(BREAK)).toEqual(before)
    // The same word is no other one, and a later one of theirs is.
    textOf(await say({ sound: BREAK, tempo: 100 }))
    textOf(await say({ sound: BREAK, tempo: 50, person: true }))
    expect(sound(BREAK)).toMatchObject({
      tempo: { value: 50, from: 'person' },
      beats: { value: 4 },
    })
  })

  it('stands where it is said that there is none, and for a name and a tag', async () => {
    const { say, sound } = its()
    const theirs = { key: null, name: 'My guitar', untag: ['brook'], tags: ['dusty'] }
    textOf(await say({ sound: GUITAR, ...theirs, person: true }))
    const told = async (args: JsonObject): Promise<string> =>
      textOf(await say({ sound: GUITAR, ...args }), true)
    expect(await told({ key: 'G minor' })).toContain('The person has said that it has no key,')
    expect(await told({ name: 'Other' })).toContain('that its name is "My guitar",')
    expect(await told({ tags: ['brook'] })).toContain('that "brook" is no tag of it,')
    expect(await told({ untag: ['dusty'] })).toContain('that "dusty" is a tag of it,')
    expect(sound(GUITAR)).toMatchObject({ key: null, name: 'My guitar' })
    expect(sound(GUITAR).tags).toContain('dusty')
    expect(sound(GUITAR).tags).not.toContain('brook')
  })

  it('leaves room for what they said nothing of', async () => {
    const { say, sound } = its()
    textOf(await say({ sound: BREAK, tempo: 100, person: true }))
    const answer = await say({ sound: BREAK, tempo: 92, family: 'percussion' })
    const text = textOf(answer)
    expect(text).toContain('- family: percussion (before: beat, by its name)')
    expect(text).toContain('The person has said that its tempo is 100 BPM, and their word stands')
    expect(answer.data).toEqual({ id: BREAK, changed: ['family'], overruled: ['tempo'] })
    expect(sound(BREAK).tempo?.value).toBe(100)
  })

  it('on the tempo is one on the beats as well, since the length joins the two', async () => {
    const { say, sound } = its()
    textOf(await say({ sound: BREAK, tempo: 100, person: true }))
    const text = textOf(await say({ sound: BREAK, beats: 4 }), true)
    expect(text).toContain('that its tempo is 100 BPM and it has 8 beats,')
    expect(sound(BREAK)).toMatchObject({ tempo: { value: 100 }, beats: { value: 8 } })
    // This one has no whole number of beats at their tempo, and nobody has said how many it has.
    textOf(await say({ sound: TAILED, tempo: 100, person: true }))
    // Beats that a model says beside a tempo of its own are of that one.
    const own = textOf(await say({ sound: TAILED, tempo: 90, beats: 7 }), true)
    expect(own).toContain('that its tempo is 100 BPM, and their word')
    expect(sound(TAILED).beats?.value).toBeUndefined()
    textOf(await say({ sound: TAILED, beats: 8 }))
    expect(sound(TAILED)).toMatchObject({ tempo: { value: 100 }, beats: { value: 8 } })
  })

  it('stands in both as well where a model says otherwise at the same moment', async () => {
    const { say, sound } = its()
    textOf(await say({ sound: BREAK, beats: 8 }))
    // The person says what is known by then, so nothing of it changes, and the model has not heard of that.
    await Promise.all([
      say({ sound: BREAK, tempo: 100, person: true }),
      say({ sound: BREAK, tempo: 50 }),
    ])
    expect(sound(BREAK)).toMatchObject({ tempo: { value: 100 }, beats: { value: 8 } })
  })
})

describe('a sound that was turned down', () => {
  it('is told of with that, whose word it is and why, until it is taken back', async () => {
    const { say, sound, line } = its()
    const before = sound(KICK)
    const answer = await say({ sound: KICK, rejected: ' a click\nin it ', person: true })
    const text = textOf(answer)
    expect(text).toContain('It is kept as the word of the person')
    expect(text).toContain('- rejected: "a click in it" (before: no)')
    expect(answer.data).toEqual({ id: KICK, changed: ['rejected'], overruled: [] })
    expect(sound(KICK)).toMatchObject({ rejected: { value: 'a click in it', from: 'person' } })
    expect(text).toContain(line(KICK))
    expect(line(KICK)).toContain('not to be used, as a person said ("a click in it")')

    const back = textOf(await say({ sound: KICK, rejected: null, person: true }))
    expect(back).toContain('- rejected: no (before: "a click in it", as a person said)')
    expect(sound(KICK)).toEqual(before)
    const again = textOf(await say({ sound: KICK, rejected: null, person: true }))
    expect(again).toContain('So already: rejected (no).')

    // A reason that is longer than one is kept is the same reason, cut off.
    const reason = 'far too bright '.repeat(40)
    const long = await say({ sound: KICK, rejected: reason, person: true })
    expect(long.data).toEqual({ id: KICK, changed: ['rejected'], overruled: [] })
    expect(sound(KICK).rejected?.value).toHaveLength(200)
  })

  it('by the person is taken back by nobody else, and is let alone for another reason', async () => {
    const { say, sound } = its()
    textOf(await say({ sound: KICK, rejected: 'a click in it', person: true }))
    for (const rejected of [null, 'clicks']) {
      expect(textOf(await say({ sound: KICK, rejected }), true)).toContain(
        'The person has said that it is rejected ("a click in it"), and their word stands over yours.',
      )
    }
    expect(sound(KICK).rejected?.value).toBe('a click in it')
    // They like it after all, so a model that heard a click in it is not asked.
    textOf(await say({ sound: KICK, rejected: null, person: true }))
    expect(textOf(await say({ sound: KICK, rejected: 'clicks' }), true)).toContain(
      'The person has said that it is not rejected, and their word stands over yours.',
    )
    expect(sound(KICK)).not.toHaveProperty('rejected')
  })

  it('can be an instrument, and be turned down by a model', async () => {
    const { say, library, entry, line } = its()
    const { hits } = await library.search({ type: 'instrument', limit: 1 })
    const { id } = hits[0].entry
    textOf(await say({ sound: id, rejected: 'two of its drums are missing' }))
    expect(entry(id)).toMatchObject({ type: 'instrument', rejected: { from: 'model' } })
    expect(line(id)).toContain(
      'not to be used, as a model said ("two of its drums are missing"), a kit',
    )
    const back = textOf(await say({ sound: id, rejected: null }))
    expect(back).toContain(
      '- rejected: no (before: "two of its drums are missing", as a model said)',
    )
  })
})

describe('what cannot be true', () => {
  const WRONG: readonly (readonly [
    args: JsonObject & { sound: string },
    said: readonly string[],
  ])[] = [
    [{ sound: BREAK, tempo: 0 }, ['"tempo" is 0', '20 to 300', '{"tempo":null} says']],
    // No search takes more than 300 either, so nobody would find it by that.
    [{ sound: BREAK, tempo: 301 }, ['"tempo" is 301', '20 to 300']],
    // 33 beats a second are 1980 a minute, and 300 a minute are five in a second.
    [{ sound: PENCIL, beats: 33 }, ['33 beats in 1 s would be 1980 BPM', 'holds 1 to 5 beats']],
    [{ sound: RAIN, beats: 2 }, ['2 beats in 30 s would be 4 BPM', 'holds 10 to 150 beats']],
    [{ sound: BREAK, beats: 0 }, ['"beats" is 0', '{"tempo":null} says']],
    // Eight beats at 60 take eight seconds.
    [
      { sound: BREAK, beats: 8, tempo: 60 },
      ['8 beats at 60 BPM take 8 s', '4.8 s long', '8 beats are 100 BPM'],
    ],
    [{ sound: BREAK, beats: 8, tempo: null }, ['"beats"', 'no tempo', '100 BPM']],
    [{ sound: GUITAR, key: 'H minor' }, ['"H minor" is no key', '"G minor"', '{"key":null} says']],
    // A command line has no null but in an object, so the word arrives as a text.
    [{ sound: KEYS, note: 'null' }, ['"null" is no note', '"A2"', '{"note":null} says']],
    [{ sound: KICK, family: 'kit' }, ['One recording is no "kit"', '"beat"']],
    [{ sound: KICK, family: 'drums' }, ['One recording is no "drums"', '"beat"']],
    [{ sound: KICK, tags: ['dusty'], untag: ['Dusty'] }, ['"dusty"', '"untag"']],
    [{ sound: KICK, name: ' ' }, ['"name" is empty']],
    [{ sound: KICK, rejected: ' ' }, ['"rejected" is empty', '{"rejected":null}']],
    // The same word here is no reason, and taken for one it would turn down what it was to bring back.
    [{ sound: KICK, rejected: 'null' }, ['"rejected" is the text "null"', '{"rejected":null}']],
  ]

  it.each(WRONG)('is refused with what would be right: %j', async (args, said) => {
    const { say, entry } = its()
    const before = entry(args.sound)
    const text = textOf(await say(args), true)
    for (const each of said) expect(text).toContain(each)
    expect(text).toContain('Nothing was changed')
    expect(entry(args.sound)).toEqual(before)
  })

  it('is told all at once, and nothing else of the call is done', async () => {
    const { say, sound } = its()
    const args = { sound: GUITAR, tempo: 0, key: 'H minor', family: 'bass' }
    const text = textOf(await say(args), true)
    expect(text).toContain('"tempo" is 0')
    expect(text).toContain('"H minor" is no key')
    expect(sound(GUITAR).family.value).toBe('guitar')
  })

  it('is not asked of a call that says nothing, which is told what can be said', async () => {
    const { say, line } = its()
    const text = textOf(await say({ sound: KICK, person: true }), true)
    const asked = Object.keys(labelSound.input.properties ?? {})
    for (const field of asked.filter((each) => each !== 'sound' && each !== 'person')) {
      expect(text).toContain(`"${field}"`)
    }
    expect(text).toContain(line(KICK))
    // Tags that are only spaces say nothing either.
    textOf(await say({ sound: KICK, tags: [' '] }), true)
  })
})

describe('the sound that is meant', () => {
  // A name that nothing else has is looked for in the packs as well, which take a while to open.
  beforeAll(() => loadFactoryPacks(), 60_000)

  it('is asked for by its id, where several are called so', async () => {
    const { say, line } = its()
    const text = textOf(await say({ sound: 'torn snare', tempo: 100 }), true)
    expect(text).toContain('2 of the sounds are called "torn snare"')
    for (const id of SNARES) expect(text).toContain(`- ${line(id)}`)
    textOf(await say({ sound: SNARES[1], family: 'rim' }))
    textOf(await say({ sound: 'Hits/Torn Snare.wav', family: 'rim' }))
  })

  it('is one of those that are called so there, and of no others', async () => {
    const files = ['Low/808 C.wav', 'Low/808 C.aif', 'High/808 C.wav', 'High/808 C#.wav']
    const { say } = its({
      library: libraryOf({
        [PACK]: files.map((path, index) => listed(path, { number: index + 1 })),
      }),
    })
    const told = async (sound: string): Promise<string> =>
      textOf(await say({ sound, family: 'bass' }), true)
    expect(await told('808 C')).toContain('3 of the sounds are called "808 C"')
    expect(await told('Low/808 C')).toContain('2 of the sounds are called "Low/808 C"')
  })

  it('is one of their own, and nothing that comes with the package or was made', async () => {
    const { say, host } = its()
    const report = { problems: [] } as never
    const audio = [{ channels: [new Float32Array(4)], sampleRate: 48000 }]
    await host.works.keep({ kind: 'piece', title: 'Harbour at six', document: {}, report }, audio)
    const told = async (sound: string): Promise<string> =>
      textOf(await say({ sound, family: 'pad' }), true)
    const only = "Only the person's own sounds can be labelled"
    for (const name of ['felt-piano', 'footstep-gravel', 'tape: Hot glue']) {
      const text = await told(name)
      expect(text).toContain(`"${name}" comes with Live Mix`)
      expect(text).toContain(only)
    }
    const made = await told('harbour-at-six')
    expect(made).toContain('harbour-at-six@1 is a piece that was made here')
    expect(made).toContain('make_music')
  })

  it('is told with what is near to it, where the name leads nowhere', async () => {
    const { say } = its()
    const told = async (sound: string): Promise<string> =>
      textOf(await say({ sound, family: 'pad' }), true)
    expect(await told('lib:zzzzzzzzzzzz')).toContain('nothing with the id lib:zzzzzzzzzzzz')
    for (const folder of ['Loops', 'Sunday Pack', PACK]) {
      expect(await told(folder)).toContain('is a folder')
    }
    for (const place of ['/home/me/Other/Puddle.wav', '~/Downloads/Other Pack']) {
      const text = await told(place)
      expect(text).toContain('add_sounds')
      expect(text).not.toContain('is a folder')
    }
    const near = await told('Crumb Kick 9')
    expect(near).toContain(`${KICK} ("Crumb Kick")`)
    expect(near).toContain('find_sounds')
    // The kick is a part of the kit, which is not called so.
    expect(await told('crumb')).toContain(
      `Nearest: ${BREAK} ("Crumb Break 92bpm"), ${KICK} ("Crumb Kick").`,
    )
    // One of those is taken as it is written there.
    const { data } = await say({ sound: `${KICK} ("Crumb Kick")`, family: 'tom' })
    expect(data).toMatchObject({ id: KICK, changed: ['family'] })
    // Four of them go round, and three are told.
    expect((await told('loop')).match(/\blib:/g)).toHaveLength(3)
    expect(await told('Zebra Crossing')).toBe(
      'None of the person\'s sounds is called "Zebra Crossing". find_sounds looks for one by what it is.',
    )
    expect(await told(' ')).toContain('"sound" is empty')
  })

  it('is known by the name of its file as well where it was given another, with its folder or without', async () => {
    const { say, line } = its()
    textOf(await say({ sound: KICK, name: 'Small Tom' }))
    for (const [sound, family] of [
      ['Crumb Kick.wav', 'tom'],
      ['Hits/Crumb Kick.wav', 'kick'],
      ['crumb kick', 'tom'],
    ]) {
      const text = textOf(await say({ sound, family }))
      expect(text, sound).toContain(`- family: ${family}`)
      expect(text, sound).toContain(line(KICK))
    }
    expect(textOf(await say({ sound: 'Crumb Tom.wav', family: 'tom' }), true)).toBe(
      'The library has nothing that is called "Crumb Tom.wav". add_sounds with the folder it lies in takes it in, or tells why it was passed over.',
    )
  })

  it('can be among those that were not read yet, and then that is told', async () => {
    const library = libraryOf(DISK)
    const scan = { folder: '/home/me/Umbrella', doing: 'reading', done: 25, total: 300 } as const
    const search: ToolLibrary['search'] = async (query) => ({
      ...(await library.search(query)),
      scan,
    })
    const { say } = its({ library: { ...library, search } })
    for (const sound of ['Puddle Bell', 'Bells/Puddle Bell.wav']) {
      expect(textOf(await say({ sound, family: 'bell' }), true)).toContain(
        '"/home/me/Umbrella" is still being read, 25 of 300 files so far',
      )
    }
  })

  it('can be one that another program has added a moment ago', async () => {
    const late = libraryOf(DISK, [])
    const refresh = async (): Promise<void> => void (await late.add(PACK))
    const { say } = its({ library: { ...late, refresh } })
    expect(textOf(await say({ sound: 'Crumb Kick', family: 'tom' }))).toContain('- family: tom')
  })

  it('is in a library, where there is one', async () => {
    const without = await callTool(labelSound, { sound: KICK, loop: true }, hostOf())
    expect(textOf(without, true)).toContain('There is no library')
    const empty = its({ library: libraryOf(DISK, []) })
    expect(textOf(await empty.say({ sound: 'Crumb Kick', loop: true }), true)).toContain(
      'add_sounds',
    )
  })
})
