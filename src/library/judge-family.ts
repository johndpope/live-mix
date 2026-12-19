// What a sound is, out of what its file was filed under, what its name says and
// what was heard in it. Figures tell a hit from a groove and hardly ever what it
// is that plays, so the ear chooses where the words leave something open, and
// speaks against them only where nothing but drums can be meant.

import { NOISY } from './hear/family'
import { type Claim, type Evidence, groupOf, isTold, settle, surer, told } from './judge-claims'
import { STROKES } from './name-family'
import { type NamedKind, readWords } from './names'
import { type Fact, type FileFacts, type HeardSound, type SoundFamily } from './types'

/** Whether two families are the same (1), are of one group (0) or of two (-1). */
export const sameFamily = (a: SoundFamily, b: SoundFamily): number =>
  a === b ? 1 : groupOf(a) === groupOf(b) ? 0 : -1

// --- What the file says ----------------------------------------------------------------------------

/** A kit is an instrument, and no single recording is one. */
const isOfOne = ({ family }: { readonly family: SoundFamily }): boolean => family !== 'kit'

/** Whoever filed a loop chose its kind from a list. Only a word of its own name that can be nothing else is surer. */
const FILED = 0.88
/**
 * What is sung is filed under what plays there as well, so then a word for a chant or a shout is
 * surer, but for a name that says both: `Lantern Shout Synth`.
 */
const FILED_WITH_VOICE = 0.75

/** The family that a music program files a loop under. Several drums together are a beat. */
function filedFamily(
  { kinds = [] }: FileFacts,
  { family: named }: NamedKind,
  name: string,
): Claim<SoundFamily>[] {
  const isSung = named !== null && groupOf(named.value) === 'voice'
  const said = readWords(name).families
  for (const kind of kinds) {
    const { families, group } = readWords(kind)
    const family = families.find(isOfOne)?.family ?? (group === 'drums' ? 'beat' : undefined)
    if (!family) continue
    const isSaid = said.some((one) => one.family === family)
    const sure = isSung && !isSaid && groupOf(family) === 'tuned' ? FILED_WITH_VOICE : FILED
    return [{ value: family, from: 'file', sure }]
  }
  return []
}

// --- What was heard ----------------------------------------------------------------------------------

/**
 * How sure the ear can be of a beat. Whatever is played again and again in time
 * is heard as one, and of the loops that it was tried on about half were none,
 * but a shaker, a bass or a guitar.
 */
const BEAT = 0.55
/**
 * The share of a sound over 5 kHz from which it is metal, such as a cymbal, where neither a note nor
 * a key was heard in it: that rings and has no tone.
 */
const METAL = 0.6
/**
 * Whether a sound has a tone: more of that than of noise, or a note or a key. Music has one, and so
 * have drums that ring.
 */
const hasTone = ({ tonal, pitch, key, shares }: HeardSound): boolean =>
  (tonal >= NOISY && shares[3] < METAL) || pitch !== null || key !== null
/**
 * Whether a sound with a tone is in a key as well, by its file, its path or the ear, as a mix of all
 * that plays is, and a hook. Of the real loops in a key that were heard as a beat one in eight was that.
 */
const isMusic = ({ header: { facts }, heard, named }: Evidence): boolean =>
  hasTone(heard) && (facts.key ?? named.key ?? named.kit ?? heard.key ?? heard.pitch) !== null
/** What is only likely because nothing else is known. */
const LIKELY = 0.4
/** What a word for its group adds to the family that was heard. */
const BORNE_OUT = 0.5

/** Whether a kind is one of drums, or drums and not which. */
const isOfDrums = ({ family, group }: NamedKind): boolean =>
  (family ? groupOf(family.value) : group) === 'drums'

/** What was heard, as far as the words leave it open: one of the things in its folder, or one of their group. */
function heardFamily(evidence: Evidence, kind: NamedKind): Claim<SoundFamily>[] {
  const { heard } = evidence
  const { family: named, group, among, mayBeBeat } = kind
  const { value, sure: heardSure } = heard.family
  // An effect ticks in time as well, and what is called one is no beat for that.
  if (value === 'beat' && named && groupOf(named.value) === 'effects' && !mayBeBeat) return []
  const sure = value === 'beat' ? Math.min(heardSure, BEAT) : heardSure
  const isBeatOfThem = value === 'beat' && group === 'drums'
  if (among.length > 0 && !among.includes(value) && !isBeatOfThem) {
    // The first that its own name lists is believed without that.
    return named ? [] : [{ value: among[0], from: 'name', sure: LIKELY }]
  }
  // Whatever is played in time is heard as a beat, and music is none.
  if (value === 'beat' && !isOfDrums(kind) && isMusic(evidence)) return []
  // "Unknown" is no word against anything.
  if (value === 'unknown' || (group && groupOf(value) !== group)) return []
  const isBorneOut = group !== null || among.length > 0
  return [{ value, from: 'sound', sure: isBorneOut ? surer(sure, BORNE_OUT) : sure }]
}

/** With more of its sound than this under 150 Hz, a bass drum plays in it. */
const LOW = 0.3

/** A loop is a whole beat where its name leaves that open, it is heard as one and a bass drum plays in it. */
const wholeBeat = (evidence: Evidence, kind: NamedKind): Claim<SoundFamily>[] =>
  kind.mayBeBeat &&
  evidence.heard.family.value === 'beat' &&
  evidence.heard.shares[0] > LOW &&
  (isOfDrums(kind) || !isMusic(evidence))
    ? [{ value: 'beat', from: 'sound', sure: 0.7 }]
    : []

// --- All together --------------------------------------------------------------------------------------

/** What a name says of each of several that it lists, but for the first. */
const LISTED = 0.5

/** What rises, falls or sweeps takes a bar for it, of four beats but for what a cut takes off. A note that swells is over sooner. */
const A_BAR = 3.95
/** The tempo of one whose name says none. */
const USUAL = 120

/** Whether the sound is what its name says first of it, and not what it is `otherwise`. */
function isBorneOut({ named, heard }: Evidence, kind: NamedKind, otherwise: NamedKind): boolean {
  const isLong = (heard.seconds * (named.tempo?.value ?? USUAL)) / 60 >= A_BAR
  switch (otherwise.family?.value) {
    // An instrument that rises, and does so for most of the time that it sounds.
    case 'riser':
      return !(isLong && heard.family.value === 'riser')
    // An instrument in the title of a place.
    case 'ambience':
      return hasTone(heard)
    // A "top" among drums is of them, whatever tone it has.
    default:
      return isOfDrums(kind) ? !hasTone(heard) || isOfDrums(otherwise) : isLong
  }
}

/** What its path says of a sound that goes round, or of one that does not, as far as the sound bears it out. */
export function kindNamed(evidence: Evidence, isRound: boolean): NamedKind {
  const { named, heard } = evidence
  const kind = isRound ? named.round : named.once
  const { otherwise } = kind
  if (otherwise && !isBorneOut(evidence, kind, otherwise)) return otherwise
  if (isRound) return kind
  const { family } = kind
  // One stroke out of a groove is one of its drums, and the ear says which if it can.
  const isStroke = family?.value === 'beat' && heard.onsetsSec.length < 2
  return isStroke ? { family: { value: 'beat', sure: LIKELY }, group: 'drums', among: [] } : kind
}

/** No single stroke of a drum lasts longer than this, in seconds, nor does a stab, the room it rings in with it. */
const LONGEST_STROKE = 10
/** So many strokes in a row are a beat, and fewer that ring so long are a blow. */
const ROW = 4

/**
 * The stroke that a sound would be taken for which lasts longer than any does and does not go
 * round, or null. What a person or a model said of it stands.
 */
export function strokeOf(evidence: Evidence, isRound: boolean): Fact<SoundFamily> | null {
  if (isRound || evidence.heard.seconds <= LONGEST_STROKE) return null
  const found = believedOf(evidence, kindNamed(evidence, false), false)
  return STROKES.includes(found.value) && !isTold(found.from) ? found : null
}

/** What such a sound is by the other words of its path, or else by how often it is struck. */
function lastingOf(evidence: Evidence, stroke: Fact<SoundFamily>): Fact<SoundFamily> {
  const { named, heard } = evidence
  const kind = named.lasting ?? { family: null, group: null, among: [] }
  // The ear says no more than that it is struck.
  const isStroke = STROKES.includes(heard.family.value)
  const unheard = { ...heard, family: { value: 'unknown', sure: 0 } } as const
  const found = believedOf(isStroke ? { ...evidence, heard: unheard } : evidence, kind, false)
  const { value, from, sure } = stroke
  const struck = heard.onsetsSec.length >= ROW ? 'beat' : 'impact'
  const isKnown = found.value !== 'unknown' && !STROKES.includes(found.value)
  const isDrum = kind.group === 'drums'
  return {
    ...(isKnown || !isDrum ? found : { value: struck, from: 'name', sure: LIKELY }),
    ...(!isKnown && !isDrum && { value: 'unknown', from: 'sound', sure: 0 }),
    also: { value, from, sure },
  }
}

/** The family that is believed of a sound that goes round, or of one that does not. */
export function familyOf(evidence: Evidence, isRound: boolean): Fact<SoundFamily> {
  const stroke = strokeOf(evidence, isRound)
  if (stroke) return lastingOf(evidence, stroke)
  return believedOf(evidence, kindNamed(evidence, isRound), isRound)
}

function believedOf(evidence: Evidence, kind: NamedKind, isRound: boolean): Fact<SoundFamily> {
  const { header, corrections } = evidence
  // A title or a comment is written once and copied along, so it is a guess. Beside a kind
  // there are other words: an ensemble can be of drums, and a style be called after them.
  const texts = header.facts.kinds ? [] : (header.facts.texts ?? [])
  const guesses = texts.flatMap((text): Claim<SoundFamily>[] => {
    const found = readWords(text).families.find(isOfOne)
    return found ? [{ value: found.family, from: 'file', sure: 0.45 * found.weight }] : []
  })
  const called = kind.family ? [{ ...kind.family, from: 'name' as const }] : []
  // Of "Snares & Claps" it is the one that it sounds like, or the first, and may be the other.
  const listed = kind.family ? kind.among : []
  const others = listed.slice(1).map((value) => ({ value, from: 'name' as const, sure: LISTED }))
  const ear = heardFamily(evidence, kind)
  const claims: Claim<SoundFamily>[] = [
    ...told(corrections, 'family'),
    ...guesses,
    ...(isRound ? wholeBeat(evidence, kind) : []),
    ...[
      ...filedFamily(header.facts, kind, evidence.name),
      ...called,
      ...(listed.length > 0 ? ear : []),
    ].sort((a, b) => b.sure - a.sure),
    ...(listed.length > 0 ? others : ear),
  ]
  return settle(claims, sameFamily) ?? { value: 'unknown', from: 'sound', sure: 0 }
}
