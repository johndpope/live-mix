// All that is known of a thing that comes with the package, as it is told:
// what is written to have it, what can be set of it, and what it is made of.

import { describe, expect, it } from 'vitest'
import {
  type CatalogueDescription,
  catalogueEntries,
  type CatalogueFacts,
  type CatalogueKind,
  describeEntry,
} from '../catalogue'
import { KINDS, readRecipe } from '../sound'
import { bankTold } from '../tools/describe-bank'
import { controlSaid, handleSaid } from '../tools/say-settings'

/** As many letters as the settings of nearly anything take. */
const ROOM = 6000

async function described(id: string, preset?: string): Promise<CatalogueDescription> {
  const told = await describeEntry(id, preset)
  if (!told) throw new Error(`there is no ${id}`)
  return told
}
const linesOf = async (id: string, preset?: string): Promise<string[]> =>
  bankTold(await described(id, preset), ROOM).split('\n- ')

describe('what was measured of it', () => {
  /** The head of what is told of something with these figures, behind what it is. */
  const measured = (kind: CatalogueKind, facts: CatalogueFacts, drums?: string[]): string => {
    const entry = { ...{ kind, id: 'a', name: 'A', about: 'It.', family: 'other' }, facts }
    const told = { of: 'device', entry, controls: {}, presets: [], drums }
    const [head] = bankTold(told as unknown as CatalogueDescription, ROOM).split('\n- ')
    return head.slice(head.indexOf('It.') + 4)
  }

  it('is told with what each figure was counted from: a phrase and one held note of an instrument', () => {
    const facts = { loudness: -23, brightness: 260, attack: 0.25, tail: 0.4, seconds: 4.4 }
    expect(measured('sound', facts)).toBe(
      'Measured: -23 LUFS over a phrase, centred on 260 Hz. A note held for 4 s is there after 0.25 s and gone 0.4 s after its key is let go.',
    )
    // No longer than 8 s was listened to.
    expect(measured('sound', { ...facts, attack: 0, tail: 8, seconds: 12 })).toMatch(
      / A note held for 4 s is there at once and gone 8 s or more after its key is let go\.$/,
    )
    // What rings out by itself is gone before that.
    const short = { ...facts, attack: 0, tail: 0, seconds: 1.2 }
    expect(measured('sound', short)).toMatch(/ is there at once and gone after 1\.2 s\.$/)
    expect(measured('sound', short, ['kick', 'snare'])).toMatch(
      / Its kick is there at once and gone after 1\.2 s\.$/,
    )
  })

  it('of an effect is what comes of what goes in', () => {
    const facts = { loudness: -19, brightness: 900, tail: 2.3, seconds: 2.3, louder: 1 }
    expect(measured('effect', { ...facts, brighter: -3 })).toBe(
      'Measured with -20 LUFS going in: -19 LUFS comes out, centred on 900 Hz, with 3 dB less over 2 kHz, and is gone 2.3 s after what goes in stops.',
    )
    expect(measured('effect', { ...facts, brighter: 4 })).toContain(', with 4 dB more over 2 kHz,')
    expect(measured('effect', { ...facts, brighter: 0 })).toContain(', with as much over 2 kHz,')
    expect(measured('effect', { ...facts, tail: 0, seconds: 0 })).toMatch(
      / and is gone as soon as what goes in stops\.$/,
    )
  })

  it('of a sound effect is counted from its loudest moment', () => {
    const facts = { loudness: -14, brightness: 900, attack: 0.02, tail: 12, seconds: 13 }
    expect(measured('recipe', facts)).toBe(
      'Measured: -14 LUFS where it is loudest, centred on 900 Hz, there after 0.02 s and gone 12 s after its loudest moment.',
    )
    expect(measured('recipe', { loudness: -24, brightness: 400, seconds: 8 })).toBe(
      'Measured: -24 LUFS where it is loudest, centred on 400 Hz. Once round takes 8 s.',
    )
  })

  it('is told of all that ships', async () => {
    const told = await Promise.all(
      [
        [
          'felt-piano',
          undefined,
          / Measured: -\d+ LUFS over a phrase, centred on \d+ Hz\. A note /,
        ],
        [
          'club-kit',
          undefined,
          / Measured: .* Its kick is there at once and gone after [\d.]+ s\.$/,
        ],
        ['dripping-cave', undefined, / Measured: .* after its key is let go\.$/],
        ['tape', 'Hot glue', / Measured with -20 LUFS going in: -\d+ LUFS comes out, /],
        ['far-shore', undefined, / Measured with -20 LUFS going in: -\d+ LUFS comes out, /],
        ['door-close', undefined, / Measured: .* after its loudest moment\.$/],
        ['fire-crackle', undefined, / Measured: .*\. Once round takes [\d.]+ s\.$/],
      ].map(async ([id, preset, said]) => ({
        head: (await linesOf(id as string, preset as string | undefined))[0],
        said: said as RegExp,
      })),
    )
    for (const { head, said } of told) expect(head).toMatch(said)
    expect(catalogueEntries().filter(({ facts }) => !facts)).toEqual([])
  })
})

describe('an instrument', () => {
  it('is told with how it is written, its presets and its settings', async () => {
    const [head, played, uneven, presets, settings, ...more] = await linesOf('felt-piano')
    expect(head).toMatch(/^felt-piano: instrument \(keys\), C1 to C8, dark\. Physically modelled /)
    expect(played).toBe('to play it: a part with {"sound":"felt-piano","params":{"felt":0.65}}')
    expect(uneven).toMatch(/^its keys are not equally loud: struck alike /)
    expect(presets).toMatch(/^presets: "Felt", "Bare", "Intimate", .*, "Blurred wash"$/)
    expect(settings).toMatch(
      /^settings, each with what it is where nothing is said in brackets:\n {2}- felt, 0 to 1 \(0\.65\): Lowers a felt strip between hammers and strings\. More is /,
    )
    expect(more).toEqual([])
  })

  it('in a preset has the settings of that', async () => {
    const [head, played, , , settings] = await linesOf('felt-piano', 'Intimate')
    expect(head).toMatch(/^felt-piano with the preset "Intimate": instrument \(keys\)/)
    expect(played).toBe(
      'to play it: a part with {"sound":"felt-piano","preset":"Intimate","params":{"felt":0.9}}',
    )
    expect(settings).toMatch(
      /^settings, each with what it is in this preset in brackets:\n {2}- felt, 0 to 1 \(0\.9\): /,
    )
  })

  it('says that its keys are not equally loud where they are not, and what evens them', async () => {
    const saysIt = async (id: string, preset?: string): Promise<string[]> =>
      (await linesOf(id, preset)).filter((line) => line.startsWith('its keys are not equally loud'))
    const said =
      'its keys are not equally loud: struck alike and with nothing set of it, D4 is 13 dB softer than E4 and C6 is 24 dB softer than A#3. With "performing": true a hand strikes each for how loud it is meant to be. It does not where the part has a "range"'
    expect(await saysIt('felt-piano')).toEqual([said])
    expect(await saysIt('felt-piano', 'Intimate')).toEqual([said])
    expect(await saysIt('mallets')).toEqual([])
  })

  it('that is a kit has its drums, and what a section has for them', async () => {
    const [, played, drums] = await linesOf('club-kit')
    expect(played).toBe(
      'to play it: a part with {"sound":"club-kit","params":{"kit":"Firm"}}, and in a section {"steps":{"kick":"x... x...","snare":".... x..."}}',
    )
    expect(drums).toMatch(/^drums: kick, crash, snare, ride, /)
  })

  it('that has a drum with notes of its own says which, and what has none', async () => {
    const said =
      'its ride rings at D7, A7, E8 and G8, moved by "tune", and stands in a key only where those fit. "ride-cymbal" is a ride with no note'
    expect(await linesOf('club-kit')).toContain(said)
    // Whatever is made of it has the same one.
    expect(await linesOf('club-deep-round')).toContain(said)
    expect((await linesOf('drum-kit')).join('\n')).not.toContain('rings at')
  })

  it('has the first sentence of each setting where they are longer than there is room for', async () => {
    const told = await described('felt-piano')
    const whole = bankTold(told, ROOM)
    const short = bankTold(told, 1500)
    expect(short.length).toBeLessThan(whole.length)
    expect(short).toContain(
      '\n  - felt, 0 to 1 (0.65): Lowers a felt strip between hammers and strings.\n',
    )
    // What has a number in it is one sentence all the same.
    const settings = (text: string): string[] => text.split('\n  - ').slice(1)
    expect(settings(short)).toHaveLength(settings(whole).length)
    for (const [i, each] of settings(short).entries()) {
      expect(settings(whole)[i].startsWith(each), each).toBe(true)
      expect(each).toMatch(/\): .{8,}\.$/)
    }
  })
})

describe('an effect', () => {
  it('is told as a chain takes it', async () => {
    const [head, used] = await linesOf('tape', 'Hot glue')
    expect(head).toMatch(/^tape with the preset "Hot glue": effect \(colour\)/)
    expect(used).toBe(
      'to use it: {"device":"tape","preset":"Hot glue","params":{"drive":0.75}} in "effects"',
    )
  })

  it('that is several in a row has those written out', async () => {
    const [head, used, same, ...more] = await linesOf('far-shore')
    expect(head).toMatch(/^far-shore: effect \(space\), /)
    expect(used).toBe('to use it: {"device":"far-shore"} in "effects". It takes no settings')
    expect(same).toMatch(
      /^the same as effects of your own, to change them: \[\{"device":"distance","preset":"Far shore"/,
    )
    expect(more).toEqual([])
  })

  it('that is several in a row is taken by a sound as it is told, and is those', async () => {
    const [, used, same] = await linesOf('empty-stairwell')
    const [one] = /\{.*\}/.exec(used) ?? []
    const [all] = /\[.*\]/.exec(same) ?? []
    const [named, written] = [`[${one}]`, `${all}`].map((effects) =>
      readRecipe({
        ...{ title: 'Far', layers: { knock: { kind: 'struck' } } },
        effects: JSON.parse(effects),
      }),
    )
    expect(named.issues).toEqual([])
    expect(named.value?.effects).toHaveLength(2)
    expect(named.value).toEqual(written.value)
  })
})

describe('a sound of the bank', () => {
  it('has the instrument it is played on, and all of it written out as a part', async () => {
    const [head, played, same, ...more] = await linesOf('dripping-cave')
    expect(head).toMatch(/^dripping-cave: instrument \(texture\), /)
    expect(played).toBe(
      'to play it: a part with {"sound":"dripping-cave"}. "params" are those of droplets, and go over what it has',
    )
    expect(same).toMatch(
      /^the same as a part of its own, to change more of it: \{"sound":"droplets","preset":"Slow drip","params":\{.*\},"effects":\[\{"device":"fdn-reverb".*\}\]\}$/,
    )
    expect(more).toEqual([])
  })

  it('says where it plays notes of its own, and which drums it has', () => {
    const entry = { kind: 'sound', id: 'a', name: 'A', about: 'It.', family: 'drums' } as const
    const kit = {
      ...{ of: 'preset', entry, instrument: { device: 'club-kit' }, effects: [] },
      ...{ maker: { makerId: 'companion-voice', preset: 'Bell over' }, drums: ['kick', 'rim'] },
    } as unknown as CatalogueDescription
    const lines = bankTold(kit, ROOM).split('\n- ')
    expect(lines).toEqual([
      'a: instrument (drums). It.',
      'to play it: a part with {"sound":"a"}, and in a section {"steps":{"kick":"x... x...","rim":".... x..."}}. "params" are those of club-kit, and go over what it has',
      'drums: kick, rim',
      'the same as a part of its own, to change more of it: {"sound":"club-kit"}',
      'it plays notes of its own beside those that are written, and only the preset does that',
    ])
  })

  it('says where a second instrument plays each of its notes as well', async () => {
    const lines = await linesOf('tines-over-felt')
    expect(lines.at(-1)).toBe(
      'each of its notes is played on felt-piano with the preset "Close and creaky" as well, and only the preset does that',
    )
    // One that comes an octave under it is a note of its own.
    const told = await described('tines-over-felt')
    if (told.of !== 'preset' || !told.maker) throw new Error('it has no maker')
    const under = { ...told, maker: { ...told.maker, preset: 'An octave under' } }
    expect(bankTold(under, ROOM)).toContain('\n- it plays notes of its own beside those that are')
  })
})

describe('a sound effect', () => {
  it('is told with how it is made and changed, its recipe, and what else its layers take', async () => {
    const [head, made, played, recipe, kinds, ...more] = await linesOf('rain-light')
    expect(head).toMatch(/^rain-light "Light rain": sound effect \(weather\), goes round\. /)
    expect(made).toBe(
      'to make it: make_sound with {"from":"rain-light"}, or with what is to be different, as in {"from":"rain-light","change":{"layers":{"drops":{"level":-6}}}}',
    )
    expect(played).toBe(
      'to play it as it is: a part with {"sound":"rain-light"}, and in a section {"hold":true}',
    )
    expect(JSON.parse(recipe.replace('written out: ', ''))).toMatchObject({
      ...{ title: 'Light rain', loop: true, layers: { drops: { kind: 'poured' } } },
    })
    expect(kinds).toMatch(
      /^what can be said of a layer that is poured \(Water: .*[^.]\)\. What moves takes a list as well, as in \[0\.2, 0\.9\]:\n {2}- amount, 0 to 1 \(0\.4\), moves: from a drip to a waterfall\n/,
    )
    expect(more).toEqual([])
  })

  it('that is a cymbal is struck however long it rings, and in three ways', async () => {
    const [, , played, ways] = await linesOf('ride-cymbal')
    expect(played).toBe(
      'to play it as it is: a part with {"sound":"ride-cymbal"}, and in a section "x... x..."',
    )
    expect(ways).toBe(
      'an "o" is a softer and darker stroke of its own, and an "X" the hardest and brightest. Each rings on under the next. A note with a length, as in "C4:1", is stopped by a hand after that',
    )
  })

  it('that swells says how long before an arrival it begins, and how to have it longer', async () => {
    const [, , played, ways] = await linesOf('cymbal-swell')
    expect(played).toMatch(/, and in a section "x\.\.\. \.\.\.\."$/)
    expect(ways).toBe(
      'it is full 3 s after it begins, so begin it that long before what it leads to: 6 beats at 120. To have another length, make it with {"from":"cymbal-swell","change":{"layers":{"cymbal":{"roll":2}}}} and play what comes of that',
    )
  })

  it('is struck where it is short, and runs where it lasts or goes round', async () => {
    const played = async (id: string, seconds: number): Promise<string | undefined> => {
      const told = await described(id)
      const { entry } = told
      if (!entry.facts) throw new Error(`${id} was not measured`)
      const lasting = { ...told, entry: { ...entry, facts: { ...entry.facts, seconds } } }
      const said = bankTold(lasting, ROOM)
      return /, and in a section (.*)\n/.exec(said)?.[1]
    }
    expect(await played('footstep-gravel', 0.5)).toBe('"x... x..."')
    expect(await played('footstep-gravel', 7)).toBe('{"hold":true}')
    expect(await played('rain-light', 2)).toBe('{"hold":true}')
  })
})

describe('what can be set', () => {
  it('is said with its range, what it is where nothing is said, and what it does', () => {
    const control = { name: 'Level', says: 'How high.', least: -60, most: 6.5, usual: 0.333 }
    expect(controlSaid('level', control)).toBe('level, -60 to 6.5 (0.333): How high.')
    expect(controlSaid('level', { ...control, unit: 'dB' })).toBe(
      'level, -60 to 6.5 dB (0.333): How high.',
    )
    expect(
      controlSaid('kit', { ...control, usual: 'Firm', words: ['Firm', 'Deep', 'Bright'] }),
    ).toBe('kit, "Firm", "Deep" or "Bright" (Firm): How high.')
  })

  it('is said of every handle of every kind of a layer', () => {
    const said = Object.entries(KINDS).flatMap(([kind, { handles }]) =>
      Object.entries(handles).map(([name, handle]) => `${kind}: ${handleSaid(name, handle)}`),
    )
    expect(said.filter((each) => /undefined|NaN|\[object|\(\)/.test(each))).toEqual([])
    const of = (start: string): string => said.find((each) => each.startsWith(start)) ?? ''
    expect(of('poured: amount')).toBe(
      'poured: amount, 0 to 1 (0.4), moves: from a drip to a waterfall',
    )
    expect(of('poured: depth')).toBe(
      'poured: depth, 0 to 1 (0.5): from onto a hard floor to into deep water',
    )
    expect(of('walking: ground')).toMatch(
      /^walking: ground, "gravel", "wood", .* or "carpet" \(stone\): what is walked on$/,
    )
    expect(of('walking: pace')).toContain(': pace, 20 to 300 steps a minute (110): ')
    expect(of('recorded: sound')).toMatch(/^recorded: sound, .+, needed: /)
    expect(of('voiced: pitch')).toContain(': pitch, a note or 10 to 8000 Hz (130), moves: ')
    expect(of('struck: pitch')).toContain(': pitch, a note or 20 to 12000 Hz (its own): ')
  })
})
