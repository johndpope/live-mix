// Which parts are one voice to an ear, and how clear each has to be among
// many. Violins and the one that leads them are one tune, and of ten voices
// none is as clear as one of two.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { BANDS } from '../piece/bands'
import { type PartSound } from '../piece/format'
import { perform } from '../piece/perform'
import { type Role } from '../piece/roles'
import { Timeline } from '../piece/timeline'
import { clearnessOf, type Crowd, crowdsIn } from '../report/crowd'
import { Masking, type Rows } from '../report/masking'
import { type PartRows } from '../report/rows'
import { voicesIn } from '../report/voices'
import { bowed, pieceOf, recording, STRICT } from './piece-support'

/** What each of some parts plays, two bars of it: a text for notes, and steps for a kit. */
async function played(
  play: Readonly<Record<string, JsonValue>>,
  parts: JsonObject = {},
  ...sounds: readonly PartSound[]
) {
  const usual = Object.keys(play).map((name) => [name, 'felt-piano'] as const)
  const document = {
    ...{ feel: STRICT, parts: { ...Object.fromEntries(usual), ...parts } },
    sections: { A: { bars: 2, play: { ...play } } },
  }
  const piece = await pieceOf(document, ...sounds)
  const timeline = new Timeline(piece.form, piece.loop)
  return { parts: perform(piece, timeline), timeline }
}

/** Who goes along with whom, by their names. */
async function voices(
  play: Readonly<Record<string, JsonValue>>,
  sounds: JsonObject = {},
  ...made: readonly PartSound[]
) {
  const { parts, timeline } = await played(play, sounds, ...made)
  const names = parts.map(({ part }) => part.name)
  const { of, count } = voicesIn(parts, timeline.places[0])
  return { count, of: (name: string) => of(names.indexOf(name)).map((index) => names[index]) }
}

const TUNE = 'E4:1 G4:1 A4:2 | B4:1 A4:1 G4:2'

describe('a part goes along with another', () => {
  it('when it plays the same tune, or plays it in octaves', async () => {
    const same = await voices({ violins: TUNE, first: TUNE, men: 'C3:4 | D3:4' })
    expect(same.of('violins')).toEqual(['violins', 'first'])
    expect(same.of('men')).toEqual(['men'])
    expect(same.count).toBe(2)
    const up = 'E5:1 G5:1 A5:2 | B5:1 A5:1 G5:2'
    const down = 'E3:1 G3:1 A3:2 | B3:1 A3:1 G3:2'
    const octaves = await voices({ middle: TUNE, flute: up, cellos: down })
    expect(octaves.of('middle')).toEqual(['middle', 'flute', 'cellos'])
    expect(octaves.count).toBe(1)
  })

  it('and not when it plays it more than two octaves away', async () => {
    const far = 'E1:1 G1:1 A1:2 | B1:1 A1:1 G1:2'
    expect((await voices({ tune: TUNE, far })).count).toBe(2)
  })

  it('and not for the rhythm alone, or for the tune at another time', async () => {
    const thirds = 'C4:1 E4:1 F4:2 | G4:1 F4:1 E4:2'
    expect((await voices({ tune: TUNE, thirds })).count).toBe(2)
    const late = 'r:.5 E4:1 G4:1 A4:1.5 | r:.5 B4:1 A4:1 G4:1.5'
    expect((await voices({ tune: TUNE, late })).count).toBe(2)
  })

  it('by the note on top of its chords, which is the one that is followed', async () => {
    const chords = '[C4 E4]:1 [C4 G4]:1 [F4 A4]:2 | [G4 B4]:1 [F4 A4]:1 [C4 G4]:2'
    expect((await voices({ tune: TUNE, chords })).count).toBe(1)
    const under = '[E3 C4]:1 [G3 C4]:1 [A3 F4]:2 | [B3 G4]:1 [A3 F4]:1 [G3 C4]:2'
    expect((await voices({ tune: TUNE, under })).count).toBe(2)
  })

  it('when it does so in four of five notes, and not in three of them', async () => {
    const five = 'E4:1 G4:1 A4:1 B4:1 | A4:4'
    const four = 'E4:1 G4:1 A4:1 B4:1 | C4:4'
    const three = 'E4:1 G4:1 A4:1 C4:1 | C4:4'
    expect((await voices({ five, four })).count).toBe(1)
    expect((await voices({ five, three })).count).toBe(2)
  })

  it('when it only strikes some of its notes, as what accents a tune does', async () => {
    const found = await voices({ tune: TUNE, bells: 'E5:1 r:3 | B5:1 r:3' })
    expect(found.of('tune')).toEqual(['tune', 'bells'])
    expect(found.of('bells')).toEqual(['tune', 'bells'])
    expect(found.count).toBe(1)
  })

  it('by itself, and not by way of a third one', async () => {
    const top = 'E4:1 G4:1 r:2 | r:4'
    const found = await voices({ tune: TUNE, top, end: 'r:4 | B4:1 A4:1 G4:2' })
    expect(found.of('top')).toEqual(['tune', 'top'])
    expect(found.of('tune')).toEqual(['tune', 'top', 'end'])
    expect(found.count).toBe(1)
  })

  it('when it strikes the same kinds of drums, as a second microphone does', async () => {
    const kits = { close: 'drum-kit', far: 'drum-kit', claps: 'club-kit' }
    const beat = { steps: { kick: 'x...x...', snare: '..x...x.' } }
    const found = await voices(
      { close: beat, far: beat, claps: { steps: { clap: 'x...x...' } } },
      kits,
    )
    expect(found.of('close')).toEqual(['close', 'far'])
    expect(found.of('claps')).toEqual(['claps'])
    expect(found.count).toBe(2)
  })

  it('by the kind of a drum, which a kit with several of it has under a number', async () => {
    const kit = (id: string, drums: Readonly<Record<string, number>>): PartSound => {
      return { ...bowed(), id, role: 'drums', drums }
    }
    const kits = [
      kit('close-kit', { snare: 38, 'low tom': 41 }),
      kit('room-kit', { 'snare 2': 40 }),
    ]
    const sounds = { close: 'close-kit', toms: 'close-kit', room: 'room-kit' }
    const beat = '..x...x.'
    const found = await voices(
      {
        ...{ close: { steps: { snare: beat } }, toms: { steps: { 'low tom': beat } } },
        room: { steps: { 'snare 2': beat } },
      },
      ...[sounds, ...kits],
    )
    expect(found.of('close')).toEqual(['close', 'room'])
    expect(found.of('toms')).toEqual(['toms'])
  })

  it('and not because both are recordings that nobody knows a note of', async () => {
    const hit = (id: string, role: Role, note: number | null = null): PartSound =>
      recording(id, { seconds: 1, note }, { role })
    const sounds = [
      hit('my-kick', 'kick'),
      hit('my-clap', 'snare'),
      hit('my-hat', 'hats'),
      hit('open-hat', 'hats'),
      hit('my-shaker', 'percussion'),
      hit('my-door', 'effect'),
    ]
    const beat = { steps: 'x...x...' }
    const play = Object.fromEntries(sounds.map(({ id }) => [id, beat]))
    const parts = Object.fromEntries(sounds.map(({ id }) => [id, id]))
    const found = await voices({ ...play, 'my-shaker': { steps: 'xxxxxxxx' } }, parts, ...sounds)
    expect(found.count).toBe(sounds.length)
    for (const { id } of sounds) expect(found.of(id)).toEqual([id])
    // One of which it is known is struck as it is all the same: an octave between two drums says nothing.
    const known = [hit('low-kick', 'kick', 36), hit('tight-snare', 'snare', 60)]
    const both = { 'low-kick': 'low-kick', 'tight-snare': 'tight-snare' }
    const two = await voices({ 'low-kick': beat, 'tight-snare': beat }, both, ...known)
    expect(two.count).toBe(2)
  })

  it('when it is a layer of the same kick or snare, or the same recording once more', async () => {
    const hit = (id: string, role: Role): PartSound =>
      recording(id, { seconds: 1, note: null }, { role })
    const sounds = [hit('deep', 'kick'), hit('click', 'kick'), hit('rain', 'texture')]
    const beat = { steps: 'x...x...' }
    const found = await voices(
      { deep: beat, click: beat, rain: beat, again: beat, kit: { steps: { kick: 'x...x...' } } },
      { deep: 'deep', click: 'click', rain: 'rain', again: 'rain', kit: 'club-kit' },
      ...sounds,
    )
    expect(found.of('deep')).toEqual(['deep', 'click', 'kit'])
    expect(found.of('rain')).toEqual(['rain', 'again'])
    expect(found.count).toBe(2)
  })

  it('never when it only holds a note, and is a voice of its own all the same', async () => {
    const found = await voices({ tune: TUNE, low: { hold: 'E2' } }, { low: 'drone' })
    expect(found.of('low')).toEqual(['low'])
    expect(found.count).toBe(2)
  })

  it('never when it plays pieces of a recording, whatever is recorded there', async () => {
    const loop = { tempo: 120, beats: 8, seconds: 4, hits: true }
    const sound = recording('break', { seconds: 4, loop })
    const play = { close: '0-4 0-4', far: '0-4 0-4', tune: 'C4:4 | C4:4' }
    const found = await voices(play, { close: 'break', far: 'break' }, sound)
    expect(found.of('close')).toEqual(['close'])
    expect(found.count).toBe(3)
  })
})

const ROWS = 4

/** A note of its own for each of up to twenty-four parts: from the twelfth on they begin a beat later. */
const OWN = (index: number): string =>
  index < 12 ? `${36 + index}:4 | ${36 + index}:4` : `r:1 ${36 + index}:3 | r:4`

/** A part that is as strong as is said all through, or as strong in each tenth of a second. */
type Power = number | readonly number[]

/** Some parts, all in one place and as strong as is said: how each of them stands. */
async function stand(
  each: readonly { role?: Role; power?: Power }[],
  tune: (index: number) => string = OWN,
  stretches: readonly Rows[] = [{ from: 0, to: ROWS }],
): Promise<Crowd> {
  const names = each.map((_, index) => `part ${index}`)
  const { parts, timeline } = await played(
    Object.fromEntries(names.map((name, index) => [name, tune(index)])),
    Object.fromEntries(
      names.map((name, index) => [name, { sound: 'felt-piano', role: each[index].role ?? 'pad' }]),
    ),
  )
  const rows = parts.map((part, index) => {
    const { power = 0.01 } = each[index]
    const bands = new Float32Array(ROWS * BANDS)
    for (let row = 0; row < ROWS; row += 1) {
      bands[row * BANDS + 8] = typeof power === 'number' ? power : power[row]
    }
    return { part, bands, wet: new Float32Array(bands.length) } as unknown as PartRows
  })
  const file = new Float32Array(ROWS * BANDS)
  for (const { bands } of rows) bands.forEach((power, at) => (file[at] += power))
  const [place] = timeline.places
  const [crowd] = crowdsIn(
    new Masking(rows, file),
    stretches.map((stretch) => ({ place, ...stretch })),
  )
  return crowd
}

const many = (count: number, role: Role = 'pad'): { role: Role }[] =>
  Array.from({ length: count }, () => ({ role }))

describe('who stands in a section', () => {
  it('is whoever plays in it, and nobody who rests there', async () => {
    const { standing } = await stand(many(3), (index) => (index === 1 ? 'off' : OWN(index)))
    expect([...standing.keys()]).toEqual([0, 2])
  })

  it('is as loud as it is by itself, also where others go along with it', async () => {
    const { standing } = await stand([{ power: 0.01 }, { power: 0.0001 }], () => TUNE)
    const [loud, soft] = [...standing.values()]
    expect(loud.voice).toEqual([0, 1])
    const alone = (await stand([{ power: 0.01 }])).standing.get(0)?.alone
    expect(loud.alone).toBeCloseTo(alone ?? 0, 8)
    expect(soft.alone).toBeLessThan(loud.alone / 2)
  })

  it('stands as it does in all the places where that section is played, together', async () => {
    const places = [
      { from: 0, to: 2 },
      { from: 2, to: 4 },
    ]
    // It is by itself in the first of them, and is all but gone in the second.
    const parts = [{ power: 0.01 }, { power: [0, 0, 10, 10] }]
    const { stretches, standing } = await stand(parts, OWN, places)
    expect(stretches).toMatchObject(places)
    expect(standing.get(0)?.share).toBeGreaterThan(0.5)
    expect(standing.get(0)?.share).toBeLessThan(0.51)
    const [once] = places
    const inOne = (await stand(parts, OWN, [once])).standing.get(0)
    expect(standing.get(0)?.alone).toBeCloseTo(2 * (inOne?.alone ?? 0), 8)
  })
})

describe('what has to be left of a part', () => {
  const least = async (count: number, role: Role): Promise<number> =>
    (await stand([{ role }, ...many(count - 1)])).standing.get(0)?.least ?? 0

  it('is less the more voices there are beside it, and never more than beside a few', async () => {
    expect(await least(1, 'pad')).toBe(0.07)
    expect(await least(3, 'pad')).toBe(0.07)
    expect(await least(10, 'pad')).toBeCloseTo(0.037, 3)
    expect(await least(20, 'pad')).toBeCloseTo(0.0225, 3)
  })

  it('is the same in any crowd for what is followed', async () => {
    expect(await least(20, 'lead')).toBe(0.07)
    expect(await least(20, 'voice')).toBe(0.07)
    expect(await least(20, 'chords')).toBeLessThan(0.03)
  })

  it('is less than half for what only colours the air or goes by', async () => {
    expect(await least(2, 'texture')).toBeCloseTo(0.028, 5)
    expect(await least(2, 'effect')).toBeCloseTo(0.028, 5)
    expect(await least(10, 'texture')).toBeCloseTo(0.015, 3)
  })

  it('is there for each of ten that are as strong, and not for one that is far softer', async () => {
    const equals = [...(await stand(many(10))).standing.values()]
    expect(equals).toHaveLength(10)
    for (const { share, least: wanted } of equals) expect(share).toBeGreaterThan(wanted)
    const soft = (await stand([{ power: 0.001 }, ...many(9)])).standing.get(0)
    expect(soft?.share).toBeLessThan(soft?.least ?? 0)
  })

  it('is asked of all together that play one tune, who then count as one', async () => {
    const { standing } = await stand(many(10), (index) => (index < 9 ? TUNE : 'C3:4 | D3:4'))
    const [first, last] = [standing.get(0), standing.get(9)]
    expect(first?.voice).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8])
    expect(first?.share).toBeCloseTo(0.515, 2)
    expect(last?.voice).toEqual([9])
    expect(last?.least).toBe(0.07)
  })
})

describe('how clear a part is over a whole piece', () => {
  it('is what it has beside what it has to have, where it is loud more than where it is soft', async () => {
    const [clear, hidden] = [await stand([{ power: 0.01 }]), await stand([{ power: 0.01 }])]
    const [{ share, alone }] = [...clear.standing.values()]
    expect(share).toBeCloseTo(1, 5)
    expect(clearnessOf([clear], 0)).toBeCloseTo(1 / 0.07, 3)
    const beside: Crowd = {
      ...hidden,
      standing: new Map([[0, { voice: [0], share: 0.035, least: 0.07, alone: alone * 3 }]]),
    }
    expect(clearnessOf([beside], 0)).toBeCloseTo(0.5, 5)
    expect(clearnessOf([clear, beside], 0)).toBeCloseTo((1 / 0.07 + 3 * 0.5) / 4, 3)
  })

  it('is what it is elsewhere, where nobody strikes anything in a section it plays up to', async () => {
    const piece = await pieceOf({
      ...{ feel: STRICT, parts: { pad: 'felt-piano' }, form: 'A B' },
      sections: {
        A: { bars: 2, play: { pad: 'C3:4 | C3:3 r:1' } },
        B: { bars: 2, pickup: 1, play: { pad: { notes: [[-1, 1, 'D3']] } } },
      },
    })
    const timeline = new Timeline(piece.form, piece.loop)
    // One row for each of them.
    const bands = new Float32Array(2 * BANDS)
    bands[8] = 0.01
    const wet = new Float32Array(bands.length)
    const rows = perform(piece, timeline).map(
      (part) => ({ part, bands, wet }) as unknown as PartRows,
    )
    const places = timeline.places.map((place, row) => ({ place, from: row, to: row + 1 }))
    const crowds = crowdsIn(new Masking(rows, bands), places)
    expect(crowds.map(({ standing }) => standing.get(0)?.least)).toEqual([0.07, 0.07])
    expect(clearnessOf(crowds, 0)).toBeCloseTo(1 / 0.07, 3)
  })

  it('is nothing for a part that plays in none of its sections, or makes no sound', async () => {
    const crowd = await stand([{ power: 0 }])
    expect(clearnessOf([crowd], 0)).toBe(0)
    expect(clearnessOf([crowd], 7)).toBe(0)
  })
})
