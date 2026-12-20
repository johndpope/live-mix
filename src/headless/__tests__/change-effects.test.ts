// A change that names an effect, in every place that sound goes through some:
// a part, a group, a space and the mix of a piece, and a whole sound effect or
// one of its layers. A lone effect is most often written in a list, and a sound
// effect keeps each of its own so. What the change does not say of it stays,
// as it does wherever else a change goes into something.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { type Issue, issueLine } from '../issues'
import { isMap } from '../piece/change-mix'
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

const PLATE = { device: 'plate-reverb', preset: 'Long plate', params: { mix: 0.3, damping: 0.6 } }
/** What is told of a list that left something out, of a lone effect and of several. */
const lost = (what: string): string =>
  `mended: effects: is a list, which is written whole, so ${what}. `
const objectOf = (sent: JsonObject): string =>
  `An object in its place would have kept the rest: "effects": ${JSON.stringify(sent)}. What went is back once it is named`
const EACH = 'Each effect of a list is written with all that it keeps'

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

  it('is gone for null, and all there is where it stands in a list', async () => {
    expect(await after(where, [GLUED], null)).toEqual({ is: [], said: [] })
    const bare = { device: 'tape', params: { drive: 0.4 } }
    const { is } = await after(where, [GLUED], [bare])
    expect(is).toEqual([bare])
  })

  it.each<[string, JsonValue, JsonObject, string]>([
    [
      'the preset and a knob',
      { device: 'plate-reverb', params: { mix: 0.5 } },
      { device: 'plate-reverb', params: { mix: 0.5 } },
      'its preset "Long plate" and "damping" at 0.6',
    ],
    ...(['plate-reverb', { device: 'Plate Reverb' }] as const).map(
      (now): [string, JsonValue, JsonObject, string] => [
        `all of them where there is ${typeof now === 'string' ? 'its name' : 'an object with its name'} alone`,
        now,
        { device: 'plate-reverb' },
        'its preset "Long plate", "mix" at 0.3 and "damping" at 0.6',
      ],
    ),
  ])(
    'loses %s in a list, which is told with an object that keeps it',
    async (_, now, sent, what) => {
      const mix = isMap(sent.params) ? sent.params.mix : PLATE.params.mix
      const kept = { ...PLATE, params: { ...PLATE.params, mix } }
      for (const stands of [PLATE, [PLATE]]) {
        const { is, said } = await after(where, stands, [now])
        expect(is.map((each) => isMap(each) && [each.preset, each.params])).toEqual([
          [undefined, sent.params],
        ])
        expect(said).toEqual([`${lost(`plate-reverb lost ${what}`)}${objectOf(sent)}`])
        // What is offered is sent as it stands in place of the list, and what is told as gone is
        // named to what came of that.
        const [offered = ''] = /\{"device.*\}/.exec(said[0]) ?? []
        const instead = await after(where, stands, JSON.parse(offered) as JsonObject)
        expect(instead).toEqual({ is: [kept], said: [] })
        const params = what.includes('"mix"') ? PLATE.params : { damping: PLATE.params.damping }
        const named = { device: PLATE.device, preset: PLATE.preset, params }
        expect(await after(where, is, named)).toEqual({ is: [kept], said: [] })
      }
    },
  )

  it('tells of a list no more than what it says nothing of and what is another by that', async () => {
    const cases: [string, JsonObject, JsonObject, string][] = [
      [
        'a knob beside the preset that is named again',
        PLATE,
        { ...PLATE, params: { mix: 0.5 } },
        'plate-reverb lost "damping" at 0.6',
      ],
      [
        'the preset beside each knob that is named again',
        PLATE,
        { device: PLATE.device, params: PLATE.params },
        'plate-reverb lost its preset "Long plate"',
      ],
      [
        'the one knob that is not where it stands by itself',
        { device: 'plate-reverb', params: { decay: 0.7, damping: 0.6 } },
        { device: 'plate-reverb' },
        'plate-reverb lost "damping" at 0.6',
      ],
      [
        'a knob by the name on its panel, with a setting by its name',
        { device: 'saturator', params: { Oversampling: '1x' } },
        { device: 'saturator' },
        'saturator lost "Oversampling" at "1x"',
      ],
    ]
    for (const [name, was, now, what] of cases) {
      expect(await after(where, [was], [now]), name).toEqual({
        is: [now],
        said: [`${lost(what)}${objectOf(now)}`],
      })
    }
  })

  it.each<[string, JsonValue, JsonValue[]]>([
    ['the preset and each knob again', PLATE, [{ ...PLATE, params: { mix: 0.5, damping: 0.4 } }]],
    ['another preset', PLATE, [{ device: 'plate-reverb', preset: 'Dark plate' }]],
    [
      'a preset where there was none',
      { device: 'plate-reverb', params: PLATE.params },
      [{ device: 'plate-reverb', preset: 'Dark plate' }],
    ],
    [
      'each knob again, by the names on the panel',
      { device: 'plate-reverb', params: { predelayMs: 60, damping: 0.6 } },
      [{ device: 'Plate Reverb', params: { 'Pre-delay': 40, Damping: 0.5 } }],
    ],
    [
      'nothing, where all stood as it stands by itself',
      { device: 'plate-reverb', preset: 'Medium plate', params: { mix: 0.35 } },
      ['plate-reverb'],
    ],
    ['another device', PLATE, [{ device: 'chorus' }]],
    ['one more beside it', PLATE, ['chorus', PLATE]],
    ['nothing of one that it leaves out', [PLATE, GLUED], [GLUED]],
    [
      'the second of two and not the first',
      [
        { device: 'tape', params: { drive: 0.7 } },
        { device: 'tape', params: { hiss: 0 } },
      ],
      [{ device: 'tape', params: { hiss: 0 } }],
    ],
    ['nothing at all', PLATE, []],
  ])('tells nothing of a list that names %s', async (_, was, now) => {
    const { is, said } = await after(where, was, now)
    expect(is).toHaveLength(now.length)
    expect(said).toEqual([])
  })

  it('tells in one line what each of several lost, and that each is written with all of it', async () => {
    const both = [GLUED, PLATE]
    const bare: JsonObject[] = [
      { device: 'tape', params: { drive: 0.4 } },
      { ...PLATE, params: { mix: 0.5 } },
    ]
    const each =
      'tape lost its preset "Hot glue" and "hiss" at 0; plate-reverb lost "damping" at 0.6'
    expect(await after(where, both, bare)).toEqual({ is: bare, said: [`${lost(each)}${EACH}`] })
    // An object says of none of them which it is, also where one of the two is new or goes.
    const alone = 'plate-reverb lost its preset "Long plate", "mix" at 0.3 and "damping" at 0.6'
    for (const [was, now] of [
      [PLATE, ['tape', 'plate-reverb']],
      [both, ['plate-reverb']],
    ] as const) {
      expect((await after(where, was as JsonValue, [...now])).said).toEqual([
        `${lost(alone)}${EACH}`,
      ])
    }
    // Two of one device are told apart as the moves tell them.
    const twice: JsonObject[] = [
      { device: 'tape', params: { drive: 0.7 } },
      { device: 'tape', params: { hiss: 0 } },
    ]
    expect((await after(where, twice, ['tape', 'tape'])).said).toEqual([
      `${lost('tape lost "drive" at 0.7; tape 2 lost "hiss" at 0')}${EACH}`,
    ])
    // Four are named, and the others are counted.
    const turned = { drive: 0.7, wow: 0.1, flutter: 0.1, hiss: 0 }
    const many = [{ device: 'tape', preset: 'Hot glue', params: turned }, PLATE]
    expect((await after(where, many, ['tape', 'plate-reverb'])).said).toEqual([
      `${lost('tape lost its preset "Hot glue", "drive" at 0.7, "wow" at 0.1 and "flutter" at 0.1, and 4 more went')}${EACH}`,
    ])
  })

  it('tells of two of one device no more than what neither of those in the list says', async () => {
    const [drive, hiss] = [{ drive: 0.7 }, { hiss: 0 }]
    const twice: JsonObject[] = [
      { device: 'tape', params: { ...drive, wow: 0.1 } },
      { device: 'tape', params: { ...hiss, flutter: 0.1 } },
    ]
    const [first, second] = [drive, hiss].map((params) => ({ device: 'tape', params }))
    // The first is left out, or the two stand the other way round.
    expect((await after(where, twice, [second])).said).toEqual([
      `${lost('tape 2 lost "flutter" at 0.1')}${EACH}`,
    ])
    expect((await after(where, twice, [second, first])).said).toEqual([
      `${lost('tape lost "wow" at 0.1; tape 2 lost "flutter" at 0.1')}${EACH}`,
    ])
  })

  it.each(['Lnog plate', null])(
    'tells of a knob that went where %j is no preset, since that is all that is put right after',
    async (preset) => {
      const now = { device: 'plate-reverb', preset, params: { mix: 0.5 } }
      const { said } = await after(where, [PLATE], [now])
      expect(said).toContain(`${lost('plate-reverb lost "damping" at 0.6')}${objectOf(now)}`)
      expect(said).toHaveLength(2)
    },
  )

  it('tells it of the one that was meant where the name in the list is a letter off', async () => {
    const { said } = await after(where, [PLATE], [{ device: 'plate-revreb', params: { mix: 0.5 } }])
    const what = 'plate-reverb lost its preset "Long plate" and "damping" at 0.6'
    const instead = { device: 'plate-reverb', params: { mix: 0.5 } }
    expect(said).toContain(`${lost(what)}${objectOf(instead)}`)
    expect(said).toHaveLength(2)
  })

  it('tells nothing where the name is two letters off, which is no slip and is refused', async () => {
    const { said } = await after(where, [PLATE], [{ device: 'plat-revreb', params: { mix: 0.5 } }])
    expect(said).toEqual([expect.stringMatching(/^wrong: .*plat-revreb.*plate-reverb/)])
  })
})

describe('a list of effects without a knob that is not heard where it stands', () => {
  /** What is said of a list in the place of some effects, where `fields` stand beside them. */
  const saidOf = (
    [field, name]: readonly [field: string, name?: string],
    fields: JsonObject,
    [was, now]: readonly [was: JsonValue[], now: JsonValue[]],
    beside: JsonObject = {},
  ): readonly string[] => {
    const of = (its: JsonObject): JsonObject =>
      name === undefined ? { [field]: its } : { [field]: { [name]: its } }
    const base = changePiece(PIECE, of({ ...fields, effects: was })).document
    return changePiece(base, of({ ...beside, effects: now })).issues.map(issueLine)
  }
  const wet = { device: 'tape-echo', params: { mix: 1, feedback: 0.4 } }
  const bare = { device: 'tape-echo', params: { feedback: 0.4 } }
  const hall = ['spaces', 'hall'] as const

  it('tells nothing of an echo that its space makes wet by itself', () => {
    const filter = { device: 'auto-filter' }
    expect(saidOf(hall, filter, [[wet], [bare]])).toEqual([])
    expect(saidOf(hall, filter, [[wet], [bare, 'chorus']])).toEqual([])
    // Half of what goes in comes through as it was, and then it is another space.
    const half = { ...wet, params: { mix: 0.5, feedback: 0.4 } }
    expect(saidOf(hall, filter, [[half], [bare]])).toEqual([
      expect.stringContaining('tape-echo lost "mix" at 0.5'),
    ])
    // Anywhere else an echo lets through what it is told to.
    expect(saidOf(['parts', 'keys'], {}, [[wet], [bare]])).toEqual([
      expect.stringContaining('tape-echo lost "mix" at 1'),
    ])
  })

  it('tells of it where the room before that echo is not wet without it', async () => {
    // The last room or echo that does not say its own is the one that is made wet: here the hall
    // was, and is that no more.
    const beside = { device: 'hall-reverb' }
    expect(saidOf(hall, beside, [[wet], [bare]])).toEqual([
      expect.stringContaining('tape-echo lost "mix" at 1'),
    ])
    const spaceOf = (effects: JsonValue[]) =>
      changePiece(PIECE, { spaces: { hall: { effects } } }).document
    const mixes = [wet, bare].map(async (echo) => {
      const { piece } = await checkPiece(spaceOf([echo]))
      return piece?.spaces[0].devices.map(({ params }) => params?.mix)
    })
    expect(await Promise.all(mixes)).toEqual([
      [1, 1],
      [undefined, 1],
    ])
  })

  it('tells nothing of a knob that a move over the whole piece sets', () => {
    const chorus = { device: 'chorus', params: { mix: 0.3, depth: 0.9 } }
    const moves = { 'chorus.mix': [0.1, 0.5] }
    for (const place of [['parts', 'keys'], ['groups', 'soft'], hall, ['mix']] as const) {
      const said = (fields: JsonObject, beside?: JsonObject): readonly string[] =>
        saidOf(
          place,
          { ...(place === hall && { device: 'hall-reverb' }), ...fields },
          [[chorus], ['chorus']],
          beside,
        )
      const both = [expect.stringContaining('chorus lost "mix" at 0.3 and "depth" at 0.9.')]
      const one = [expect.stringContaining('chorus lost "depth" at 0.9.')]
      expect(said({}), place.join('.')).toEqual(both)
      expect(said({ moves })).toEqual(one)
      expect(
        said({ moves: { ...moves, 'chorus.depth': { lfo: 'sine', every: 8, from: 0, to: 1 } } }),
      ).toEqual([])
      // What the change says of the move counts: it can bring it, and take it away.
      expect(said({}, { moves })).toEqual(one)
      expect(said({ moves }, { moves: { 'chorus.mix': null } })).toEqual(both)
    }
  })

  it('tells of the one of two that the move is not of', () => {
    const [first, second]: JsonObject[] = [0.3, 0.7].map((mix) => ({
      ...{ device: 'chorus', params: { mix } },
    }))
    const said = (moved: string): readonly string[] =>
      saidOf(['parts', 'keys'], { moves: { [moved]: [0.1, 0.5] } }, [
        [first, second],
        ['chorus', 'chorus'],
      ])
    expect(said('chorus.mix')).toEqual([expect.stringContaining('so chorus 2 lost "mix" at 0.7.')])
    expect(said('chorus 2.mix')).toEqual([expect.stringContaining('so chorus lost "mix" at 0.3.')])
  })
})
