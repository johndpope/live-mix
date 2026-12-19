import { describe, expect, it } from 'vitest'

import { FACTORY_CHAINS } from '../../dsp/factory'
import { deviceNamed, idsOf } from '../devices'
import { type Fields } from '../fields'
import { type Issue, issueLine } from '../issues'
import { STOCK_DEVICES } from '../piece/sounds'
import { KINDS, readRecipe } from '../sound'
import { RENDERED_DEVICES } from '../sound/devices'

/** What is said of `value`, as `place: message`, and what it was read as. */
function said(value: unknown) {
  const { value: recipe, issues } = readRecipe(value)
  const at = (path: string): readonly Issue[] => issues.filter((issue) => issue.path === path)
  return { recipe, issues, at }
}

const layer = (fields: Record<string, unknown>, more: Record<string, unknown> = {}) => ({
  title: 'One layer',
  ...more,
  layers: { one: { kind: 'tone', ...fields } },
})

describe('every mistake at once, and each of them once', () => {
  it('reads the format as it reads any number, and says which one it was given', () => {
    const { recipe, issues } = said({ ...layer({}), format: '1' })
    expect(issues).toEqual([])
    expect(recipe?.format).toBe(1)
    const [other] = said({ ...layer({}), format: 2 }).at('format')
    expect(other.kind).toBe('wrong')
    expect(other.message).toContain('2')
  })

  it('tells what else is wrong with a layer that does not say its kind', () => {
    const { at } = said({
      title: 'No kind',
      seconds: 2,
      layers: { one: { at: 3, level: 'loud', effects: ['tape-ecko'] } },
    })
    for (const place of ['', '.at', '.level', '.effects[0].device']) {
      expect(at(`layers.one${place}`), place).toHaveLength(1)
    }
  })

  it('tells what stands wrong beside a kind with a slip in it, as of the kind it is like', () => {
    const wrongIn = (fields: object) =>
      said({ title: 'A knock', layers: { hit: fields } }).issues.map(({ kind, path }) => [
        kind,
        path,
      ])
    expect(wrongIn({ kind: 'strukk', materail: 'wood', hardness: 'very' })).toEqual([
      ['wrong', 'layers.hit.kind'],
      ['wrong', 'layers.hit.materail'],
      ['wrong', 'layers.hit.hardness'],
    ])
    // What only the kind itself can tell is told as well: which instruments and which notes there are.
    expect(wrongIn({ kind: 'playd', sound: 'no-such-organ', notes: 'C4:1 H4:1' })).toEqual([
      ['wrong', 'layers.hit.kind'],
      ['wrong', 'layers.hit.sound'],
      ['wrong', 'layers.hit.notes'],
    ])
    // Of a word that is like none it is not known what can stand beside it.
    expect(wrongIn({ kind: 'noise', materail: 'wood' })).toEqual([['wrong', 'layers.hit.kind']])
  })

  it.each<[string, unknown]>([
    ['a list for a recipe', Array.from({ length: 100 }, () => 1)],
    ['a key no document may use', JSON.parse('{"title":"x","layers":{"__proto__":{}}}')],
    ['more entries than there can be', Object.fromEntries(Array.from({ length: 300 }, entry))],
    ['a move of more points than there can be', layer({ brightness: Array(65).fill(0.5) })],
    ['what no document can hold', layer({ level: () => 3 })],
  ])('says once that it was given %s', (_what, value) => {
    const { issues } = said(value)
    expect(issues.length).toBeGreaterThan(0)
    const lines = issues.map(({ path, message }) => `${path}: ${message}`)
    expect(lines.filter((line, index) => lines.indexOf(line) !== index)).toEqual([])
  })
})

const entry = (_: unknown, index: number): [string, number] => [`k${index}`, index]

describe('an effect that only a piece can have', () => {
  const toldOf = (effect: unknown, more: Record<string, unknown> = {}) =>
    said(layer({ effects: [effect] }, more)).issues.map(issueLine)

  it('is not said to be none, and is told with what is near to it in a sound effect', () => {
    const place = 'layers.one.effects[0].device'
    expect(toldOf('compressor')).toEqual([
      `${place}: compressor is an effect that a piece can have and a sound effect cannot. Nearest: ambient-comp, fet-limiter.`,
    ])
    expect(toldOf({ device: 'Parametric EQ', params: { lowCut: 80 } })).toEqual([
      `${place}: parametric-eq is an effect that a piece can have and a sound effect cannot. Nearest: ambient-eq, "lowCut" and "highCut" of a layer.`,
    ])
    expect(toldOf('tape-ecko')[0]).toContain('there is no effect "tape-ecko"')
  })

  it('is told so of each there is, and what is near to it can stand there', () => {
    const others = idsOf('effect', STOCK_DEVICES).filter((id) => !deviceNamed(id, RENDERED_DEVICES))
    expect(others).toContain('de-hum')
    for (const id of others) {
      expect(toldOf(id), id).toEqual([expect.stringContaining(`${id} is an effect that a piece`)])
      const { near = [] } = RENDERED_DEVICES.otherEffect?.(id) ?? {}
      const effects = near.filter((name) => !name.startsWith('"'))
      expect(said(layer({ effects })).issues, id).toEqual([])
    }
  })

  it('is no word of what a layer plays, where an instrument belongs', () => {
    const { at } = said(layer({ kind: 'played', sound: 'compressor', notes: 'C4:1' }))
    expect(at('layers.one.sound')[0].message).toContain('there is no instrument "compressor"')
  })

  it('is not said of an instrument', () => {
    expect(toldOf('felt-piano')).toEqual([
      'layers.one.effects[0].device: felt-piano is an instrument and no effect',
    ])
  })
})

describe('a number past the end of its range', () => {
  const repeated = (fields: object) => ({ repeat: { every: 0.5, times: 2, ...fields } })

  it.each<[string, object, number]>([
    ['level', { level: 3 }, 0],
    ['level', { level: -90 }, -60],
    ['vary', { vary: 2 }, 1],
    ['variations', { variations: 0 }, 1],
    ['space.wet', { space: { name: 'hall', wet: 3 } }, 1],
    ['layers.one.level', layer({ level: 30 }), 24],
    ['layers.one.pan', layer({ pan: -2 }), -1],
    ['layers.one.width', layer({ width: 7 }), 1],
    ['layers.one.lowCut', layer({ lowCut: 1 }), 5],
    ['layers.one.highCut', layer({ highCut: 30_000 }), 24_000],
    ['layers.one.brightness', layer({ brightness: -1 }), 0],
    ['layers.one.pitch', layer({ kind: 'humming', pitch: 'C9' }), 4000],
    ['layers.one.repeat.times', layer(repeated({ times: 0 })), 1],
    ['layers.one.repeat.fall', layer(repeated({ fall: 100 })), 60],
    ['layers.one.repeat.climb', layer(repeated({ climb: 30 })), 24],
    ['layers.one.repeat.vary', layer(repeated({ vary: 2 })), 1],
    ['layers.one.repeat.spread', layer(repeated({ spread: 2 })), 1],
  ])(
    'is brought to it, and told, where that is only too much of something: %s',
    (path, change, to) => {
      const { recipe, issues } = said({ ...layer({}), ...change })
      expect(issues.map(({ kind, path: place }) => [kind, place])).toEqual([['mended', path]])
      const kept = path.split('.').reduce<unknown>((from, key) => (from as Fields)[key], recipe)
      expect(kept).toBe(to)
    },
  )
})

describe('how much of a sound is its place', () => {
  const placed = (space: object) => said({ ...layer({}), space })

  it('is a share, and a level in dB, as a room of a bank has it, is read as one', () => {
    for (const [wet, under, share] of [
      [-6, 6, 0.296],
      [-20, 20, 0.063],
      ['-6', 6, 0.296],
    ] as const) {
      const { recipe, issues } = placed({ name: 'hall', wet })
      expect(recipe?.space).toEqual({ name: 'hall', wet: share })
      expect(issues.map(({ kind, path, message }) => `${kind} ${path}: ${message}`)).toEqual([
        `mended space.wet: how much of it is the place goes from 0 to 1: ${wet} was read as the place ${under} dB under the sound itself, which is ${share}`,
      ])
    }
  })

  it('is told where it is nothing, which a bank takes for as much as usual', () => {
    const { recipe, at } = placed({ name: 'cathedral', wet: 0 })
    expect(recipe?.space).toEqual({ name: 'cathedral', wet: 0 })
    expect(at('space.wet').map(({ kind }) => kind)).toEqual(['mended'])
    expect(placed({ name: 'cathedral', wet: 0.01 }).issues).toEqual([])
  })

  it('can be said of a room that has only a length', () => {
    const { recipe, issues } = placed({ decaySec: 0.45, wet: 0.2 })
    expect(recipe?.space).toEqual({ decaySec: 0.45, wet: 0.2 })
    expect(issues).toEqual([])
    expect(placed({ wet: 0.2 }).at('space')[0].message).toBe(
      'names no place, as in {"name": "hall"}',
    )
  })
})

describe('what could be meant in more ways than one', () => {
  it.each<[string, string, object]>([
    ['a seed under nothing', 'seed', { seed: -1 }],
    ['a seed with a fraction', 'seed', { seed: 1.5 }],
    ['a place that is not named', 'space', { space: { wet: 0.3 } }],
    ['a field no place has', 'space.wett', { space: { name: 'hall', wett: 0.3 } }],
    [
      'a field no repeat has',
      'layers.one.repeat.time',
      layer({ repeat: { every: 1, times: 2, time: 3 } }),
    ],
    ['three waits', 'layers.one.repeat.every', layer({ repeat: { every: [1, 2, 3], times: 2 } })],
    [
      'a point that is nothing',
      'layers.one.brightness[1]',
      layer({ brightness: [0.2, null, 0.8] }),
    ],
    [
      'a glide of what is struck',
      'layers.one.pitch',
      layer({ kind: 'struck', pitch: ['A4', 'A5'] }),
    ],
  ])('is refused where it stands: %s', (_what, path, change) => {
    const { recipe, issues } = said({ ...layer({}), ...change })
    expect(recipe).toBeNull()
    expect(issues.map(({ kind, path: place }) => [kind, place])).toEqual([['wrong', path]])
  })

  it('is not two waits, the longer of them first, nor a seed of nothing', () => {
    const { recipe, issues } = said({
      ...layer({ repeat: { every: [0.4, 0.2], times: 3 } }),
      seed: 0,
    })
    expect(issues).toEqual([])
    expect(recipe?.seed).toBe(0)
    expect(recipe?.layers.one.repeat?.every).toEqual([0.2, 0.4])
  })
})

describe('a recipe that is to start from another', () => {
  it('starts from none where that is null, and has to be whole by itself', () => {
    expect(said({ ...layer({}), from: null }).issues).toEqual([])
    expect(said({ ...layer({}), from: null, title: undefined }).at('title')).toHaveLength(1)
  })

  it('is told what else is wrong with it where there is none of that name', () => {
    const { at } = said({
      from: 'dor-close',
      layers: { bell: { kind: 'struck', hardnes: 1 }, latch: { level: -3 } },
    })
    expect(at('from')).toHaveLength(1)
    expect(at('layers.bell.hardnes')).toHaveLength(1)
    expect(at('layers.latch')).toEqual([])
  })

  it('takes away with null what it is not to have, whether that recipe was found or not', () => {
    const change = { space: null, level: null, layers: { bell: { kind: 'struck', ring: null } } }
    const { issues } = said({ from: 'dor-close', ...change })
    expect(issues.map(({ path }) => path)).toEqual(['from'])
    expect(said({ from: 'door-close', ...change }).issues).toEqual([])
  })
})

describe('a chain of the bank', () => {
  const read = (effects: unknown) => said(layer({}, { effects }))

  it('stands for the effects in it, on a layer as on the whole', () => {
    const chain = FACTORY_CHAINS.find(({ id }) => id === 'empty-stairwell')
    const its = chain?.effects.map(({ deviceId: device, ...more }) => ({ device, ...more })) ?? []
    expect(its.length).toBeGreaterThan(1)
    for (const one of ['empty-stairwell', { device: 'empty-stairwell' }, 'Empty stairwell']) {
      const { recipe, issues } = read(['tape', one])
      expect(issues).toEqual([])
      expect(recipe?.effects).toEqual(['tape', ...its])
      expect(said(layer({ effects: [one] })).recipe?.layers.one.effects).toEqual(its)
    }
  })

  it('is one of any there are, by its id or its name', () => {
    for (const { id, name, effects } of FACTORY_CHAINS) {
      for (const one of [id, name]) {
        const { recipe, issues } = read([one])
        expect(issues, one).toEqual([])
        expect(recipe?.effects, one).toHaveLength(effects.length)
      }
    }
  })

  it('takes no settings, and counts as the effects in it', () => {
    const [set] = read([{ device: 'empty-stairwell', params: { mix: 0.5 } }]).at(
      'effects[0].device',
    )
    expect(set.message).toMatch(/^"empty-stairwell" is a chain of effects \(.+\), and takes no /)
    const most = FACTORY_CHAINS.find(({ effects }) => effects.length === 5)
    const { at } = read([most?.id, 'tape', 'vinyl'])
    expect(at('effects')).toEqual([
      expect.objectContaining({
        message: 'comes to 7 effects with those that a chain stands for, and 6 are the most',
      }),
    ])
    expect(read([most?.id, 'tape']).issues).toEqual([])
  })

  it('is named where a name is nearly one, and is none for the mix of a piece', () => {
    expect(read(['empty-stairwel']).at('effects[0].device')[0].near).toContain('Empty stairwell')
    const [mix] = read(['Slow and wide']).at('effects[0].device')
    expect(mix.message).toContain('is a chain for the whole mix of a piece')
  })
})

describe('a fade of the whole sound', () => {
  it('is two numbers, as that of a layer is', () => {
    expect(said(layer({}, { fade: [0, 0.5] })).recipe?.fade).toEqual([0, 0.5])
    const [one] = said(layer({}, { fade: 0.5 })).at('fade')
    expect(one.message).toBe(
      'is 0.5, where two numbers are meant: the seconds to come in and to go out',
    )
    expect(said(layer({}, { fade: [-1, 2] })).recipe?.fade).toEqual([0, 2])
  })

  it('is left out of a loop, and that is told', () => {
    const { recipe, at } = said(layer({}, { seconds: 2, loop: true, fade: [0, 1] }))
    expect(recipe).not.toHaveProperty('fade')
    expect(at('fade')).toEqual([
      expect.objectContaining({
        kind: 'mended',
        message: 'was left out: a sound that goes round has no start and no end',
      }),
    ])
  })
})

describe('how much a recipe can hold', () => {
  /** Every handle of a kind that moves, and every field of a layer that does, over as many points as there can be. */
  const fullest = (name: keyof typeof KINDS) => {
    const moves: Record<string, unknown> = { level: 0, pan: 0, lowCut: 30, highCut: 12_000 }
    for (const [handle, what] of Object.entries(KINDS[name].handles)) {
      if ('moves' in what && what.moves) moves[handle] = what.usual
    }
    const points = (value: unknown): unknown[] =>
      Array<unknown>(64).fill(Array.isArray(value) ? value[0] : value)
    return {
      kind: name,
      ...Object.fromEntries(Object.entries(moves).map(([key, value]) => [key, points(value)])),
    }
  }
  const sixteen = (one: unknown) =>
    Object.fromEntries(Array.from({ length: 16 }, (_, index) => [`layer ${index}`, one]))

  it('is as much as sixteen layers in which all that can move does', () => {
    const { recipe, issues } = said({ title: 'All of it', layers: sixteen(fullest('tone')) })
    expect(issues).toEqual([])
    expect(Object.keys(recipe?.layers ?? {})).toHaveLength(16)
  })

  it('is told by itself when a document holds more', () => {
    const points = Array(64).fill(0.5)
    const wide = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`k${i}`, points]))
    const { issues } = said({ title: 'Too much of it', layers: sixteen(wide) })
    expect(issues.map(({ kind }) => kind)).toEqual(['wrong'])
  })

  const word = 'x'.repeat(1_000_000)
  const keys = Object.fromEntries(
    Array.from({ length: 190 }, (_, index) => [`${index}`.padEnd(100, 'x'), 1]),
  )
  const effects = Array(6).fill({ device: 'lattice', params: keys })
  it.each<[string, unknown, RegExp]>([
    ['words', { title: 'x', space: word, layers: sixteen({ kind: word }) }, /^space$/],
    ['keys', { title: 'x', layers: sixteen({ kind: 'tone', effects }) }, /^layers\..*params/],
  ])(
    'is refused quickly, and once, when its %s are longer than any',
    (_what, value, place) => {
      const before = performance.now()
      const { recipe, issues } = said(value)
      expect(performance.now() - before).toBeLessThan(1000)
      expect(recipe).toBeNull()
      expect(issues).toHaveLength(1)
      expect(issues[0].path).toMatch(place)
    },
    60_000,
  )
})

describe('what would not be heard', () => {
  it('is a layer that begins where the longest sound there is ends', () => {
    expect(said(layer({ at: 59.9 })).issues).toEqual([])
    expect(said(layer({ at: 60 })).at('layers.one.at')[0]?.kind).toBe('wrong')
    const loop = { loop: true, seconds: 120 }
    expect(said(layer({ at: 119.9 }, loop)).issues).toEqual([])
    expect(said(layer({ at: 120 }, loop)).at('layers.one.at')[0]?.kind).toBe('wrong')
  })

  it.each([
    // 200 waits of a tenth of a second are 20 seconds.
    { repeat: { every: 0.1 }, seconds: 30, ends: 20 },
    { repeat: { every: [0.05, 0.15] }, seconds: 30, ends: 20 },
    { repeat: { every: 0.1 }, seconds: 30, at: 5, ends: 25 },
    { repeat: { every: 0.1 }, seconds: 30, loop: true, ends: 20 },
    // Waits that halve come to 2 seconds, and the other 192 are as short as there can be, 5 ms.
    { repeat: { every: 1, quicken: 0.5 }, seconds: 30, ends: 3 },
  ])('is the end of a sound that $repeat does not reach', ({ repeat, ends, at, ...more }) => {
    const { recipe, at: told, issues } = said(layer({ repeat, ...(at && { at }) }, more))
    expect(recipe).not.toBeNull()
    expect(issues).toHaveLength(1)
    const [issue] = told('layers.one.repeat')
    expect(issue.kind).toBe('mended')
    expect(issue.message).toContain('200')
    expect(issue.message).toContain(`about ${ends} s`)
  })

  it.each([
    { repeat: { every: 0.1 }, seconds: 19.9 },
    { repeat: { every: 0.1 }, seconds: 30, at: 15 },
    { repeat: { every: 0.1, times: 200 }, seconds: 30 },
  ])(
    'is said of no repeat that reaches it, or was told how often: %o',
    ({ at, repeat, seconds }) => {
      expect(said(layer({ repeat, ...(at && { at }) }, { seconds })).issues).toEqual([])
    },
  )

  it.each([
    // They begin after 0, 1 and 2 seconds, and the fourth would after 3.
    { repeat: { every: 1, times: 5 }, seconds: 3, come: 3 },
    { repeat: { every: 1, times: 5 }, seconds: 3, loop: true, come: 3 },
    { repeat: { every: 1, times: 5 }, seconds: 3, at: 1.5, come: 2 },
    { repeat: { every: [0.5, 1.5], times: 5 }, seconds: 3, come: 3 },
    // Ten waits of a tenth come to a hair less than one, as a computer adds them up.
    { repeat: { every: 0.1, times: 11 }, seconds: 1, come: 10 },
    // One that says no length is over after a minute.
    { repeat: { every: 20, times: 5 }, come: 3, over: 60 },
  ])(
    'is what $repeat would come after the sound is over',
    ({ repeat, come, at, over, ...more }) => {
      const { recipe, at: told, issues } = said(layer({ repeat, ...(at && { at }) }, more))
      expect(recipe?.layers.one.repeat).toEqual(repeat)
      expect(issues).toHaveLength(1)
      const [issue] = told('layers.one.repeat')
      expect(issue.kind).toBe('mended')
      expect(issue.message).toContain(`${come} times and not ${repeat.times},`)
      expect(issue.message).toContain(`over after ${over ?? more.seconds} s`)
    },
  )

  const line = { kind: 'played', sound: 'mallets', notes: 'C4:1 E4:1 G4:1' }
  it.each([
    { its: {}, whole: { seconds: 1 }, heard: 1, after: 1 },
    { its: { at: 0.5 }, whole: { seconds: 2 }, heard: 2, after: 1.5 },
    { its: { seconds: 0.5 }, whole: {}, heard: 1, after: 0.5 },
    { its: { seconds: 2 }, whole: { seconds: 10, loop: true }, heard: 2, after: 2 },
    { its: { notes: 'C4:40 E4:30 G4:1' }, whole: {}, heard: 2, after: 60 },
  ])('is a note that begins after its layer is over: $its in $whole', (one) => {
    const { its, whole, heard, after } = one
    const {
      recipe,
      at: told,
      issues,
    } = said({ ...whole, title: 'x', layers: { one: { ...line, ...its } } })
    expect(recipe).not.toBeNull()
    expect(issues).toHaveLength(1)
    const [issue] = told('layers.one.notes')
    expect(issue.kind).toBe('mended')
    expect(issue.message).toContain(`${3 - heard} of its 3 notes`)
    expect(issue.message).toContain(`over after ${after} s`)
  })

  it('is all of a line that rests for longer than its layer lasts', () => {
    const one = { ...line, notes: 'r:2 C4:1' }
    const { recipe, issues } = said({ title: 'x', seconds: 1, layers: { one } })
    expect(recipe).not.toBeNull()
    expect(issues.map(({ kind, message }) => `${kind}: ${message}`)).toEqual([
      'mended: none of its notes is heard, as the layer is over after 1 s',
    ])
  })

  it.each([
    { its: {}, whole: { seconds: 2.5 } },
    { its: { seconds: 2.5 }, whole: {} },
    // What is played past the end of a loop comes round with it.
    { its: {}, whole: { seconds: 1, loop: true } },
  ])('is no note that begins before that: $its in $whole', ({ its, whole }) => {
    expect(said({ ...whole, title: 'x', layers: { one: { ...line, ...its } } }).issues).toEqual([])
  })
})

describe('the notes of a layer', () => {
  const notes = (line: string) =>
    said({ title: 'x', layers: { one: { kind: 'played', sound: 'mallets', notes: line } } })

  it('can be as long or as short as they like, since a line has no bars', () => {
    for (const line of ['C4:1000000000', 'C4:0.000000001', 'C4:1 | D4:2 E4:0.25']) {
      expect(notes(line).issues, line).toEqual([])
    }
  })

  it('are told without a word of bars, which a sound has none of', () => {
    for (const line of ['C4:0', 'X7:1', '(C4:1 D4:20', 'r:2', 'C4:1 )*3', 'C4:1 D4:80)']) {
      const { recipe, at } = notes(line)
      expect(recipe, line).toBeNull()
      const told = at('layers.one.notes')
      expect(told.length, line).toBeGreaterThan(0)
      for (const issue of told) {
        expect(issue.message, line).not.toMatch(/\bbars?\b|section/)
        expect(issue).not.toHaveProperty('bar')
      }
    }
  })
})

describe('a sound of the bank in a layer of notes', () => {
  const playing = (sound: string, more: object = {}) =>
    said({ title: 'x', layers: { one: { kind: 'played', sound, notes: 'C4:1', ...more } } })
  const place = 'layers.one'

  it('is its instrument as that is set, and what it goes through', () => {
    // By its id or by its name.
    for (const sound of ['short-wood-marimba', 'Short wood marimba']) {
      const { recipe, issues } = playing(sound)
      expect(issues.map(({ kind, path }) => `${kind} ${path}`)).toEqual([`mended ${place}.sound`])
      expect(recipe?.layers.one).toMatchObject({
        ...{ sound: 'modal-bells', preset: 'Vibraphone', params: { decay: 1.4, volume: -8 } },
        effects: [{ device: 'plate-reverb', preset: 'Tight room' }, { device: 'ambient-limiter' }],
      })
    }
  })

  it('has what the layer sets over its settings, and the effects of that after its own', () => {
    const { recipe, issues } = playing('short-wood-marimba', {
      ...{ params: { decay: 0.5 }, effects: ['tape'] },
    })
    expect(issues).toHaveLength(1)
    const one = recipe?.layers.one
    expect(one?.params).toMatchObject({ decay: 0.5, volume: -8 })
    expect(one?.effects).toHaveLength(3)
    expect(one?.effects?.at(-1)).toBe('tape')
  })

  it('is refused with a preset beside it, or with more effects than there can be', () => {
    const preset = playing('short-wood-marimba', { preset: 'Gong' })
    expect(preset.recipe).toBeNull()
    expect(preset.at(`${place}.preset`)[0].message).toBe(
      '"Short wood marimba" is a preset itself, and has no presets',
    )
    const many = playing('short-wood-marimba', { effects: Array<string>(5).fill('tape') })
    expect(many.recipe).toBeNull()
    expect(many.at(`${place}.effects`)[0].message).toBe(
      'come after the 2 effects of "Short wood marimba", and there are 6 at most in one place',
    )
  })

  it('is told what it leaves out, and what it cannot play', () => {
    const [bells] = playing('mirror-on-d-bells-answer').at(`${place}.sound`)
    expect(bells.kind).toBe('mended')
    expect(bells.message).toContain(
      'What its mirror-on-d makes of the notes is left out, so they are played as they are written',
    )
    const sampled = playing('low-tape-pad')
    expect(sampled.recipe).toBeNull()
    expect(sampled.at(`${place}.sound`)[0].message).toMatch(
      /^"low-tape-pad" is played by sampler, which plays a sound it is given/,
    )
  })
})
