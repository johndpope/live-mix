// A change that names an effect, in every place that sound goes through some:
// a part, a group, a space and the mix of a piece, and a whole sound effect or
// one of its layers. A lone effect is most often written in a list, and a sound
// effect keeps each of its own so. What the change does not say of it stays,
// as it does wherever else a change goes into something.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { type Issue, issueLine } from '../issues'
import { changePiece } from '../piece/change'
import { checkPiece } from '../piece/check'
import { readRecipe, type SoundRecipe } from '../sound'

const PIECE: JsonObject = {
  ...{ title: 'A test', tempo: 120, key: 'C major' },
  parts: { keys: { sound: 'felt-piano', group: 'soft', send: 'hall' } },
  groups: { soft: { level: -1 } },
  spaces: { hall: { device: 'hall-reverb' } },
  sections: { A: { bars: 1, chords: 'C', play: { keys: 'C4:4' } } },
}
const SOUND: JsonObject = {
  title: 'A test',
  layers: { hit: { kind: 'struck', material: 'glass', size: 0.3 } },
}

/** Every place where effects can stand, by the names that lead there. */
const PLACES: [string, JsonObject, readonly string[]][] = [
  ['a part', PIECE, ['parts', 'keys', 'effects']],
  ['a group', PIECE, ['groups', 'soft', 'effects']],
  ['a space', PIECE, ['spaces', 'hall', 'effects']],
  ['a mix', PIECE, ['mix', 'effects']],
  ['a sound effect', SOUND, ['effects']],
  ['a layer of one', SOUND, ['layers', 'hit', 'effects']],
]

/** `whole` with something at a place in it. */
function having(whole: JsonObject, place: readonly string[], value: JsonValue): JsonObject {
  const all = structuredClone(whole)
  const [last, ...way] = [...place].reverse()
  way.reduceRight((within, name) => (within[name] ??= {}) as JsonObject, all)[last] = value
  return all
}

const at = (document: JsonObject, place: readonly string[]): JsonValue | undefined =>
  place.reduce<JsonValue | undefined>((within, name) => (within as JsonObject)?.[name], document)

/** The whole that comes of a change that says `now` where `was` stood, and what is said of the change. */
async function changed(
  [, whole, place]: (typeof PLACES)[number],
  was: JsonValue,
  now: JsonValue,
): Promise<{ document: JsonObject; said: readonly Issue[] }> {
  const change = place.reduceRight<JsonValue>((within, name) => ({ [name]: within }), now)
  const before = having(whole, place, was)
  if (whole === SOUND) {
    const from = () => before as unknown as SoundRecipe
    const { document, issues } = readRecipe({ ...(change as JsonObject), from: 'it' }, { from })
    return { document: document ?? {}, said: issues }
  }
  const { document, issues } = changePiece(before, change as JsonObject)
  // What is wrong with what it comes to is said once the piece is read.
  return { document, said: [...issues, ...(await checkPiece(document)).issues] }
}

/** The effects that stand there after the change, each written as an object, and what is said, with no word of where. */
async function after(where: (typeof PLACES)[number], was: JsonValue, now: JsonValue) {
  const { document, said } = await changed(where, was, now)
  const place = where[2].join('.')
  const effects = [at(document, where[2]) ?? []].flat()
  return {
    is: effects.map((each) => (typeof each === 'string' ? { device: each } : each)),
    said: said.map((each) => `${each.kind}: ${issueLine(each).replace(place, 'effects')}`),
  }
}

const GLUED = { device: 'tape', preset: 'Hot glue', params: { drive: 0.7, hiss: 0 } }
const went = (what: string): string[] => [
  `mended: effects.device: has another device now, so ${what} of the one before went`,
]

describe.each(PLACES)('an effect of %s that a change names', (...where) => {
  it.each<[string, JsonObject, JsonValue, JsonObject]>([
    [
      'the one knob that it turns',
      GLUED,
      { device: 'tape', params: { drive: 0.4 } },
      { ...GLUED, params: { drive: 0.4, hiss: 0 } },
    ],
    [
      'a knob where none was turned',
      { device: 'tape', preset: 'Hot glue' },
      { device: 'tape', params: { drive: 0.4 } },
      { device: 'tape', preset: 'Hot glue', params: { drive: 0.4 } },
    ],
    [
      'a knob of the one there is, whose name it leaves out',
      GLUED,
      { params: { drive: 0.4 } },
      { ...GLUED, params: { drive: 0.4, hiss: 0 } },
    ],
    [
      'its preset, and leaves the knobs',
      GLUED,
      { device: 'tape', preset: 'Quarter inch' },
      { ...GLUED, preset: 'Quarter inch' },
    ],
    ['nothing by its name in an object', GLUED, { device: 'tape' }, GLUED],
    ['nothing by its name alone', GLUED, 'tape', GLUED],
  ])('changes %s', async (_, was, now, is) => {
    // It does the same whether that stands alone or in a list.
    for (const stands of [was, [was]]) {
      expect(await after(where, stands, now)).toEqual({ is: [is], said: [] })
    }
  })

  it('takes nothing with it that was the preset or a knob of another device, and that is told', async () => {
    const { device, preset, params } = GLUED
    const cases: [JsonObject, string][] = [
      [GLUED, '"preset" and "params"'],
      [{ device, preset }, '"preset"'],
      [{ device, params }, '"params"'],
    ]
    for (const [was, what] of cases) {
      const said = went(what)
      for (const stands of [was, [was]]) {
        const echo = { device: 'tape-echo', params: { mix: 0.2 } }
        expect(await after(where, stands, echo)).toEqual({ is: [echo], said })
        for (const now of ['chorus', { device: 'chorus' }]) {
          expect(await after(where, stands, now)).toEqual({ is: [{ device: 'chorus' }], said })
        }
      }
    }
    // One that is there by its name alone has nothing that could go.
    for (const stands of ['tape', ['tape'], [{ device }]]) {
      const { said } = await after(where, stands, { device: 'chorus' })
      expect(said).toEqual([])
    }
  })

  it('has all that was said beside its name once that is put right, or is given', async () => {
    const unnamed = { preset: GLUED.preset, params: GLUED.params }
    const slip = { ...GLUED, device: 'taep' }
    for (const stands of [slip, [slip], unnamed, [unnamed]]) {
      for (const now of ['tape', { device: 'tape' }]) {
        expect(await after(where, stands, now)).toEqual({ is: [GLUED], said: [] })
      }
    }
  })

  it('keeps all of it where the change has a slip in its name, until that is put right', async () => {
    const turned = { ...GLUED, params: { drive: 0.4, hiss: 0 } }
    for (const stands of [GLUED, [GLUED]]) {
      const refused = await after(where, stands, { device: 'taep', params: { drive: 0.4 } })
      expect(refused).toEqual({
        is: [{ ...turned, device: 'taep' }],
        said: ['wrong: effects.device: there is no effect "taep". Nearest: tape.'],
      })
      expect(await after(where, refused.is, 'tape')).toEqual({ is: [turned], said: [] })
      // It is still of the one that was meant, so another one in its place takes none of it.
      const other = await after(where, refused.is, 'chorus')
      expect(other).toEqual({ is: [{ device: 'chorus' }], said: went('"preset" and "params"') })
    }
    // A name that is a slip of none has what is meant for the one that takes its place.
    const guessed = await after(
      where,
      [{ device: 'tape-delay', params: { mix: 0.2 } }],
      'tape-echo',
    )
    expect(guessed).toEqual({ is: [{ device: 'tape-echo', params: { mix: 0.2 } }], said: [] })
    // A slip in the name of another one is none in this one's, also where both are near.
    for (const device of ['chorsu', 'tape-ehco']) {
      const { is, said } = await after(where, [GLUED], { device })
      expect(is).toEqual([{ device }])
      expect(said).toContain(went('"preset" and "params"')[0])
    }
    // Nor is a chain that is called after the effect in it.
    const bridge = { device: 'buzzing-bridge', params: { mix: 0.2 } }
    const chain = await after(where, [bridge], 'buzzing-bridge-harp')
    expect(chain.said).toEqual(went('"params"'))
  })

  it('takes the place of several, which is told, and says of several which it is', async () => {
    const both = [GLUED, { device: 'chorus' }]
    const instead =
      'mended: effects: takes the place of a list of 2 effects, so none of those is left: a list is written whole, with each of them in it'
    for (const now of ['tape', { device: 'tape' }]) {
      expect(await after(where, both, now)).toEqual({ is: [{ device: 'tape' }], said: [instead] })
    }
    expect(await after(where, both, { params: { drive: 0.4 } })).toEqual({
      is: both,
      said: [
        'wrong: effects: is a list of 2 effects, and "params" says of none of them which: a list is written whole, with each of them in it',
      ],
    })
  })

  it('is all there is where it stands in a list, and gone for null', async () => {
    const bare = { device: 'tape', params: { drive: 0.4 } }
    expect(await after(where, [GLUED], [bare])).toEqual({ is: [bare], said: [] })
    expect(await after(where, [GLUED], ['tape'])).toEqual({ is: [{ device: 'tape' }], said: [] })
    expect(await after(where, [GLUED], null)).toEqual({ is: [], said: [] })
  })
})
