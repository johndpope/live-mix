// The held notes of an instrument that somebody makes of recordings: which of
// them go round so that they last for as long as a piece holds them, what is said
// of those that do not, and how a call has it otherwise. What is struck is left
// alone, and so is an instrument that is there already.

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { laid } from '../../library/__tests__/fixtures/made-audio'
import { heldNote } from '../../library/instruments/__tests__/made-held'
import { pluck } from '../../library/instruments/__tests__/made-plucks'
import { ownFile, readOwnFile } from '../../library/instruments/own-file'
import { type Attic, atticOf } from './instrument-kit'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 })

let attic: Attic

beforeAll(async () => {
  attic = await atticOf({
    'Breath/tin a.wav': () => heldNote({ seconds: 3.2, note: 69 }),
    'Breath/tin c.wav': () => heldNote({ seconds: 3.4, note: 72 }),
    'Breath/tin e.wav': () => heldNote({ seconds: 1.1, note: 76 }),
    // Long enough, and never the same twice.
    'Breath/tin swell.wav': () => heldNote({ seconds: 3, note: 76, louder: 5 }),
    'Breath/evening.wav': () =>
      laid(9, [
        [0.4, heldNote({ seconds: 3.2, note: 69 })],
        [4.6, heldNote({ seconds: 3, note: 72 })],
      ]),
    // Nothing but their sound says what these are. Each is a sound that no other folder has.
    'Takes/one.wav': () => heldNote({ seconds: 3.1, note: 69 }),
    'Takes/two.wav': () => heldNote({ seconds: 3.3, note: 72 }),
    'Guitar/low e.wav': () => pluck({ key: 40, rings: 9 }, 3),
    'Guitar/open a.wav': () => pluck({ key: 45, rings: 9 }, 2.5),
  })
})
afterAll(() => attic.close())

const NOTES = { A4: 'tin a', C5: 'tin c', E5: 'tin e' }

/** What the file of a version says. */
const fileOf = (called: string): Promise<string> =>
  readFile(join(attic.base, 'home/instruments', `${called}.sfz`), 'utf8')

/** Where each of its keys goes round, in seconds: false where it is asked not to, and nothing where no place was found. */
async function roundsOf(called: string): Promise<unknown[]> {
  const { keys = [] } = readOwnFile(await fileOf(called)) ?? {}
  return keys.map(({ takes: [{ loop }] }) =>
    typeof loop === 'object' ? 'goes round' : (loop ?? 'ends'),
  )
}

const lasting = (answer: string): string[] =>
  answer.split('\n').filter((line) => /lasts?\b|is over/.test(line) && !line.includes('weak'))

describe('an instrument of notes that a breath kept going', () => {
  it('lasts for as long as a key is held, where its recording is long enough, and says which ends when', async () => {
    const answer = await attic.said({ name: 'evening flute', notes: NOTES })
    expect(await roundsOf('evening flute@1')).toEqual(['goes round', 'goes round', 'ends'])
    expect(lasting(answer)).toEqual([
      '- A4 and C5 go round in their recordings, so a note of them lasts for as long as it is held. E5 is over after 1.2 s: a recording of it that is held steadily for 4 s or longer can go round',
    ])
    expect(answer).not.toContain('stops dead')
  })

  it('has its stretch where the note has spoken and is not let go yet, a second long at least', async () => {
    const { keys = [] } = readOwnFile(await fileOf('evening flute@1')) ?? {}
    const { loop } = keys[0].takes[0]
    if (typeof loop !== 'object') throw new Error('it goes nowhere')
    expect(loop.start).toBeGreaterThan(0.15 * 44_100)
    expect(loop.end).toBeLessThan(3.35 * 44_100)
    expect(loop.end - loop.start).toBeGreaterThanOrEqual(44_100)
    expect(loop.fadeSec).toBeGreaterThan(0)
  })

  it('goes round in the parts of one recording as well, each in its own', async () => {
    const answer = await attic.said({ name: 'played flute', of: 'evening' })
    expect(await roundsOf('played flute@1')).toEqual(['goes round', 'goes round'])
    expect(lasting(answer)).toEqual(['- a note lasts for as long as it is held'])
    const { keys = [] } = readOwnFile(await fileOf('played flute@1')) ?? {}
    for (const { takes } of keys) {
      const [{ from = 0, to = 0, loop }] = takes
      if (typeof loop !== 'object') throw new Error('it goes nowhere')
      expect(loop.start).toBeGreaterThan(from)
      expect(loop.end).toBeLessThan(to)
    }
  })

  it('goes round nowhere where one word says so, for all of it or for a key', async () => {
    const none = await attic.said({ name: 'plain flute', notes: NOTES, loop: false })
    expect(await roundsOf('plain flute@1')).toEqual(['ends', 'ends', 'ends'])
    expect(await fileOf('plain flute@1')).toContain('\n<global> loop_mode=no_loop pitch_keytrack')
    expect(lasting(none)).toEqual([
      '- none of its notes goes round, as was asked. E5 is over after 1.2 s, A4 after 3.3 s and C5 after 3.5 s',
    ])
    await attic.said({
      name: 'half flute',
      notes: { ...NOTES, A4: { sound: 'tin a', loop: false } },
    })
    expect(await roundsOf('half flute@1')).toEqual([false, 'goes round', 'ends'])
  })
})

describe('a change to an instrument that is there', () => {
  /** One that was made before notes went round: its file says nothing of it. */
  async function older(name: string): Promise<void> {
    await attic.said({ name, notes: { A4: 'tin a', C5: 'tin c' }, loop: false })
    const made = readOwnFile(await fileOf(`${name}@1`))
    if (!made) throw new Error('its file cannot be read')
    const before = ownFile(name, { ...made, loop: undefined })
    expect(before).not.toContain('loop')
    await attic.library.instruments.keep(name, () => before, 1)
    expect(await roundsOf(`${name}@2`)).toEqual(['ends', 'ends'])
  }

  it('leaves it as it is, and has it go round where that is asked for', async () => {
    await older('old flute')
    await attic.said({ from: 'old flute', change: { notes: { A4: { level: -2 } } } })
    expect(await roundsOf('old flute@3')).toEqual(['ends', 'ends'])
    const answer = await attic.said({ from: 'old flute', change: { loop: true } })
    expect(await roundsOf('old flute@4')).toEqual(['goes round', 'goes round'])
    expect(answer).toContain('changed: its held notes go round')
  })

  it('looks at one key alone where that has the word, and takes it from it again', async () => {
    await older('dim flute')
    await attic.said({ from: 'dim flute', change: { notes: { C5: { loop: true } } } })
    expect(await roundsOf('dim flute@3')).toEqual(['ends', 'goes round'])
    await attic.said({ from: 'dim flute', change: { notes: { C5: { loop: false } } } })
    expect(await roundsOf('dim flute@4')).toEqual(['ends', false])
    // What is asked for all of it leaves that one as it was asked.
    await attic.said({ from: 'dim flute', change: { loop: true } })
    expect(await roundsOf('dim flute@5')).toEqual(['goes round', false])
    // Asked for none of them it need not be asked for one.
    await attic.said({ from: 'dim flute', change: { loop: false } })
    expect(await roundsOf('dim flute@6')).toEqual(['ends', 'ends'])
  })

  it('looks at each of them where null takes back that none goes round', async () => {
    const notes = { A4: 'tin a', E5: 'tin swell' }
    await attic.said({ name: 'shy flute', notes, loop: false })
    const answer = await attic.said({ from: 'shy flute', change: { loop: null } })
    expect(await roundsOf('shy flute@2')).toEqual(['goes round', 'ends'])
    // Nobody is told to have it looked at once more.
    expect(answer).toMatch(/E5 is over after 3\.\d s: a recording of it that is held steadily/)
  })

  it('has a new recording go round, unless none of it is to', async () => {
    await attic.said({ from: 'evening flute', change: { notes: { A4: 'tin c' } } })
    expect(await roundsOf('evening flute@2')).toEqual(['goes round', 'goes round', 'ends'])
    await attic.said({ from: 'plain flute', change: { notes: { A4: 'tin c' } } })
    expect(await roundsOf('plain flute@2')).toEqual(['ends', 'ends', 'ends'])
  })
})

describe('what is not surely held', () => {
  it('does not go round where it is plucked, and says how long each key rings', async () => {
    const answer = await attic.said({
      name: 'evening guitar',
      notes: { E2: 'low e', A2: 'open a' },
    })
    expect(await roundsOf('evening guitar@1')).toEqual(['ends', 'ends'])
    expect(lasting(answer)).toEqual([
      '- a note lasts as long as its recording: A2 2.5 s and E2 3 s. One that stops while it sounds rings on from there',
    ])
  })

  it('does not go round under a name that says nothing, and is told what has it do so', async () => {
    const answer = await attic.said({ name: 'evening mood', notes: { A4: 'one', C5: 'two' } })
    expect(await roundsOf('evening mood@1')).toEqual(['ends', 'ends'])
    expect(answer).toContain('What was held and not struck goes round with "loop":true')
    await attic.said({ from: 'evening mood', change: { loop: true } })
    expect(await roundsOf('evening mood@2')).toEqual(['goes round', 'goes round'])
  })

  it('is no drum: the word is for notes', async () => {
    const answer = await attic.said({ name: 'machine', drums: { kick: 'low e' }, loop: true })
    expect(answer).toContain('- loop: is for the notes of an instrument, which can be held. ')
    const open = await attic.said({
      name: 'machine',
      drums: { kick: { sound: 'low e', loop: true } },
    })
    expect(open).toContain('- drums.kick.loop: is for the notes of an instrument')
    await attic.said({ name: 'machine', drums: { kick: 'low e' } })
    const changed = await attic.said({ from: 'machine', change: { loop: true } })
    expect(changed).toContain('- change.loop: is for the notes of an instrument')
  })
})
