// Which notes of an instrument go round in their recordings, so that they last
// for as long as a piece holds them. A bow, a breath or a voice was held, and its
// new recordings are looked at for a stretch to go round in. What is struck is
// left alone, and so is what nobody can tell of by its name, unless a call asks
// for it. What was in the instrument before stays as it was.

import { type PlanarAudio } from '../../core/render/encode'
import { noteFrequency } from '../../dsp/note-frequency'
import { assembled, type Beside, type PlacedKey } from '../../library/instruments/assembled'
import { type Measured, noteIn } from '../../library/instruments/even'
import { type Loop, type OwnInstrument, type Take } from '../../library/instruments/own'
import { type HeldPart } from '../../library/instruments/round'
import { treated } from '../../library/instruments/treated'
import { counted } from '../say'
import { type ToolHost } from './host'
import { type ToolLibrary } from './library'
import { sideBySide } from './make-sound'
import { type ToolRun } from './tool'

/** The two halves of a work of which one comes after the other, for whoever is told how far it is. */
export function halvesOf({ onProgress, ...run }: Required<ToolRun>): readonly Required<ToolRun>[] {
  return [0, 1 / 2].map((before) => ({
    ...run,
    onProgress: (done, said) => onProgress(before + done / 2, said),
  }))
}

/** Where the recordings are read, and who looks at them. */
interface Finding extends Pick<ToolHost, 'workers'> {
  readonly library: Pick<ToolLibrary, 'audio'>
}

/** The part of a recording that is looked at, in its frames. */
interface Held extends Pick<Take, 'turned'> {
  readonly from: number
  readonly to: number
  readonly hz?: number
}

/**
 * The instrument that some keys make once each of its held notes has the stretch
 * that it goes round in. `loop` is what a call or its file says for all of them:
 * true looks at each that has none, and with false none of them goes round. A
 * key that says it for itself is heard first.
 */
export async function assembledInRounds(
  keys: readonly PlacedKey[],
  { goesOn = false, ...said }: Beside,
  loop: boolean | undefined,
  { library, workers }: Finding,
  { signal, onProgress }: Required<ToolRun>,
): Promise<OwnInstrument> {
  const isLookedAt = ({ take, stays, wasIn, stroke }: Measured): boolean =>
    stroke?.silent === false &&
    typeof take.loop !== 'object' &&
    (take.loop ?? loop ?? (goesOn && !stays && !wasIn))
  // Several keys can have one and the same.
  const those = new Map<string, Map<string, Held>>()
  for (const one of keys.flatMap(({ drum, takes }) => (drum === undefined ? takes : []))) {
    if (!isLookedAt(one)) continue
    const { sound } = one.take
    those.set(sound, (those.get(sound) ?? new Map<string, Held>()).set(partOf(one), heldIn(one)))
  }
  const sounds = [...those]
  const count = sounds.reduce((sum, [, held]) => sum + held.size, 0)
  const found = new Map<string, Loop | undefined>()
  await sideBySide(sounds.length, workers.width, signal, async (index, ended) => {
    const [sound, parts] = sounds[index]
    const audio = await library.audio(sound)
    const held = [...parts]
    await sideBySide(held.length, workers.width, ended, async (at, over) => {
      const [part, its] = held[at]
      const round = await workers.run('round', cutOut(audio, its), { signal: over })
      found.set(part, round && movedOn(round, its.from))
      onProgress(found.size / count, `${found.size} of ${counted(count, 'held note')} looked at`)
    })
  })
  /** What a take goes round in. One that was asked to and found nothing says nothing. */
  const loopOf = (one: Measured): Take['loop'] => {
    const { loop: own } = one.take
    // Said for all of them it need not be said for each.
    if (loop === false && own !== true) return undefined
    if (own === false) return false
    return found.get(partOf(one)) ?? (own === true ? undefined : own)
  }
  const round = keys.map((own) => ({
    ...own,
    takes: own.takes.map((one) => ({ ...one, take: goingRound(one.take, loopOf(one)) })),
  }))
  // Where one goes round, all of them are let go when their key is.
  const goes = round.some(({ takes }) => takes.some(({ take }) => typeof take.loop === 'object'))
  const instrument = assembled(round, { ...said, isHeld: goes || said.isHeld })
  return { ...instrument, ...(loop === false && { loop }) }
}

/** A take that goes round there and nowhere else. One that ends says nothing of it. */
const goingRound = ({ loop: _, ...take }: Take, loop: Take['loop']): Take => ({
  ...take,
  ...(loop !== undefined && { loop }),
})

const partOf = ({ take, stroke }: Measured): string =>
  [take.sound, stroke?.from, stroke?.to, stroke?.turned].join(' ')

/** What of a take can go round: up to where it was let go, or where its end is faded. */
function heldIn(one: Measured): Held {
  const { from = 0, to = 0, fade = 0, turned, letGo } = one.stroke ?? {}
  const note = noteIn(one)
  return {
    ...{ from, to: Math.min(letGo?.at ?? to, to - fade), turned },
    ...(note !== undefined && { hz: noteFrequency(note) }),
  }
}

/** A part of a recording as it is played, with samples of its own: a thread is sent all that lies behind them. */
function cutOut(
  { channels, sampleRate }: PlanarAudio,
  { from, to, turned, hz }: Held,
): PlanarAudio & HeldPart {
  const own = channels.map((channel) => channel.slice(from, to))
  return { channels: treated(own, sampleRate, { turned }), sampleRate, from: 0, to: to - from, hz }
}

const movedOn = ({ start, end, fadeSec }: Loop, by: number): Loop => ({
  ...{ start: start + by, end: end + by, fadeSec },
})
