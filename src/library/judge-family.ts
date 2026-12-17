// What a sound is, out of what its file was filed under, what its name says and
// what was heard in it. Figures tell a hit from a groove and hardly ever what it
// is that plays, so the ear chooses where the words leave something open, and
// speaks against them only where nothing but drums can be meant.

import { type Claim, type Evidence, groupOf, settle, surer, told } from './judge-claims'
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

/** The family that a music program files a loop under. Several drums together are a beat. */
function filedFamily({ kinds = [] }: FileFacts): Claim<SoundFamily>[] {
  for (const kind of kinds) {
    const { families, group } = readWords(kind)
    const family = families.find(isOfOne)?.family ?? (group === 'drums' ? 'beat' : undefined)
    if (family) return [{ value: family, from: 'file', sure: FILED }]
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
/** And of one with a note or a key in it. Of the loops that were heard so one in ten was a beat. */
const TUNED_BEAT = 0.2
/** What is only likely because nothing else is known. */
const LIKELY = 0.4
/** What a word for its group adds to the family that was heard. */
const BORNE_OUT = 0.5

/** What was heard, as far as the words leave it open: one of the things in its folder, or one of their group. */
function heardFamily(
  { family, pitch, key }: HeardSound,
  { family: named, group, among, mayBeBeat }: NamedKind,
): Claim<SoundFamily>[] {
  const { value } = family
  // An effect ticks in time as well, and what is called one is no beat for that.
  if (value === 'beat' && named && groupOf(named.value) === 'effects' && !mayBeBeat) return []
  const most = value !== 'beat' ? 1 : pitch || key ? TUNED_BEAT : BEAT
  const sure = Math.min(family.sure, most)
  const isBeatOfThem = value === 'beat' && group === 'drums'
  if (among.length > 0 && !among.includes(value) && !isBeatOfThem) {
    // The first that its own name lists is believed without that.
    return named ? [] : [{ value: among[0], from: 'name', sure: LIKELY }]
  }
  // "Unknown" is no word against anything.
  if (value === 'unknown' || (group && groupOf(value) !== group)) return []
  const isBorneOut = group !== null || among.length > 0
  return [{ value, from: 'sound', sure: isBorneOut ? surer(sure, BORNE_OUT) : sure }]
}

/** With more of its sound than this under 150 Hz, a bass drum plays in it. */
const LOW = 0.3

/** A loop is a whole beat where its name leaves that open, it is heard as one and a bass drum plays in it. */
const wholeBeat = ({ shares, family }: HeardSound, kind: NamedKind): Claim<SoundFamily>[] =>
  kind.mayBeBeat && family.value === 'beat' && shares[0] > LOW
    ? [{ value: 'beat', from: 'sound', sure: 0.7 }]
    : []

// --- All together --------------------------------------------------------------------------------------

/** What a name says of each of several that it lists, but for the first. */
const LISTED = 0.5

/** What its path says of a sound that goes round, or of one that does not. */
export function kindNamed({ named, heard }: Evidence, isRound: boolean): NamedKind {
  if (isRound) return named.round
  const { family } = named.once
  // One stroke out of a groove is one of its drums, and the ear says which if it can.
  const isStroke = family?.value === 'beat' && heard.onsetsSec.length < 2
  return isStroke
    ? { family: { value: 'beat', sure: LIKELY }, group: 'drums', among: [] }
    : named.once
}

/** The family that is believed of a sound that goes round, or of one that does not. */
export function familyOf(evidence: Evidence, isRound: boolean): Fact<SoundFamily> {
  const { header, heard, corrections } = evidence
  const kind = kindNamed(evidence, isRound)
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
  const ear = heardFamily(heard, kind)
  const claims: Claim<SoundFamily>[] = [
    ...told(corrections, 'family'),
    ...guesses,
    ...(isRound ? wholeBeat(heard, kind) : []),
    ...[...filedFamily(header.facts), ...called, ...(listed.length > 0 ? ear : [])].sort(
      (a, b) => b.sure - a.sure,
    ),
    ...(listed.length > 0 ? others : ear),
  ]
  return settle(claims, sameFamily) ?? { value: 'unknown', from: 'sound', sure: 0 }
}
