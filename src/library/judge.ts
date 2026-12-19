// What is believed of a sound, out of what several sources say of it. A person
// knows best, then a model that was asked, then the file's own words, then its
// name, then the measurements, and what another source said is kept beside
// what was believed. Nothing is thrown away to get there, so judging again with
// a correction or a better ear gives the new answer from the same evidence.
//
// The order is not blind. A source that only guesses gives way to a later one
// that is sure, and what the length or the pitch can check is checked: files
// and names are often wrong about exactly those two.

import { keyName, noteName, pitchClassName } from './entry'
import {
  CLEARLY,
  type Evidence,
  groupOf,
  GUESS,
  isHardly,
  isTold,
  settle,
  told,
} from './judge-claims'
import { familyOf, kindNamed, sameFamily, strokeOf } from './judge-family'
import { doubled, timeOf } from './judge-time'
import { keyOf, noteOf, offClass, type Root, rootsOf, SAME_NOTE } from './judge-tone'
import { signature } from './keys'
import {
  type Correction,
  type Fact,
  type FactSource,
  type LibraryInstrument,
  type LibrarySound,
  type SoundFamily,
} from './types'
import { wholeBeats } from './whole-beats'

export { type Evidence } from './judge-claims'

// --- What cannot be true -----------------------------------------------------------------------

/** How long one hit of a drum lasts at the most, in seconds, its room with it. */
const LONGEST: Readonly<Partial<Record<SoundFamily, number>>> = {
  kick: 5,
  snare: 5,
  clap: 5,
  rim: 4,
  hat: 5,
  shaker: 4,
  tom: 8,
  percussion: 12,
  stab: 12,
  cymbal: 25,
}

const SAYS: Readonly<Record<FactSource, string>> = {
  person: 'A person says',
  model: 'A model says',
  file: 'The file says',
  name: 'Its name says',
  sound: 'The measuring says',
}

const written = (number: number): string => String(Math.round(number * 10) / 10)

/** From here on a sound has more of a tone than of noise. */
const TONE = 0.6

const SAY_BEATS = 'say how many beats it holds where it rings on after the last of them'
const SAY_NO_LOOP =
  'say that it is no loop where each of them is to be played by itself, and cut it there'

/** Whether the beats of a loop are no bars at a tempo that a person or a model gave, and nobody counted them. */
function isOddOf(
  { header: { facts }, corrections }: Evidence,
  tempo: Fact<number>,
  { value }: Fact<number>,
): boolean {
  const isCounted = told(corrections, 'beats').length > 0
  const bar = facts.meter?.[0] ?? 4
  return isTold(tempo.from) && !isCounted && value % bar !== 0 && 6 % value !== 0
}

/** From so far apart on, in seconds, and so many of them, single sounds are no phrase. */
const APART = { seconds: 1.5, sounds: 4 }
/** And they lie as evenly as this, as a part of what is between two of them. */
const EVENLY = 0.15

/** How far apart the single sounds lie that a file is taken for a loop of by nothing but how it was heard, or null. */
function singleApart({ heard }: Evidence, loop: Fact<boolean>): number | null {
  const { onsetsSec, tonal } = heard
  if (!loop.value || loop.from !== 'sound' || onsetsSec.length < APART.sounds) return null
  const between = onsetsSec.slice(1).map((at, i) => at - onsetsSec[i])
  const usual = between.reduce((sum, each) => sum + each, 0) / between.length
  const isEven = between.every((each) => Math.abs(each - usual) <= EVENLY * usual)
  return isEven && usual >= APART.seconds && tonal >= TONE ? usual : null
}

function doubtsOf(evidence: Evidence, roots: readonly Root[], found: Believed): string[] {
  const { heard, named, header, corrections } = evidence
  const { family, loop, tempo, beats } = found
  const { seconds, pitch, key } = heard
  const doubts: string[] = []
  if (heard.silent) doubts.push('It is silent: nothing in it is loud enough to hear.')

  // Also of what it is not taken for any more, since it lasts too long for that.
  const said = strokeOf(evidence, loop.value) ?? family
  const longest = LONGEST[said.value]
  if (longest !== undefined && seconds > longest && !loop.value && !isTold(said.from)) {
    doubts.push(
      `${SAYS[said.from]} ${said.value}, and it lasts ${written(seconds)} seconds. ` +
        `One ${said.value} is over within ${longest}: it may be a loop, or several in one file.`,
    )
  }

  const bpm = tempo?.value ?? header.facts.tempo
  const isKnown = isTold(loop.from) || (tempo !== null && isTold(tempo.from))
  if (!loop.value && !isKnown && bpm !== undefined && groupOf(family.value) !== 'effects') {
    const whole = wholeBeats(seconds, bpm)
    const bar = header.facts.meter?.[0] ?? 4
    if (whole !== null && whole % bar === 0) {
      const bars = whole / bar
      doubts.push(
        `${SAYS[loop.from]} one-shot, and at the ${written(bpm)} BPM ${tempo ? 'in its name' : 'in the file'} ` +
          `it is ${bars} ${bars === 1 ? 'bar' : 'bars'} long to the beat, as a loop would be.`,
      )
    }
  }
  const other = tempo?.also && doubled(tempo.also.value, tempo.value)
  if (tempo && loop.value && !other && (!beats || isOddOf(evidence, tempo, beats))) {
    const what = isTold(tempo.from) ? `: ${SAY_BEATS}` : ''
    doubts.push(
      `${SAYS[tempo.from]} ${written(tempo.value)} BPM, and at that it holds ` +
        `${written((seconds * tempo.value) / 60)} beats, which is no whole number of bars${what}.`,
    )
  }
  const apart = singleApart(evidence, loop)
  if (apart !== null) {
    doubts.push(
      `It goes round by its length alone, and is ${heard.onsetsSec.length} single sounds ` +
        `about ${written(apart)} seconds apart: ${SAY_NO_LOOP}.`,
    )
  }

  if (pitch && pitch.sure >= CLEARLY && told(corrections, 'note').length === 0) {
    for (const { pitchClass, from } of roots) {
      if (Math.abs(offClass(pitch.value, pitchClass)) <= SAME_NOTE) continue
      doubts.push(
        `${SAYS[from]} ${pitchClassName(pitchClass)}, and the note heard is ${noteName(pitch.value)}.`,
      )
    }
  }
  const isDrums = groupOf(family.value) === 'drums'
  if (key && key.sure >= CLEARLY && !isDrums && told(corrections, 'key').length === 0) {
    for (const [from, spoken] of [
      ['file', header.facts.key],
      ['name', named.key?.value],
    ] as const) {
      if (!spoken || signature(spoken) === signature(key.value)) continue
      doubts.push(
        `${SAYS[from]} ${keyName(spoken)}, and what was heard is in ${keyName(key.value)}.`,
      )
    }
  }
  return doubts
}

type Believed = Pick<
  LibrarySound,
  'family' | 'loop' | 'tempo' | 'beats' | 'note' | 'key' | 'keyRoot'
>

/** What is believed of a sound, by the order and the checks at the top of this file. */
export function judge(evidence: Evidence): LibrarySound {
  const { id, header, heard, named, name, places, corrections } = evidence
  // What a name means hangs on whether the sound goes round, and a little of that on what it is.
  const spoken = named.loop && named.loop.sure >= GUESS ? named.loop : heard.loop
  const likely = strokeOf(evidence, spoken.value) ?? familyOf(evidence, spoken.value)
  const { loop, tempo, beats } = timeOf(evidence, likely.value)
  const family = familyOf(evidence, loop.value)
  const roots = rootsOf(evidence)
  const note = noteOf(evidence, roots, loop.value)
  const { group } = kindNamed(evidence, loop.value)
  const keyed = keyOf(evidence, roots, {
    family: family.value,
    group:
      family.value === 'unknown' || isHardly(family)
        ? (group ?? groupOf('unknown'))
        : groupOf(family.value),
    loop: loop.value,
    isInTime: tempo !== null,
  })
  const believed: Believed = { family, loop, note, ...keyed, tempo, beats }

  const { loop: sustain, kinds, texts = [] } = header.facts
  // The texts of a loop that was filed are words from lists. Any other is a title or a sentence.
  const filed = kinds ? texts.map((text) => text.toLowerCase()) : []
  const isSynthLoop = loop.value && family.value === 'synth'
  const held = sustain && sustain.startFrame < sustain.endFrame && sustain.endFrame <= header.frames
  return {
    type: 'sound',
    id,
    name: told(corrections, 'name').at(0)?.value ?? name,
    ...believed,
    heard,
    format: header.format,
    bits: header.bits,
    ...(held && { sustain }),
    tags: tagsOf([...named.tags, ...(isSynthLoop ? named.goingTags : []), ...filed], corrections),
    doubts: doubtsOf(evidence, roots, believed),
    places,
  }
}

/** The words of its names with the tags a model put on and took off, and after it a person. */
function tagsOf(tags: readonly string[], corrections: readonly Correction[]): string[] {
  const all = new Set(tags)
  for (const by of ['model', 'person'] as const) {
    for (const each of corrections) {
      if (each.by !== by) continue
      for (const tag of each.tag ?? []) all.add(tag.toLowerCase())
      for (const tag of each.untag ?? []) all.delete(tag.toLowerCase())
    }
  }
  return [...all]
}

/** An instrument with what was said of it: a name, a family and tags. Its notes are its recordings'. */
export function judgeInstrument(
  instrument: LibraryInstrument,
  corrections: readonly Correction[],
): LibraryInstrument {
  if (corrections.length === 0) return instrument
  const { value, from, sure } = instrument.family
  const families = [...told(corrections, 'family'), { value, from, sure }]
  return {
    ...instrument,
    name: told(corrections, 'name').at(0)?.value ?? instrument.name,
    family: settle(families, sameFamily) ?? instrument.family,
    tags: tagsOf(instrument.tags, corrections),
  }
}
