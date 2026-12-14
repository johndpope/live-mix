// What a place sounds like when nothing happens in it: the beds that go round
// under everything, and the sounds that come by themselves now and then. Those
// are what keeps a place alive, and what gives it away as a machine when they
// keep time, or when ten of them come together because the night has fallen.
//
// So each draws its own waits, and its clock runs only while it is wanted. One
// that waits for the night has not used up its wait during the day.

import { seededUnit } from '../core/clips/chance'
import { type Readings, wanted } from './dials'
import { type BankAmbience, type BankMoment } from './types'

/** How far ahead a sound is said, in seconds: more than the time from one step to the next. */
const AHEAD = 0.25

/** A sound this long over its time had nobody to ask about it, and its moment has passed. */
const MISSED = 1

/** One of the bank's sounds that is to play by itself. */
export interface Happening {
  readonly sound: string
  readonly at: number
  /** In dB, on top of what the sound has. */
  readonly level: number
  /** No two have the same, so that each is heard from a side of its own. */
  readonly id: string
}

/** The ambiences of a game, of which one is on at most. */
export interface Ambiences {
  /**
   * The ambience that is on from now, or null for none. The waits of the one
   * before it stand still.
   */
  set(name: string | null, now: number): void
  /**
   * The beds of the ambience that is on, each with its gain: its level, and the
   * square of where its dial stands.
   */
  beds(dials: Readings): Record<string, number>
  /** What happens next. Asked often, every tenth of a second or so. */
  step(now: number, dials: Readings): Happening[]
  /** Begins every wait anew, for a game that begins again. */
  reset(): void
}

interface Wait {
  readonly sound: string
  readonly moment: BankMoment
  /** How many times was drawn for it. */
  drawn: number
  /** When it comes next. Null while it stands still, with `left` of the wait to go. */
  next: number | null
  left: number
}

/**
 * Makes the ambiences of a bank. The waits are drawn from `seed`, by the name
 * of the ambience, the sound and a count.
 */
export function createAmbiences(
  bank: Readonly<Record<string, BankAmbience>>,
  seed: number,
): Ambiences {
  let on: string | null = null
  let waits = new Map<string, Wait[]>()

  const draw = (ambience: string, wait: Wait): number => {
    wait.drawn += 1
    return seededUnit(seed, 'moment', ambience, wait.sound, wait.drawn)
  }

  /**
   * The first wait is the rest of one that began before anybody came, so that a
   * place does not begin with silence.
   */
  const firstWait = (ambience: string, wait: Wait): number =>
    draw(ambience, wait) * wait.moment.every[1]

  const begin = (): void => {
    waits = new Map()
    for (const [name, { now_and_then: moments = {} }] of Object.entries(bank)) {
      const all = Object.entries(moments).map(([sound, moment]): Wait => {
        const wait = { sound, moment, drawn: 0, next: null, left: 0 }
        wait.left = firstWait(name, wait)
        return wait
      })
      waits.set(name, all)
    }
  }
  begin()

  /** How much of `wait` is left to go at `now`. */
  const toGo = (ambience: string, wait: Wait, now: number): number => {
    if (wait.next === null) return wait.left
    return now - wait.next > MISSED ? firstWait(ambience, wait) : Math.max(0, wait.next - now)
  }

  const standStill = (ambience: string, wait: Wait, now: number): void => {
    wait.left = toGo(ambience, wait, now)
    wait.next = null
  }

  return {
    set(name, now) {
      if (name === on) return
      if (on !== null) for (const wait of waits.get(on) ?? []) standStill(on, wait, now)
      on = name
    },
    beds(dials) {
      const beds = (on === null ? undefined : bank[on])?.beds ?? {}
      const turned = (dial: string): number => (Object.hasOwn(dials, dial) ? dials[dial] ** 2 : 0)
      return Object.fromEntries(
        Object.entries(beds).map(([name, { level = 0, dial }]) => [
          name,
          10 ** (level / 20) * (dial === undefined ? 1 : turned(dial)),
        ]),
      )
    },
    step(now, dials) {
      const happenings: Happening[] = []
      if (on === null) return happenings
      for (const wait of waits.get(on) ?? []) {
        const { sound, moment } = wait
        if (!wanted(moment.when, dials)) {
          standStill(on, wait, now)
          continue
        }
        // One that is late comes now, and the next is counted from there.
        let next = now + toGo(on, wait, now)
        while (next <= now + AHEAD) {
          const [least, most] = moment.every
          const { level = 0 } = moment
          happenings.push({ sound, at: next, level, id: `${on} ${sound} ${wait.drawn}` })
          next += least + draw(on, wait) * (most - least)
        }
        wait.next = next
      }
      return happenings
    },
    reset: begin,
  }
}
