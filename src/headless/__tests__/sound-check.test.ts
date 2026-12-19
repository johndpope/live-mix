import { describe, expect, it } from 'vitest'

import { type Issue } from '../issues'
import { readRecipe, recipeNamed, RECIPES, type SoundRecipe } from '../sound'

/** Reads, and gives the issues by their place with nothing lost where two stand at one. */
function said(value: unknown) {
  const { value: recipe, issues } = readRecipe(value)
  const at = (path: string): readonly Issue[] => issues.filter((issue) => issue.path === path)
  return { recipe, issues, at, wrong: issues.filter(({ kind }) => kind === 'wrong') }
}

const KNOCK = {
  title: 'Knock',
  layers: { knock: { kind: 'struck', material: 'wood', size: 0.5 } },
}

describe('a recipe that is in order', () => {
  it('comes back as it was written, with its format', () => {
    const { recipe, issues } = said(KNOCK)
    expect(issues).toEqual([])
    expect(recipe).toEqual({ format: 1, ...KNOCK })
  })

  it('keeps every field there is, in the form it was written in', () => {
    const whole = {
      format: 1,
      title: 'Everything',
      about: 'One of each field.',
      tags: ['all', 'of', 'them', 'here'],
      seconds: 4,
      loop: true,
      layers: {
        one: {
          kind: 'tone',
          at: 0.5,
          seconds: 2,
          level: [-20, 0],
          pan: [-1, 1],
          width: 0.4,
          fade: [0.1, 0.2],
          lowCut: 200,
          highCut: [400, 8000],
          reverse: true,
          repeat: {
            times: 4,
            every: [0.2, 0.4],
            quicken: 0.9,
            fall: 2,
            climb: 1,
            vary: 0.1,
            spread: 0.5,
          },
          effects: ['tape-echo', { device: 'tape-echo', params: {} }],
          wave: 'saw',
          pitch: ['A3', 440, 'C#5'],
          steps: true,
          brightness: [0.2, 0.8],
          wobbleRate: 3,
        },
      },
      effects: ['tape-echo'],
      space: { name: 'small room', wet: 0.3 },
      level: -3,
      variations: 4,
      vary: 0.5,
      seed: 12,
    }
    const { recipe, issues } = said(whole)
    expect(issues).toEqual([])
    // An effect with no controls set is the effect by its name.
    const one = { ...whole.layers.one, effects: ['tape-echo', 'tape-echo'] }
    expect(recipe).toEqual({ ...whole, layers: { one } })
  })

  it('is read where hertz stand in quotes or with their unit', () => {
    const { recipe, issues } = said({
      title: 'Beep',
      layers: { beep: { kind: 'tone', pitch: ['440', '880 Hz'] } },
    })
    expect(issues).toEqual([])
    expect(recipe?.layers.beep.pitch).toEqual([440, 880])
  })
})

describe('a recipe made from another', () => {
  const door = RECIPES.find(({ id }) => id === 'door-close')?.recipe
  const base = door as SoundRecipe
  const first = Object.keys(base.layers)[0]

  it('keeps what the change does not name, and is whole', () => {
    const { recipe, issues } = said({
      title: 'Another door',
      from: 'door-close',
      layers: { [first]: { level: -9 } },
    })
    expect(issues).toEqual([])
    expect(recipe).not.toHaveProperty('from')
    expect(recipe?.title).toBe('Another door')
    expect(Object.keys(recipe?.layers ?? {})).toEqual(Object.keys(base.layers))
    expect(recipe?.layers[first]).toEqual({ ...base.layers[first], level: -9 })
    for (const name of Object.keys(base.layers).slice(1)) {
      expect(recipe?.layers[name]).toEqual(base.layers[name])
    }
  })

  it('loses a layer that is off, and takes one more', () => {
    const { recipe, issues } = said({
      from: 'door-close',
      layers: { [first]: 'off', bell: { kind: 'struck', material: 'metal' } },
    })
    expect(issues).toEqual([])
    expect(recipe?.title).toBe(base.title)
    expect(Object.keys(recipe?.layers ?? {})).toEqual([
      ...Object.keys(base.layers).slice(1),
      'bell',
    ])
  })

  it('takes a key away with null', () => {
    const { recipe } = said({ from: 'door-close', tags: null })
    expect(recipe).not.toHaveProperty('tags')
  })

  it('can make a layer of another kind, which keeps where and when and loses the old handles', () => {
    const written = { kind: 'tone', at: 0.2, level: -6, wave: 'saw', pitch: 'A3' }
    const own = { title: 'Own', layers: { one: written } }
    const { value, issues } = readRecipe(
      { from: 'mine', layers: { one: { kind: 'struck', size: 0.2 } } },
      { from: (name) => (name === 'mine' ? ({ format: 1, ...own } as SoundRecipe) : undefined) },
    )
    expect(value?.layers.one).toEqual({ kind: 'struck', at: 0.2, level: -6, size: 0.2 })
    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({ kind: 'mended', path: 'layers.one' })
    expect(issues[0].message).toContain('wave')
    expect(issues[0].message).toContain('pitch')
  })

  it('keeps the handles of a layer whose kind is only written in another way, or was none', () => {
    const one = { kind: 'struck', size: 0.2, material: 'wood' }
    const changed = (was: string, kind: string) =>
      readRecipe(
        { from: 'mine', layers: { one: { kind } } },
        { from: () => ({ title: 'Own', layers: { one: { ...one, kind: was } } }) as never },
      )
    for (const [was, kind] of [
      ['struck', 'Struck'],
      ['stuck', 'struck'],
    ]) {
      const { value, issues } = changed(was, kind)
      expect(issues).toEqual([])
      expect(value?.layers.one).toEqual(one)
    }
    // A kind that is none is a slip, and takes nothing away before it is put right.
    const { value, document } = changed('struck', 'stuck')
    expect(value).toBeNull()
    expect(document?.layers).toEqual({ one: { ...one, kind: 'stuck' } })
  })

  it('loses no layer to something else in the place of one, or of them all', () => {
    const wrong = [
      [[{ level: -9 }], 'layers'],
      ['quieter', 'layers'],
      [{ [first]: 'quieter' }, `layers.${first}`],
      [{ [first]: [] }, `layers.${first}`],
    ] as const
    for (const [layers, path] of wrong) {
      const { value, document, issues } = readRecipe({ from: 'door-close', layers })
      expect(value).toBeNull()
      expect(issues.map((issue) => [issue.kind, issue.path])).toEqual([['wrong', path]])
      expect(document).toEqual(base)
    }
  })

  it('is told once of something else in the place of layers where it has none of its own', () => {
    for (const [layers, path] of [
      [[{ kind: 'struck' }], 'layers'],
      [{ bell: 'struck' }, 'layers.bell'],
    ] as const) {
      const written = { title: 'Bell', layers }
      const { document, issues } = readRecipe(written)
      expect(issues.map((issue) => [issue.kind, issue.path])).toEqual([['wrong', path]])
      expect(document).toEqual(written)
    }
  })

  it('loses all its layers to null', () => {
    const { document, issues } = readRecipe({ from: 'door-close', layers: null })
    expect(issues).toHaveLength(1)
    expect(issues[0].message).toMatch(/^is missing: /)
    expect(document).not.toHaveProperty('layers')
  })

  it('is told of the handles that a layer lost, and of none where it lost none', () => {
    const turned = (was: object) =>
      readRecipe(
        { from: 'mine', layers: { one: { kind: 'humming', pitch: 100 } } },
        { from: () => ({ title: 'Own', layers: { one: { kind: 'tone', ...was } } }) as never },
      )
    const lost = turned({ pitch: 'A3', wave: 'saw' })
    expect(lost.value?.layers.one).toEqual({ kind: 'humming', pitch: 100 })
    expect(lost.issues.map(({ message }) => message)).toEqual([
      'was "tone" and is "humming" now, so it lost its wave',
    ])
    expect(turned({ level: -3, pitch: 'A3' }).issues).toEqual([])
  })

  it('says so where null takes out a layer that is not there', () => {
    const { recipe, issues } = said({ from: 'door-close', layers: { bell: null, [first]: null } })
    expect(issues).toEqual([
      {
        ...{ kind: 'mended', path: 'layers.bell' },
        message: 'is null, and there is no such layer to take out',
      },
    ])
    expect(Object.keys(recipe?.layers ?? {})).toEqual(Object.keys(base.layers).slice(1))
  })

  it('begins from the one recipe that has the id', () => {
    const ids = RECIPES.map(({ id }) => id)
    expect(ids.filter((id, n) => ids.indexOf(id) !== n)).toEqual([])
  })

  it('says the nearest three where there is none of that name', () => {
    const { recipe, at } = said({ from: 'dor-close', layers: { latch: { level: -3 } } })
    expect(recipe).toBeNull()
    expect(at('from')[0].near?.[0]).toBe('door-close')
    expect(at('from')[0].near?.length).toBeLessThanOrEqual(3)
    // A layer with no kind is no second mistake: its kind is in the recipe that was not found.
    expect(at('layers.latch')).toEqual([])
    expect(at('layers.latch.kind')).toEqual([])
  })

  it('changes nothing of the one it was made from', () => {
    const before = JSON.stringify(RECIPES)
    const { recipe } = said({ from: 'door-close', layers: { [first]: { level: -9 } } })
    ;(recipe?.layers[first] as Record<string, unknown>).level = 3
    expect(JSON.stringify(RECIPES)).toBe(before)
  })
})

describe('what is kept of a recipe', () => {
  const kept = (value: unknown) => readRecipe(value).document

  it('is the recipe itself where nothing is wrong with it', () => {
    const { value, document } = readRecipe({ from: 'door-close', title: 'Door', level: 3 })
    expect(value).toMatchObject({ format: 1, title: 'Door', level: 0 })
    expect(document).toBe(value)
  })

  it('is all that was written where something is, with what it is made from under it', () => {
    const [first] = Object.keys(recipeNamed('door-close')?.recipe.layers ?? {})
    const layers = { [first]: { level: 'loud' }, bell: { kind: 'struck', ring: null } }
    const base = recipeNamed('door-close')?.recipe
    expect(kept({ from: 'door-close', tags: null, layers })).toEqual({
      ...{ ...base, tags: undefined },
      layers: {
        ...base?.layers,
        [first]: { ...base?.layers[first], level: 'loud' },
        bell: { kind: 'struck' },
      },
    })
    const gone = { ...KNOCK.layers, hush: 'off', rest: null }
    expect(kept({ ...KNOCK, colour: 'blue', layers: gone })).toEqual({ ...KNOCK, colour: 'blue' })
  })

  it('is what was written as it is where nobody knows what it is made from', () => {
    const written = { from: 'dor-close', tags: null, layers: { latch: 'off', slab: { size: 0.9 } } }
    expect(kept(written)).toEqual(written)
  })

  it('is what was written where a list in it is too long, so that one can be put right', () => {
    const points = Array.from({ length: 70 }, (_, n) => n / 70)
    const layers = { a: { kind: 'tone', brightness: points } }
    const read = readRecipe({ title: 'x', layers })
    expect(read.issues).toEqual([
      {
        ...{ kind: 'wrong', path: 'layers.a.brightness' },
        message: 'holds 70 points, and 64 is the most there can be',
      },
    ])
    expect(read.value).toBeNull()
    expect(read.document).toEqual({ title: 'x', layers })
  })

  it('is nothing where it is no recipe, or holds what no document can', () => {
    const never = JSON.parse(
      '{"title":"x","layers":{"a":{"kind":"tone","__proto__":1}}}',
    ) as unknown
    for (const value of [undefined, null, 'a door', [KNOCK], never, { ...KNOCK, level: () => 3 }]) {
      expect(kept(value)).toBeNull()
    }
  })
})

describe('a recipe with mistakes', () => {
  it('is told all of them at once, each with its place', () => {
    const { recipe, issues, at } = said({
      title: 'Mistakes',
      seconds: 2,
      loop: 'perhaps',
      layers: {
        one: { kind: 'struk', size: 0.4 },
        two: { kind: 'struck', hardnes: 0.4 },
        three: { kind: 'struck', material: 'woood' },
        four: { kind: 'struck', size: 4 },
        five: { kind: 'struck', at: 3 },
        six: { kind: 'struck', size: [0.1, 0.2] },
        seven: { kind: 'tone', pitch: 'H9' },
        eight: { kind: 'tone', effects: ['tape-ecko'] },
        nine: { kind: 'tone', effects: [{ device: 'tape-echo', preset: 'no such one' }] },
        ten: { kind: 'tone', effects: [{ device: 'tape-echo', params: { tiem: 1 } }] },
        eleven: { kind: 'played', sound: 'no-such-thing', notes: 'C4:1' },
        twelve: { kind: 'played', sound: 'mallets', notes: 'C4:1 X7:1' },
        thirteen: { kind: 'recorded' },
        fourteen: { kind: 'tone', repeat: { every: 0, times: 3 } },
      },
      space: 'smal room',
      colour: 'blue',
    })
    expect(recipe).toBeNull()
    const wrong = (path: string): Issue => {
      const [issue] = at(path)
      expect(issue, `${path} among ${issues.map((one) => one.path).join(', ')}`).toBeDefined()
      expect(issue.kind).toBe('wrong')
      return issue
    }
    wrong('loop')
    expect(wrong('colour').message).toContain('colour')
    expect(wrong('space').near).toContain('small room')
    expect(wrong('layers.one.kind').near).toContain('struck')
    expect(wrong('layers.two.hardnes').near?.[0]).toBe('hardness')
    expect(wrong('layers.three.material').near).toContain('wood')
    expect(at('layers.four.size')[0]).toMatchObject({ kind: 'mended' })
    expect(at('layers.four.size')[0].message).toContain('4 was brought to 1')
    expect(wrong('layers.five.at').message).toContain('3')
    wrong('layers.six.size')
    expect(wrong('layers.seven.pitch').message).toContain('H9')
    expect(wrong('layers.eight.effects[0].device').near).toContain('tape-echo')
    wrong('layers.nine.effects[0].preset')
    wrong('layers.ten.effects[0].params.tiem')
    wrong('layers.eleven.sound')
    expect(wrong('layers.twelve.notes').message).toContain('X7')
    wrong('layers.thirteen.sound')
    wrong('layers.fourteen.repeat.every')
  })

  it('says what is missing', () => {
    const { at } = said({ loop: true, layers: {} })
    expect(at('title')[0].kind).toBe('wrong')
    expect(at('seconds')[0].message).toContain('loop')
    expect(at('layers')[0].kind).toBe('wrong')
    expect(said({ title: 'No layers' }).at('layers')[0].kind).toBe('wrong')
    expect(said({ title: 'No kind', layers: { a: { size: 1 } } }).at('layers.a')[0].kind).toBe(
      'wrong',
    )
    expect(said('a door').issues[0]).toMatchObject({ kind: 'wrong', path: '' })
    expect(said(null).recipe).toBeNull()
  })

  it('says what is missing of a title that has nothing in it', () => {
    for (const title of ['', '  ']) {
      const { recipe, issues } = said({ ...KNOCK, title })
      expect(recipe).toBeNull()
      expect(issues.map(({ path, message }) => `${path} ${message}`)).toEqual([
        'title is missing: one line that names the sound',
      ])
    }
  })

  it.each([
    [
      'is said of a layer, with one that is there',
      { ...KNOCK, hardness: 0.8 },
      'is said of a layer, as in {"layers": {"knock": {"hardness": …}}}',
    ],
    [
      'is said of every kind of layer',
      { ...KNOCK, pan: -1 },
      'is said of a layer, as in {"layers": {"knock": {"pan": …}}}',
    ],
    [
      'is one of the layers',
      { ...KNOCK, knock: { size: 0.5 } },
      'is a layer, and layers stand in "layers", as in {"layers": {"knock": {…}}}',
    ],
    [
      'has a kind, as a layer has',
      { ...KNOCK, rattle: { kind: 'scattered' } },
      'is a layer, and layers stand in "layers", as in {"layers": {"rattle": {…}}}',
    ],
    ['is nothing that there is', { ...KNOCK, levle: -3 }, 'there is no "levle" here'],
    ['has no kind', { ...KNOCK, reverb: { wet: 0.3 } }, 'there is no "reverb" here'],
  ])('says where that belongs which stands beside the layers and %s', (_, written, told) => {
    const { issues, recipe } = said(written)
    expect(recipe).toBeNull()
    expect(issues).toHaveLength(1)
    expect(issues[0].message.slice(0, told.length)).toBe(told)
  })

  it('shows a layer of its own where what belongs in one has none', () => {
    const { at } = said({ title: 'Knock', kind: 'struck', layers: [{ kind: 'struck' }] })
    expect(at('kind')[0].message).toBe(
      'is said of a layer, as in {"layers": {"body": {"kind": …}}}',
    )
  })

  it('says when a repeat has no end', () => {
    const endless = { title: 'Tick', layers: { tick: { kind: 'struck', repeat: { every: 1 } } } }
    expect(said(endless).at('layers.tick.repeat')[0].kind).toBe('wrong')
    expect(said({ ...endless, seconds: 5 }).issues).toEqual([])
  })

  it('leaves out a fade at ends that are not there', () => {
    const { recipe, at } = said({
      title: 'Bed',
      seconds: 4,
      loop: true,
      layers: {
        round: { kind: 'tone', fade: [1, 1] },
        once: { kind: 'tone', seconds: 1, fade: [0.1, 0.1] },
      },
    })
    expect(at('layers.round.fade')[0].kind).toBe('mended')
    expect(recipe?.layers.round).toEqual({ kind: 'tone' })
    expect(recipe?.layers.once.fade).toEqual([0.1, 0.1])
  })

  it('refuses a layer that is off where there is nothing to leave out', () => {
    const { at } = said({ ...KNOCK, layers: { ...KNOCK.layers, knok: 'off' } })
    expect(at('layers.knok')[0].near).toEqual(['knock'])
  })

  it('names no layer that is not there either for one that is off and not there', () => {
    const { at } = said({
      ...KNOCK,
      layers: { ...KNOCK.layers, knok: 'off', knokk: null, nock: 'off' },
    })
    expect(at('layers.knok')[0].near).toEqual(['knock'])
    expect(at('layers.nock')[0].near).toEqual(['knock'])
  })

  it('holds a recipe to what there can be', () => {
    const many = (count: number) =>
      Object.fromEntries(Array.from({ length: count }, (_, i) => [`l${i}`, { kind: 'tone' }]))
    expect(said({ title: 'x', layers: many(16) }).issues).toEqual([])
    expect(said({ title: 'x', layers: many(17) }).at('layers')[0].message).toContain('16')
    const six = Array.from({ length: 6 }, () => 'tape-echo')
    expect(said({ ...KNOCK, effects: six }).issues).toEqual([])
    expect(said({ ...KNOCK, effects: [...six, 'tape-echo'] }).at('effects')[0].message).toContain(
      '6',
    )
    expect(said({ ...KNOCK, seconds: 60 }).issues).toEqual([])
    expect(said({ ...KNOCK, seconds: 61 }).at('seconds')[0].kind).toBe('wrong')
    expect(said({ ...KNOCK, seconds: 120, loop: true }).issues).toEqual([])
    expect(said({ ...KNOCK, seconds: 121, loop: true }).at('seconds')[0].kind).toBe('wrong')
    expect(said({ ...KNOCK, variations: 33 }).at('variations')[0].message).toContain('32')
    const times = { knock: { kind: 'struck', repeat: { every: 0.1, times: 201 } } }
    expect(
      said({ title: 'x', layers: times }).at('layers.knock.repeat.times')[0].message,
    ).toContain('200')
  })
})

describe('a recipe that means harm', () => {
  const quickly = (value: unknown) => {
    const before = performance.now()
    const read = said(value)
    expect(performance.now() - before).toBeLessThan(400)
    return read
  }

  it('is refused for a key that reaches into every object, at any depth', () => {
    for (const text of [
      '{"title":"x","__proto__":{"polluted":1},"layers":{"a":{"kind":"tone"}}}',
      '{"title":"x","layers":{"a":{"kind":"tone","__proto__":{"polluted":1}}}}',
      '{"title":"x","layers":{"__proto__":{"kind":"tone","polluted":1}}}',
      '{"from":"door-close","layers":{"slab":{"repeat":{"constructor":{"prototype":{"polluted":1}}}}}}',
    ]) {
      const { recipe, wrong } = quickly(JSON.parse(text))
      expect(recipe).toBeNull()
      expect(wrong.some(({ message }) => /__proto__|constructor/.test(message))).toBe(true)
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })

  it('is refused quickly, however much there is of it', () => {
    const layers = Object.fromEntries(
      Array.from({ length: 10_000 }, (_, i) => [`l${i}`, { kind: 'struck', size: i }]),
    )
    expect(quickly({ title: 'x', layers }).at('layers')[0].message).toContain('10000')
    const size = Array.from({ length: 1_000_000 }, () => 0.5)
    const move = quickly({ title: 'x', layers: { a: { kind: 'tone', brightness: size } } })
    expect(move.at('layers.a.brightness')[0].message).toContain('1000000')
    expect(quickly({ ...KNOCK, seconds: 1e9 }).at('seconds')[0].kind).toBe('wrong')
    let deep: unknown = 1
    for (let i = 0; i < 5000; i += 1) deep = { a: deep }
    expect(quickly({ ...KNOCK, space: deep }).recipe).toBeNull()
    const round: Record<string, unknown> = { ...KNOCK }
    round.space = round
    expect(quickly(round).recipe).toBeNull()
    expect(quickly({ ...KNOCK, title: 'x'.repeat(1_000_000) }).at('title')[0].kind).toBe('wrong')
    const keys = Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [`k${i}`, i]))
    expect(quickly({ ...KNOCK, ...keys }).recipe).toBeNull()
  })

  it('never throws, whatever it is given', () => {
    const odd = [
      undefined,
      null,
      0,
      NaN,
      '',
      [],
      [1],
      {},
      true,
      { layers: null },
      { layers: [] },
      { layers: { a: null } },
      { layers: { a: 3 } },
      { title: 'x', layers: { a: { kind: 'tone', pitch: {} } } },
      { title: 'x', layers: { a: { kind: 'tone', pitch: [] } } },
      { title: 'x', layers: { a: { kind: 'tone', repeat: 3 } } },
      { title: 'x', layers: { a: { kind: 'tone', fade: [1] } } },
      { title: 'x', layers: { a: { kind: 'tone', fade: 'slow' } } },
      { title: 'x', layers: { a: { kind: 'tone', effects: [null, 3, {}] } } },
      { title: 'x', layers: { a: { kind: 'played', sound: 3, notes: [] } } },
      { title: 'x', layers: { '': { kind: 'tone' } } },
      { title: 'x', layers: { a: { kind: 'tone' } }, space: [] },
      { title: 'x', layers: { a: { kind: 'tone' } }, seed: -1.5 },
      { from: 3 },
      { from: '' },
      { title: 'x', layers: { a: { kind: 'tone', level: Symbol('x') } } },
      { title: 'x', layers: { a: { kind: 'tone', level: () => 3 } } },
    ]
    for (const value of odd) {
      const { recipe, wrong } = said(value)
      expect(recipe).toBeNull()
      expect(wrong.length).toBeGreaterThan(0)
      for (const { message } of wrong) expect(message.length).toBeGreaterThan(8)
    }
  })
})
