// What a sound most likely is, told from its figures alone.
//
// A bass drum, a hat or a groove has figures that hardly anything else has.
// Most other sounds have not: a held tone in the middle of the keys is an
// organ, a flute or a voice by things that no figure here holds. So each rule
// below says how sure it is, which is about how often it was right on some
// sixteen hundred rendered sounds, and one that is wrong half the time says
// less than half. A name or a person is believed over it.

import { type Heard, type HeardSound, type SoundFamily } from '../types'

/** All that is heard of a sound but its family. */
export type Figures = Omit<HeardSound, 'family'>

/** With less tone in it than this, what is struck is a drum or noise. */
export const NOISY = 0.5
/** What is struck is at its full level this soon, in seconds. */
const STRUCK_SEC = 0.04
/** A bass plays under this note, the C under the middle one. */
const BASS_NOTE = 48
/** As many hits as this are several drums, or one again and again. */
const SEVERAL_HITS = 4

const is = (value: SoundFamily, sure: number): Heard<SoundFamily> => ({ value, sure })

/** The family of a sound with these figures. */
export function familyOf(heard: Figures): Heard<SoundFamily> {
  if (heard.loop.value || heard.onsetsSec.length >= SEVERAL_HITS) return ofMany(heard)
  const length = heard.attackSec + heard.tailSec
  if (length > 0.6 && heard.attackSec > 0.65 * length) {
    // Most of it is the way up, and it stops at the top.
    return is('riser', heard.tonal < NOISY ? 0.7 : 0.25)
  }
  if (heard.attackSec > STRUCK_SEC) return ofSwell(heard, length)
  return heard.tonal < NOISY ? ofNoisyHit(heard, length) : ofToneHit(heard, length)
}

/** What goes round, or is hit again and again. */
function ofMany({
  loop,
  tempo,
  onsetsSec,
  pitch,
  key,
  tonal,
  shares,
}: Figures): Heard<SoundFamily> {
  const several = onsetsSec.length >= SEVERAL_HITS
  if (onsetsSec.length > 1 && !pitch && !key) {
    if (tempo) return is('beat', 0.9)
    // Drops of rain and steps are hits too, and keep no time.
    return loop.value ? is('ambience', 0.4) : is('texture', 0.3)
  }
  // Drums with a ring to them, or one bass drum by itself.
  if (tempo && several && (tonal < 0.9 || shares[0] > 0.8)) return is('beat', 0.7)
  if (pitch && pitch.value < BASS_NOTE && shares[0] > 0.5) return is('bass', 0.35)
  if (pitch || key) return several ? is('synth', 0.4) : is('pad', 0.45)
  return tonal < NOISY ? is('noise', 0.4) : is('texture', 0.3)
}

/** What takes its time to come to its full level. */
function ofSwell({ attackSec, tonal, pitch, key }: Figures, length: number): Heard<SoundFamily> {
  if (tonal < 0.2) return length > 0.4 ? is('whoosh', 0.4) : is('shaker', 0.3)
  if (tonal < NOISY) return is('effect', 0.2)
  if (key && attackSec < 0.15) return is('stab', 0.45)
  return is('pad', pitch && pitch.value < BASS_NOTE ? 0.2 : 0.3)
}

/** Noise that is there at once and dies away. */
function ofNoisyHit(heard: Figures, length: number): Heard<SoundFamily> {
  const hz = heard.brightnessHz ?? 0
  if (heard.shares[0] > 0.5) return length > 1.5 ? is('impact', 0.35) : is('kick', 0.3)
  if (hz > 4500) return length > 0.7 ? is('cymbal', 0.45) : is('hat', 0.5)
  // Several hands never fall at the same moment, so a clap comes to its level in a few steps.
  if (hz > 900 && hz < 2200 && heard.attackSec > 0.01) return is('clap', 0.6)
  if (length > 2) return is('fall', 0.3)
  if (length < 0.08) return is('rim', 0.25)
  return hz > 900 ? is('snare', 0.5) : is('percussion', 0.2)
}

/** A tone, or several, that is there at once and dies away or is let go. */
function ofToneHit(
  { brightnessHz, shares, pitch, key }: Figures,
  length: number,
): Heard<SoundFamily> {
  const hz = brightnessHz ?? 0
  if (shares[0] > 0.6 && hz < 200) {
    // A short low note is as low and as short as a bass drum. There are more bass drums.
    if (length < 0.6) return is('kick', 0.45)
    return pitch || length < 1.5 ? is('bass', pitch ? 0.6 : 0.3) : is('impact', 0.25)
  }
  if (hz > 2700) return length > 0.7 ? is('cymbal', 0.45) : is('hat', 0.5)
  if (length < 0.08) return is('rim', 0.25)
  if (length < 0.5 && hz < 270) return is('tom', 0.4)
  if (pitch && pitch.value < BASS_NOTE) return is('bass', 0.3)
  if (length < 0.4) return is('percussion', 0.4)
  if (key) return is('stab', 0.5)
  return pitch && pitch.value > 72 ? is('bell', 0.4) : is('pluck', 0.25)
}
