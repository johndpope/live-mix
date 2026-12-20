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
    const { document, said } = changed({ parts: { keys: { level: -4 } }, title: 'Lower' })
    const { keys, bass } = BASE.parts as Record<string, JsonObject>
    expect(document).toEqual({
      ...BASE,
      title: 'Lower',
      parts: { keys: { ...keys, level: -4 }, bass },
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

  it('lets a preset that is the sound itself go in the same way, and all that was of it', () => {
    const moves = { 'tremolo.rate': 3, level: [-3, 0] }
    const its = { preset: 'Ember tine keys', params: { cutoff: 800 }, level: -3, moves }
    for (const keys of ['felt-piano', { sound: 'felt-piano' }]) {
      const { document, issues } = changePiece({ parts: { keys: its } }, { parts: { keys } })
      expect(document).toEqual({
        parts: { keys: { sound: 'felt-piano', level: -3, moves: { level: [-3, 0] } } },
      })
      expect(issues.map(issueLine)).toEqual([
        'parts.keys.sound: has another sound now, so "preset", "params" and the move of "tremolo.rate" of the one before went',
      ])
    }
    // The same one spelled in another way takes nothing with it.
    for (const sound of ['Ember tine keys', 'ember-tine-keys']) {
      const { document, issues } = changePiece({ parts: { keys: its } }, { parts: { keys: sound } })
      expect([document, issues]).toEqual([{ parts: { keys: { ...its, sound } } }, []])
    }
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

  describe('with moves in it', () => {
    /** Where the part and the space of it both move, by controls of their own and by what all of them have. */
    const MOVED: JsonObject = {
      ...{ title: 'A test', tempo: 100 },
      parts: {
        keys: {
          ...{ sound: 'felt-piano', preset: 'Intimate', effects: ['auto-filter'] },
          moves: {
            ...{
              'felt-piano.felt': [0, 1],
              hardness: [0.2, 0.6],
              'auto-filter.cutoffHz': [400, 4000],
            },
            ...{ level: [-6, 0], pan: [-1, 1], 'keys.dynamics': ['p', 'f'] },
          },
        },
      },
      groups: {
        all: { effects: ['tape', 'chorus'], moves: { 'tape.drive': 0.4, 'chorus.mix': 0.5 } },
      },
      spaces: {
        hall: { device: 'expanse', moves: { 'expanse.width': [0.2, 1], decay: 4, level: [-6, 0] } },
      },
      sections: {
        A: {
          ...{ bars: 1, play: { keys: 'D4:4' } },
          moves: { 'keys.felt-piano.felt': 0.5, 'keys.level': -3, 'hall.expanse.width': 0.4 },
        },
        B: { like: 'A', moves: { 'keys.felt-piano.felt': 0.2, 'keys.grit': 0.1, 'hall.mix': 0.8 } },
      },
      form: 'A B',
    }
    const without = (names: readonly string[], place: readonly string[]): JsonObject => {
      const none = Object.fromEntries(names.map((name) => [name, null]))
      const at = [...place, 'moves'].reduceRight<JsonValue>((all, key) => ({ [key]: all }), none)
      return at as JsonObject
    }
    /** What a change comes to, which can be read, and what is said of it. */
    const moved = async (change: JsonObject, base = MOVED): Promise<[JsonObject, string[]]> => {
      const { document, issues } = changePiece(base, change)
      const { issues: found } = await checkPiece(document)
      expect(found.filter(({ kind }) => kind === 'wrong').map(issueLine)).toEqual([])
      return [document, issues.map(issueLine)]
    }

    it('lets the moves of a sound go with it, out of the sections too, and all else that moves stay', async () => {
      for (const keys of ['tine-piano', { sound: 'tine-piano' }]) {
        const [document, said] = await moved({ parts: { keys } })
        const left = [
          without(['felt-piano.felt'], ['parts', 'keys']),
          without(['keys.felt-piano.felt'], ['sections', 'A']),
          without(['keys.felt-piano.felt', 'keys.grit'], ['sections', 'B']),
          { parts: { keys: { sound: 'tine-piano', preset: null } } },
        ].reduce((all, each) => applyChange(all, each) as JsonObject, MOVED)
        expect(document).toEqual(left)
        expect(said).toEqual([
          'parts.keys.sound: has another sound now, so "preset" and the moves of "felt-piano.felt" and "grit" of the one before went',
        ])
      }
    })

    it('lets those of a device go with it in the same way', async () => {
      for (const hall of ['plate-reverb', { device: 'plate-reverb' }]) {
        const [document, said] = await moved({ spaces: { hall } })
        const left = [
          without(['expanse.width'], ['spaces', 'hall']),
          without(['hall.expanse.width'], ['sections', 'A']),
          { spaces: { hall: { device: 'plate-reverb' } } },
        ].reduce((all, each) => applyChange(all, each) as JsonObject, MOVED)
        expect(document).toEqual(left)
        expect(said).toEqual([
          'spaces.hall.device: has another device now, so the move of "expanse.width" of the one before went',
        ])
      }
    })

    it('lets those of an effect go once it is gone, and what was set in it where another is in its place', async () => {
      const went = (place: string, what: string): string =>
        `${place}, so ${what} of the one before went`
      const filter = 'the move of "auto-filter.cutoffHz"'
      const cases: [change: JsonObject, said: string[]][] = [
        [
          { parts: { keys: { effects: 'chorus' } } },
          [went('parts.keys.effects.device: has another device now', filter)],
        ],
        [
          { parts: { keys: { effects: null } } },
          [went('parts.keys.effects: has no effects now', filter)],
        ],
        [
          { groups: { all: { effects: ['chorus'] } } },
          [went('groups.all.effects: has other effects now', 'the move of "tape.drive"')],
        ],
        [
          { parts: { keys: { sound: 'tine-piano', effects: [] } } },
          [
            went(
              'parts.keys.sound: has another sound now',
              '"preset" and the moves of "felt-piano.felt" and "grit"',
            ),
            went('parts.keys.effects: has no effects now', filter),
          ],
        ],
        // The one effect of an object is still the same one, with another knob.
        [{ parts: { keys: { effects: { params: { type: 'Highpass' } } } } }, []],
      ]
      for (const [change, said] of cases) expect((await moved(change))[1]).toEqual(said)

      const one = { effects: { device: 'tape', params: { drive: 0.4 } } }
      const wide = { device: 'expanse', effects: 'tape', moves: { 'tape.drive': 0.4 } }
      const base = {
        ...{ ...MOVED, mix: one, spaces: { hall: wide } },
        sections: { A: { bars: 1, play: { keys: 'D4:4' }, moves: { 'hall.tape.age': 0.4 } } },
        form: 'A',
      }
      expect((await moved({ mix: { effects: { device: 'chorus' } } }, base))[1]).toEqual([
        went('mix.effects.device: has another device now', '"params"'),
      ])
      expect((await moved({ spaces: { hall: { effects: 'chorus' } } }, base))[1]).toEqual([
        went(
          'spaces.hall.effects.device: has another device now',
          'the moves of "tape.drive" and "tape.age"',
        ),
      ])
      const room = { hall: { effects: { device: 'chorus' } } }
      const held = { ...base, spaces: { hall: { ...wide, ...one } } }
      expect((await moved({ spaces: room }, held))[1]).toEqual([
        went(
          'spaces.hall.effects.device: has another device now',
          '"params" and the moves of "tape.drive" and "tape.age"',
        ),
      ])
    })

    it('leaves what the change brings as well, beside the sound that had it', async () => {
      const moves = { 'tape.drive': 0.4, 'expanse.mix': 0.5, 'chorus.mix': 0.2 }
      const sound = 'Slowed tape piano'
      const base = {
        ...MOVED,
        parts: { keys: { sound, effects: ['chorus'], moves } },
        sections: { A: { bars: 1, play: { keys: 'D4:4' }, moves: { 'keys.tape.age': 0.3 } } },
        ...{ groups: {}, spaces: {}, form: 'A' },
      }
      const [document, said] = await moved(
        { parts: { keys: { sound: 'harp', effects: ['tape'] } } },
        base,
      )
      const { parts, sections } = document as Record<string, Record<string, JsonObject>>
      expect(parts.keys.moves).toEqual({ 'tape.drive': 0.4 })
      expect(sections.A.moves).toEqual({ 'keys.tape.age': 0.3 })
      expect(said).toEqual([
        'parts.keys.sound: has another sound now, so the move of "expanse.mix" of the one before went',
        'parts.keys.effects: has other effects now, so the move of "chorus.mix" of the one before went',
      ])
    })

    /** What is left of the moves of a part, and what of the change is said. */
    const left = (part: JsonObject, now: JsonValue): [string[], string[]] => {
      const { document, issues } = changePiece({ parts: { a: part } }, { parts: { a: now } })
      const { moves } = (document.parts as Record<string, JsonObject>).a
      return [Object.keys(moves as JsonObject), issues.map(({ message }) => message)]
    }

    it('lets one go that both sounds have, where it goes through what the one before had alone', () => {
      const moves = { type: ['Concert', 'Pan pipes'], release: [0.5, 8] }
      expect(left({ sound: 'flute', moves }, 'string-bass')).toEqual([
        ['release'],
        ['has another sound now, so the move of "type" of the one before went'],
      ])
    })

    it('lets all go that may have been of a sound that nobody knows here, and that such a one may lack', () => {
      const said = (what: string): string[] => [
        `has another sound now, so ${what} of the one before went`,
      ]
      const effects = ['auto-filter']
      const both = { level: -3, pan: [0, 1], 'auto-filter.cutoffHz': [400, 4000] }
      const moves = { ...both, 'tape.drive': 0.4, release: 0.5 }
      const attack = { ...both, attack: 0.5 }
      const all = Object.keys(both)
      // A preset of a pack has effects of its own, and what a person has can be played as it lies.
      expect(left({ sound: 'soft-pedal-first-snow', effects, moves }, 'tine-piano')).toEqual([
        [...all, 'release'],
        said('the move of "tape.drive"'),
      ])
      for (const other of ['lib:frhxzxkxszvk', 'soft-pedal-first-snow', 'takes/bell.wav']) {
        for (const sound of ['dusk', 'lib:abcdefghjkmn']) {
          expect(left({ sound, effects, moves: attack }, { sound: other }), other).toEqual([
            all,
            said('the move of "attack"'),
          ])
        }
      }
      // With other effects beside it the sound is what it was, and what only it can have had stays.
      const filter = [
        'has other effects now, so the move of "auto-filter.cutoffHz" of the one before went',
      ]
      const more = { effects: ['chorus'] }
      expect(left({ sound: 'lib:abcdefghjkmn', effects, moves: attack }, more)).toEqual([
        ['level', 'pan', 'attack'],
        filter,
      ])
      expect(left({ sound: 'soft-pedal-first-snow', effects, moves }, more)).toEqual([
        ['level', 'pan', 'tape.drive', 'release'],
        filter,
      ])
      // So it is where the sound is another one as well.
      const packed = { sound: 'soft-pedal-first-snow', ...more }
      expect(left({ sound: 'felt-piano', effects, moves: { ...both, felt: 0.5 } }, packed)).toEqual(
        [
          ['level', 'pan'],
          [...said('the move of "felt"'), ...filter],
        ],
      )
    })

    it('leaves what the change writes, what was of nothing and what is of another part', () => {
      const felt = { sound: 'felt-piano', moves: { felt: 0.5, 'felt-piano.felled': 1 } }
      const goes = 'has another sound now, so the move of "felt" of the one before went'
      expect(left(felt, 'harp')).toEqual([['felt-piano.felled'], [goes]])
      expect(left(felt, { sound: 'harp', moves: { felt: 0.2 } })).toEqual([
        ['felt', 'felt-piano.felled'],
        [],
      ])
      // A sound that was misspelt is of nothing, and what stands beside it was meant for the one it is now.
      expect(left({ sound: 'felt-pinao', moves: { attack: 1, felt: 0.5 } }, 'felt-piano')).toEqual([
        ['attack', 'felt'],
        [],
      ])
      const sound = 'soft-pedal-first-snow'
      const moves = { 'pad.tape.drive': 0.4, 'pad.2.tape.drive': 0.4, 'pad.2.level': -3 }
      const base = {
        parts: { pad: { sound }, 'pad.2': { sound } },
        sections: { A: { moves }, B: { moves } },
      }
      const change = {
        parts: { pad: 'harp' },
        sections: { B: { moves: { 'pad.tape.drive': 0.2 } } },
      }
      const { document, issues } = changePiece(base, change)
      const others = { 'pad.2.tape.drive': 0.4, 'pad.2.level': -3 }
      expect(document.sections).toEqual({
        A: { moves: others },
        B: { moves: { ...others, 'pad.tape.drive': 0.2 } },
      })
      expect(issues).toHaveLength(1)
    })

    it('does so for what is a text before and after, and for a chain that is a space', () => {
      const base = {
        parts: { keys: 'felt-piano' },
        spaces: { hall: { device: 'Close chamber', moves: { 'hall-reverb.midDecay': 3 } } },
        sections: { A: { moves: { 'keys.felt': 0.5, 'hall.stereo-detune.mix': 0.4 } } },
      }
      const { document, issues } = changePiece(base, {
        ...{ parts: { keys: 'harp' }, spaces: { hall: 'hall-reverb' } },
      })
      expect(document).toEqual({
        parts: { keys: 'harp' },
        spaces: { hall: { device: 'hall-reverb', moves: { 'hall-reverb.midDecay': 3 } } },
        sections: { A: { moves: {} } },
      })
      expect(issues.map(issueLine)).toEqual([
        'parts.keys.sound: has another sound now, so the move of "felt" of the one before went',
        'spaces.hall.device: has another device now, so the move of "stereo-detune.mix" of the one before went',
      ])
    })

    it('names four of them, and counts the rest', () => {
      const names = ['felt', 'grit', 'damper', 'thump', 'action', 'width']
      const said = (count: number): string => {
        const moves = Object.fromEntries(names.slice(0, count).map((name) => [name, 0.5]))
        return left({ sound: 'felt-piano', moves }, 'harp')[1].join()
      }
      expect(said(4)).toContain('the moves of "felt", "grit", "damper" and "thump" of the one')
      expect(said(6)).toContain('the moves of "felt", "grit", "damper", "thump" and 2 more of the')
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

    // Half says how far down it goes as well as when it is changed, however it is spelled.
    const half = { change: 'chords', depth: 0.5 }
    for (const text of ['half', 'Half', 'half-pedal']) {
      expect(becomes('part', 'pedal', { change: 'bars', depth: 0.8 }, text), text).toEqual([half])
    }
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

  it('takes a text whole where it says all there is', () => {
    const play = (was: JsonValue, now: JsonValue) => {
      const base = { ...BASE, sections: { A: { bars: 4, play: { keys: was } } } }
      const { document, issues } = changePiece(base, { sections: { A: { play: { keys: now } } } })
      expect(issues).toEqual([])
      return (document as { sections: { A: { play: JsonObject } } }).sections.A.play.keys
    }
    expect(play({ notes: 'D4', velocity: 0.4 }, 'off')).toBe('off')
    expect(play({ hold: 'D3' }, 'hold')).toBe('hold')
    expect(play({ notes: 'D4' }, 'chords')).toBe('chords')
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
    // The part that is there already is no other one, also where one of the two stands in a list.
    const inList = applyChange(base, { parts: { keys: { duck: { by: ['drums'] } } } }) as JsonObject
    for (const [was, duck, is] of [
      [base, 'drums', base],
      [base, { by: 'drums' }, base],
      [inList, ['drums'], inList],
      [base, ['drums'], inList],
      [base, { by: ['drums'] }, inList],
      [inList, 'drums', base],
    ] as [JsonObject, JsonValue, JsonObject][]) {
      const { document, issues } = changePiece(was, { parts: { keys: { duck } } })
      expect({ document, issues }).toEqual({ document: is, issues: [] })
    }
    const two = changePiece(base, { parts: { keys: { duck: ['drums', 'bass'] } } })
    expect(two.issues.map(({ path }) => path)).toEqual(['parts.keys.duck.by'])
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

  it('tells what goes with the way before for a text as well, where that said more than how it plays', () => {
    const play = (was: JsonValue, now: JsonValue): string[] => {
      const base = { ...BASE, sections: { A: { bars: 4, play: { keys: was } } } }
      const { document, issues } = changePiece(base, { sections: { A: { play: { keys: now } } } })
      expect(document.sections).toEqual({ A: { bars: 4, play: { keys: now } } })
      return issues.map(issueLine)
    }
    const told = (what: string): string[] => [
      `sections.A.play.keys: is another way to play, so ${what} of the one before went`,
    ]
    const notes = { notes: 'D4', velocity: 60, hold: 0.8 }
    for (const now of ['chords', ['chords'], 'hold']) {
      for (const was of [notes, [notes]]) {
        expect(play(was, now)).toEqual(told('"notes", "velocity" and "hold"'))
      }
    }
    expect(play({ follow: 'chords', voices: 3 }, 'E4 F4')).toEqual(told('"follow" and "voices"'))
    expect(play({ hold: 'D3', velocity: 60 }, 'hold')).toEqual(told('"hold" and "velocity"'))
    // One that rests plays in no way, and a list is known to be all that is played.
    for (const now of ['off', ['D4', 'F4']]) expect(play(notes, now)).toEqual([])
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
    expect(said).toEqual([
      'parts: "bass" went, with all that the sections play, pedal and move of it',
    ])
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
