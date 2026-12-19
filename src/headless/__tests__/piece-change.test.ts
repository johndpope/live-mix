import { describe, expect, it } from 'vitest'
import { type JsonObject } from '../../core/json'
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
    // One word is all of the part, and the line says what would have kept the rest.
    expect(changed({ parts: { keys: 'Felt Piano' } }).said).toEqual([
      'parts.keys: is "Felt Piano" and nothing else now, so "preset", "params" and "level" of the one before went. "keys": {"sound": "Felt Piano"} keeps them',
    ])
  })

  it('says what goes with a part that a change names by a sound alone, and how it stays', () => {
    const { document, said } = changed({ parts: { keys: 'harp' } })
    expect(document).toEqual({ ...BASE, parts: { keys: 'harp', bass: { sound: 'string-bass' } } })
    expect(said).toEqual([
      'parts.keys: is "harp" and nothing else now, so "preset", "params" and "level" of the one before went. "keys": {"sound": "harp"} keeps "level"',
    ])
    // What the line says to write does that.
    const kept = changed({ parts: { keys: { sound: 'harp' } } }).document
    expect(kept).toMatchObject({ parts: { keys: { sound: 'harp', level: -2 } } })
    expect(changed({ parts: { keys: 'felt-piano' } }).said).toEqual([
      'parts.keys: is "felt-piano" and nothing else now, so "preset", "params" and "level" of the one before went. "keys": {"sound": "felt-piano"} keeps them',
    ])
  })

  it('says it of a space that is named by a device alone as well', () => {
    const { document, said } = changed({ spaces: { hall: 'plate-reverb' } })
    expect(document.spaces).toEqual({ hall: 'plate-reverb' })
    expect(said).toEqual([
      'spaces.hall: is "plate-reverb" and nothing else now, so "preset" and "level" of the one before went. "hall": {"device": "plate-reverb"} keeps "level"',
    ])
  })

  it('says no more of it than of another sound, where nothing else could have stayed', () => {
    const left = (part: JsonObject): string[] =>
      changePiece({ ...BASE, parts: { keys: part } }, { parts: { keys: 'harp' } }).issues.map(
        issueLine,
      )
    expect(left({ sound: 'felt-piano', preset: 'Lean' })).toEqual([
      'parts.keys: has another sound now, so "preset" of the one before went',
    ])
    expect(left({ sound: 'felt-piano' })).toEqual([])
    // One that was not there before, and one that is taken away.
    expect(changed({ parts: { tune: 'flute', keys: null } }).said).toEqual([])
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
