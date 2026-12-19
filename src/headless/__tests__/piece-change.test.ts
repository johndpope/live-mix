import { describe, expect, it } from 'vitest'
import { type JsonObject, type JsonValue } from '../../core/json'
import { applyChange } from '../change'
import { issueLine } from '../issues'
import { changePiece } from '../piece/change'
import { checkPiece } from '../piece/check'

const BASE: JsonObject = {
  parts: {
    keys: { sound: 'felt-piano', preset: 'Close and creaky', params: { tone: 0.3 }, level: -2 },
    bass: { sound: 'string-bass' },
  },
  spaces: { hall: { device: 'hall-reverb', preset: 'Dark hall', level: -3 } },
  sections: { A: { bars: 4, play: { bass: { follow: 'bass', line: 'walk' }, keys: 'D4:4' } } },
}

const changed = (change: JsonObject): { document: JsonObject; said: string[] } => {
  const { document, issues } = changePiece(BASE, change)
  return { document, said: issues.map(issueLine) }
}

describe('a change put into a piece', () => {
  it('changes what it names and nothing else', () => {
    const { document, said } = changed({ parts: { keys: { level: -4 }, bass: null } })
    expect(document).toEqual({
      ...BASE,
      parts: { keys: { ...(BASE.parts as Record<string, JsonObject>).keys, level: -4 } },
    })
    expect(said).toEqual([])
  })

  it('lets the settings of a sound go with it when another takes its place', () => {
    const { document, said } = changed({
      parts: { keys: { sound: 'harp' } },
      spaces: { hall: { device: 'plate-reverb', preset: 'Bright plate' } },
    })
    expect(document).toMatchObject({
      parts: { keys: { sound: 'harp', level: -2 }, bass: { sound: 'string-bass' } },
      spaces: { hall: { device: 'plate-reverb', preset: 'Bright plate', level: -3 } },
    })
    expect((document.parts as Record<string, JsonObject>).keys).toEqual({
      sound: 'harp',
      level: -2,
    })
    expect(said).toEqual([
      'parts.keys.sound: has another sound now, so "preset" and "params" of the one before went',
      'spaces.hall.device: has another device now, so "preset" of the one before went',
    ])
  })

  it('keeps them where it puts a name right that is of nothing, since they were meant for what is', async () => {
    const written = {
      ...BASE,
      parts: { bass: { sound: 'laddr-bss', preset: 'Felt bass', params: { cutoff: 500 } } },
      spaces: { hall: { device: 'hal-reverb', preset: 'Dak hall', params: { lowDecay: 3 } } },
      sections: { A: { bars: 1, play: { bass: 'D2:4' } } },
    }
    // Refused by the bank's own finder, which takes no name for another.
    const refused = await checkPiece(written)
    expect(refused.issues.filter(({ kind }) => kind === 'wrong').map(({ path }) => path)).toEqual([
      ...['spaces.hall.device', 'parts.bass.sound'],
    ])
    const { document, issues } = changePiece(refused.document ?? {}, {
      parts: { bass: { sound: 'ladder-bass' } },
      spaces: { hall: { device: 'hall-reverb' } },
    })
    expect(issues).toEqual([])
    expect(document).toMatchObject({
      parts: { bass: { sound: 'ladder-bass', preset: 'Felt bass', params: { cutoff: 500 } } },
      spaces: { hall: { device: 'hall-reverb', preset: 'Dak hall', params: { lowDecay: 3 } } },
    })
    // A preset that was misspelt beside it is told as well, and goes nowhere.
    const again = await checkPiece(document)
    expect(again.issues.filter(({ kind }) => kind === 'wrong').map(issueLine)).toEqual([
      'spaces.hall.preset: hall-reverb has no preset "Dak hall". Nearest: Dark hall, Hall, Bright hall.',
    ])
  })

  it('keeps what the one before cannot have had, and no more', () => {
    const own = { preset: 'Felt bass', params: { cutoff: 500 } }
    const left = (sound?: string): [JsonObject, string[]] => {
      const base = { ...BASE, parts: { bass: { ...(sound && { sound }), ...own } } }
      const { document, issues } = changePiece(base, { parts: { bass: { sound: 'ladder-bass' } } })
      return [(document.parts as Record<string, JsonObject>).bass, issues.map(issueLine)]
    }
    const said = (what: string) => [
      `parts.bass.sound: has another sound now, so ${what} of the one before went`,
    ]
    const sound = 'ladder-bass'
    // A recording has neither, and no name at all is no sound.
    for (const before of ['footstep-gravel', 'takes/bass.wav', undefined]) {
      expect(left(before), before).toEqual([{ sound, ...own }, []])
    }
    // A preset of the bank or of a pack and what a person has can be set, and have no presets.
    for (const before of ['warm-chorus-pad', 'soft-pedal-first-snow', 'lib:frhxzxkxszvk']) {
      expect(left(before), before).toEqual([{ sound, preset: own.preset }, said('"params"')])
    }
    expect(left('felt-piano')).toEqual([{ sound }, said('"preset" and "params"')])
  })

  it('keeps them when the sound is named again, however it is spelled', () => {
    for (const sound of ['felt-piano', 'Felt Piano', 'felt piano']) {
      const { document, said } = changed({ parts: { keys: { sound, level: 0 } } })
      const params = { tone: 0.3 }
      expect(document).toMatchObject({
        parts: { keys: { sound, preset: 'Close and creaky', params, level: 0 } },
      })
      expect(said).toEqual([])
    }
    const { document, said } = changed({ spaces: { hall: { device: 'Hall Reverb' } } })
    expect(document).toMatchObject({ spaces: { hall: { preset: 'Dark hall', level: -3 } } })
    expect(said).toEqual([])
    const pad = { sound: 'warm-chorus-pad', params: { cutoff: 900 } }
    const again = changePiece({ parts: { pad } }, { parts: { pad: { sound: 'Warm chorus pad' } } })
    expect(again).toEqual({
      document: { parts: { pad: { ...pad, sound: 'Warm chorus pad' } } },
      issues: [],
    })
  })

  it('reads a text in the place of a part or a space as its sound or its device, and lets the rest stay', () => {
    const { document, said } = changed({
      parts: { keys: 'harp' },
      spaces: { hall: 'plate-reverb' },
    })
    const inFull = {
      parts: { keys: { sound: 'harp' } },
      spaces: { hall: { device: 'plate-reverb' } },
    }
    expect({ document, said }).toEqual(changed(inFull))
    expect(document).toMatchObject({
      parts: { keys: { sound: 'harp', level: -2 } },
      spaces: { hall: { device: 'plate-reverb', level: -3 } },
    })
    expect(said).toEqual([
      'parts.keys.sound: has another sound now, so "preset" and "params" of the one before went',
      'spaces.hall.device: has another device now, so "preset" of the one before went',
    ])
  })

  it('changes nothing where that names what is there, also as it is printed', () => {
    for (const keys of ['felt-piano', 'Felt Piano', { sound: 'Felt piano' }]) {
      const { document, said } = changed({ parts: { keys }, spaces: { hall: 'Hall Reverb' } })
      const { parts, spaces } = document as Record<string, Record<string, JsonObject>>
      expect(parts.keys, JSON.stringify(keys)).toMatchObject({
        ...{ preset: 'Close and creaky', params: { tone: 0.3 }, level: -2 },
      })
      expect(spaces.hall).toMatchObject({ preset: 'Dark hall', level: -3 })
      expect(said).toEqual([])
    }
  })

  it('does the same for all that can be written as a text or as an object, whichever of the two comes second', () => {
    /** What becomes of a field of a part, or of what it plays or how it is pedalled in a section. */
    const becomes = (
      place: 'part' | 'play' | 'pedal',
      key: string,
      was: JsonValue,
      now: JsonValue,
    ) => {
      const put = (value: JsonValue): JsonObject =>
        place === 'part'
          ? { parts: { keys: { [key]: value } } }
          : { sections: { A: { [place]: { [key]: value } } } }
      const base = applyChange(
        {
          ...BASE,
          spaces: { ...(BASE.spaces as JsonObject), attic: 'plate-reverb' },
          motifs: { tune: 'D4', reply: 'A4' },
        },
        put(was),
      )
      const { document, issues } = changePiece(base as JsonObject, put(now))
      const its = document as { parts: { keys: JsonObject }; sections: { A: JsonObject } }
      const { [key]: value } =
        place === 'part' ? its.parts.keys : (its.sections.A[place] as JsonObject)
      return [value, ...issues.map(issueLine)]
    }

    const duck = { by: 'bass', down: 9, back: 1 }
    expect(becomes('part', 'duck', duck, 'bass')).toEqual([duck])
    expect(becomes('part', 'duck', 'bass', { down: 9 })).toEqual([{ by: 'bass', down: 9 }])
    const hand = { hand: 'piano', amount: 0.4 }
    expect(becomes('part', 'performing', hand, 'guitar')).toEqual([{ ...hand, hand: 'guitar' }])
    expect(becomes('part', 'performing', 'guitar', { amount: 0.4 })).toEqual([
      { hand: 'guitar', amount: 0.4 },
    ])
    // The hand that plays all of a piece is written the same two ways.
    const ofAll = (was: JsonValue, now: JsonValue) =>
      changePiece({ ...BASE, performing: was }, { performing: now }).document.performing
    expect(ofAll(hand, 'guitar')).toEqual({ ...hand, hand: 'guitar' })
    expect(ofAll('guitar', { amount: 0.4 })).toEqual({ hand: 'guitar', amount: 0.4 })
    const pedal = { change: 'chords', depth: 0.5 }
    expect(becomes('part', 'pedal', pedal, 'bars')).toEqual([{ change: 'bars', depth: 0.5 }])
    expect(becomes('pedal', 'keys', pedal, 'bars')).toEqual([{ change: 'bars', depth: 0.5 }])
    expect(becomes('pedal', 'keys', 'bars', { depth: 0.5 })).toEqual([
      { change: 'bars', depth: 0.5 },
    ])

    // Half says how far down it goes as well as when it is changed.
    const half = { change: 'chords', depth: 0.5 }
    expect(becomes('part', 'pedal', { change: 'bars', depth: 1 }, 'half')).toEqual([half])
    expect(becomes('part', 'pedal', 'half', { change: 'bars' })).toEqual([
      { ...half, change: 'bars' },
    ])
    expect(becomes('part', 'send', 'hall', { room: -20 })).toEqual([{ hall: -12, room: -20 }])
    expect(becomes('part', 'send', ['hall', 'attic'], { hall: -3 })).toEqual([
      { hall: -3, attic: -12 },
    ])

    // What a part plays, in the way it did before.
    const ways: [JsonObject, string, JsonObject][] = [
      [{ notes: 'D4', velocity: 0.4 }, 'E4 F4', { notes: 'E4 F4', velocity: 0.4 }],
      [{ follow: 'chords', voices: 3 }, 'arp', { follow: 'arp', voices: 3 }],
      [{ motif: 'tune', at: 4 }, 'reply', { motif: 'reply', at: 4 }],
      [{ steps: 'x...', step: 0.5 }, 'x.x.', { steps: 'x.x.', step: 0.5 }],
      [{ cut: '0-4', speed: 0.5 }, '2:2 r:2', { cut: '2:2 r:2', speed: 0.5 }],
    ]
    for (const [was, now, both] of ways) {
      expect(becomes('play', 'keys', was, now), now).toEqual([both])
      const [[way, text], [field, value]] = Object.entries(was)
      expect(becomes('play', 'keys', text, { [field]: value }), way).toEqual([was])
    }
    // So it is with a motif that the change brings along, and an object with nothing in it changes nothing.
    const { document } = changePiece(
      {
        ...BASE,
        sections: { A: { bars: 4, play: { keys: { motif: 'tune', at: 4 }, bass: 'D2' } } },
      },
      { motifs: { reply: 'A4' }, sections: { A: { play: { keys: 'reply', bass: {} } } } },
    )
    expect(document.sections).toEqual({
      A: { bars: 4, play: { keys: { motif: 'reply', at: 4 }, bass: { notes: 'D2' } } },
    })
  })

  it('takes a text whole where it says all there is, or that a part plays in another way', () => {
    const play = (was: JsonValue, now: JsonValue) => {
      const base = { ...BASE, sections: { A: { bars: 4, play: { keys: was } } } }
      const { document, issues } = changePiece(base, { sections: { A: { play: { keys: now } } } })
      expect(issues).toEqual([])
      return (document as { sections: { A: { play: JsonObject } } }).sections.A.play.keys
    }
    expect(play({ notes: 'D4', velocity: 0.4 }, 'off')).toBe('off')
    expect(play({ hold: 'D3' }, 'hold')).toBe('hold')
    expect(play({ follow: 'chords', voices: 3 }, 'E4 F4')).toBe('E4 F4')
    // Rows of steps with nothing around them are a way to play as well.
    const rows = { kick: 'x...', snare: '..x.' }
    expect(play('C2:4', rows)).toEqual(rows)
    expect(play(rows, 'C2:4')).toBe('C2:4')
    // The spaces in a text are all that a part is sent to.
    const base = applyChange(BASE, { parts: { keys: { send: { hall: -14, room: -20 } } } })
    const { document } = changePiece(base as JsonObject, { parts: { keys: { send: 'hall' } } })
    expect(document).toMatchObject({ parts: { keys: { send: 'hall' } } })
  })

  it('lets the drum that a part made room for go with the part it was of', () => {
    const base = applyChange(BASE, {
      parts: { keys: { duck: { by: 'drums', voice: 'snare', down: 9 } }, drums: 'drum-kit' },
    }) as JsonObject
    for (const duck of ['bass', { by: 'bass' }]) {
      const { document, issues } = changePiece(base, { parts: { keys: { duck } } })
      expect(document).toMatchObject({ parts: { keys: { duck: { by: 'bass', down: 9 } } } })
      expect((document as { parts: { keys: JsonObject } }).parts.keys.duck).not.toHaveProperty(
        'voice',
      )
      expect(issues.map(issueLine)).toEqual([
        'parts.keys.duck.by: makes room for another part now, so "voice" of the one before went',
      ])
    }
    // The part that is there already is no other one, also where it stands in a list.
    const inList = applyChange(base, { parts: { keys: { duck: { by: ['drums'] } } } }) as JsonObject
    for (const [was, duck] of [
      [base, 'drums'],
      [base, { by: 'drums' }],
      [inList, ['drums']],
    ] as [JsonObject, JsonValue][]) {
      const { document, issues } = changePiece(was, { parts: { keys: { duck } } })
      expect({ document, issues }).toEqual({ document: was, issues: [] })
    }
  })

  it('puts another way to play in the place of the one before', () => {
    const steps = { steps: { C2: 'x...' } }
    const { document, said } = changed({ sections: { A: { play: { bass: steps } } } })
    expect(document).toMatchObject({ sections: { A: { play: { keys: 'D4:4' } } } })
    const { play } = (document.sections as Record<string, { play: JsonObject }>).A
    expect(play.bass).toEqual(steps)
    expect(said).toEqual([
      'sections.A.play.bass.steps: is another way to play, so "follow" and "line" of the one before went',
    ])
  })

  it('adds to the way there is when it names it, or names none', () => {
    const { document } = changed({ sections: { A: { play: { bass: { range: ['E1', 'E2'] } } } } })
    const { play } = (document.sections as Record<string, { play: JsonObject }>).A
    expect(play.bass).toEqual({ follow: 'bass', line: 'walk', range: ['E1', 'E2'] })
  })

  it('shortens the notes of the way there is, and is none of its own', () => {
    const { document, said } = changed({ sections: { A: { play: { bass: { hold: 0.5 } } } } })
    const { play } = (document.sections as Record<string, { play: JsonObject }>).A
    expect(play.bass).toEqual({ follow: 'bass', line: 'walk', hold: 0.5 })
    expect(said).toEqual([])
  })

  it('takes a note that is held for another way to play, also where notes said how long they last', () => {
    const before = (bass: JsonObject): JsonObject => ({
      ...BASE,
      sections: { A: { bars: 4, play: { bass } } },
    })
    const held = { sections: { A: { play: { bass: { hold: 'C3' } } } } }
    for (const [way, more] of [
      ['notes', { notes: 'D2:4', hold: 0.5 }],
      ['follow', { follow: 'bass', hold: 0.8 }],
    ] as const) {
      const { document, issues } = changePiece(before(more), held)
      expect(document.sections).toEqual({ A: { bars: 4, play: { bass: { hold: 'C3' } } } })
      expect(issues.map(issueLine)).toEqual([
        `sections.A.play.bass.hold: is another way to play, so "${way}" and "hold" of the one before went`,
      ])
    }
  })

  it('lets a part rest that it takes from a section with nothing of that part to take', () => {
    const { document, said } = changed({
      sections: { B: { like: 'A', play: { bass: null, keys: 'A3:4' } } },
    })
    expect((document.sections as Record<string, JsonObject>).B).toEqual({
      like: 'A',
      play: { keys: 'A3:4', bass: 'off' },
    })
    expect(said).toEqual(['sections.B.play.bass: null was read as "off"'])
  })

  it('takes away what a section says of a part itself', () => {
    const { document, said } = changed({ sections: { A: { play: { bass: null } } } })
    expect(document.sections).toEqual({ A: { bars: 4, play: { keys: 'D4:4' } } })
    expect(said).toEqual([])
  })

  it('says nothing in a section of a part that is gone', () => {
    const { document, said } = changed({
      parts: { bass: null },
      sections: { B: { like: 'A', play: { bass: null } } },
    })
    expect((document.sections as Record<string, JsonObject>).B).toEqual({ like: 'A', play: {} })
    expect(said).toEqual([])
  })

  it('says where a part plays again whose rest is taken back', () => {
    const rests = (play: JsonObject): JsonObject => ({
      ...BASE,
      sections: { ...(BASE.sections as JsonObject), B: { like: 'A', play } },
    })
    const change = { sections: { B: { play: { bass: null } } } }
    // The same change sent once more: the part rested after the first.
    const once = changePiece(rests({}), change)
    expect(once.document).toMatchObject({ sections: { B: { play: { bass: 'off' } } } })
    const twice = changePiece(once.document, change)
    expect((twice.document.sections as Record<string, JsonObject>).B).toEqual({
      ...{ like: 'A', play: {} },
    })
    expect(twice.issues.map(issueLine)).toEqual([
      'sections.B.play.bass: null took "off" away here, so it plays what it does in A again. "off" has it rest',
    ])
    // What is taken back and was no rest is what null is for, and so is a rest that nothing stands behind.
    expect(changePiece(rests({ bass: 'D2:4' }), change).issues).toEqual([])
    const drums = { sections: { B: { play: { drums: null } } } }
    expect(changePiece(rests({ drums: 'off' }), drums).issues).toEqual([])
  })

  it('says that it cannot take from a section what moves in the one it is like', () => {
    const A = { bars: 4, moves: { 'keys.level': [-12, 0] } }
    const C = { like: 'B', moves: { 'keys.level': 3 } }
    const base = { ...BASE, sections: { A, B: { like: 'A' }, C, D: { like: 'B' } } }
    const said = (section: string, move = 'keys.level'): string[] =>
      changePiece(base, { sections: { [section]: { moves: { [move]: null } } } }).issues.map(
        (issue) => `${issue.kind}: ${issueLine(issue)}`,
      )
    for (const like of ['B', 'D']) {
      expect(said(like)).toEqual([
        `mended: sections.${like}.moves.keys.level: null was left out, since this move stands in A, which ${like} is like, and goes on here: write where it is to stand, as one value`,
      ])
    }
    // What a section says itself it takes, and nothing is said of what is nowhere.
    expect([said('A'), said('C'), said('B', 'keys.pan')]).toEqual([[], [], []])
  })

  it('says so of a pedal as well, and of all else that a section has from the one it is like', () => {
    const A = { chords: 'C | F', tempo: 90, pedal: { keys: 'bars' }, moves: { 'keys.pan': 0.5 } }
    const base = { ...BASE, sections: { A, B: { like: 'A', key: 'F major' }, C: { like: 'B' } } }
    const said = (section: string, change: JsonObject): string[] => {
      const { document, issues } = changePiece(base, { sections: { [section]: change } })
      expect(Object.keys((document.sections as JsonObject)[section] as JsonObject)[0]).toBe('like')
      return issues.map(issueLine)
    }
    const since = (what: string, like: string): string =>
      `null was left out, since this${what} stands in A, which ${like} is like, and goes on here: `
    for (const like of ['B', 'C']) {
      expect(said(like, { pedal: { keys: null } })).toEqual([
        `sections.${like}.pedal.keys: ${since(' pedal', like)}write "off" where it is to be up`,
      ])
      expect(said(like, { tempo: null, chords: null, moves: null })).toEqual(
        ['tempo', 'chords', 'moves'].map(
          (field) => `sections.${like}.${field}: ${since('', like)}write what is meant instead`,
        ),
      )
    }
    // What it says itself is taken, and what stands nowhere is as it is usual.
    expect(said('B', { key: null, pickup: null, pedal: { bass: null } })).toEqual([])
  })

  it('takes no list for the parts, and leaves those that are there', () => {
    const parts = [{ name: 'keys', level: -4 }]
    const { document, said } = changed({ title: 'Other', parts, sections: 'A B' })
    expect(document).toEqual({ ...BASE, title: 'Other' })
    expect(said).toEqual([
      'parts: is a list of 1, where parts by their names are meant, written as an object',
      'sections: is "A B", where sections by their names are meant, written as an object',
    ])
  })

  it('takes all of them away for null, and puts in what there was none of', () => {
    const motifs = ['D4 E4']
    const { document, said } = changed({ spaces: null, motifs })
    // What is wrong with those is said when the piece is read.
    expect(document).toEqual({ parts: BASE.parts, sections: BASE.sections, motifs })
    expect(said).toEqual([])
  })

  it('leaves what it was handed as it was', () => {
    const change = { parts: { keys: { sound: 'harp' } }, sections: 'A B' }
    const before = structuredClone([BASE, change])
    changed(change)
    expect([BASE, change]).toEqual(before)
  })
})
