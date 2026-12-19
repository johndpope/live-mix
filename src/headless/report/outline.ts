// What a piece comes to before any of it is made into sound: its sections in
// time, what each part plays in them, and what its notes show. It takes a
// moment where a render takes a while, so a piece can be looked at first.

import { keyName } from '../music'
import { timelineOf } from '../piece/clock'
import { type PartSound, type Piece } from '../piece/format'
import { levelInGroup } from '../piece/levels'
import { perform, type PlayedPart } from '../piece/perform'
import { asItComes } from '../piece/sounds'
import { type Timeline } from '../piece/timeline'
import { bareIn } from './bare'
import { groovesIn, lockedIn, roundIn } from './groove'
import { handsIn } from './hands'
import { type Found, withSections } from './moments'
import { countNotes, notesPerBar, playsIn, strangeNotes } from './notes'
import { offKeyAsWritten } from './off-key-drums'
import { throughOf } from './on-mix'
import { whereUp } from './pedals'
import { samenessIn, slipsIn } from './remarks'
import { rounded } from './say'
import { toldIn, type ToldOfTones, UNTOLD } from './told'
import {
  type PartOutline,
  type PieceOutline,
  type Problem,
  type Remark,
  type Report,
  REPORT_FORMAT,
} from './types'

/** A piece as it stands on paper. */
export interface Outline {
  readonly title: string
  readonly seconds: number
  readonly piece: PieceOutline
  readonly remarks: readonly Remark[]
}

/** What is told of a piece by its tones, and what of that is worth a look and no more. */
interface OfTones {
  readonly told: ToldOfTones
  readonly remarks: readonly Remark[]
}

/** What a piece comes to, with nothing rendered. Of the notes that its tones tell of it says nothing. */
export const outlinePiece = (piece: Piece, tones?: OfTones): Outline =>
  outlined(piece, tones, ({ its }) => its)

/** The same with where each thing is heard, to hold it against what was said of a version that was made. */
export const outlineWithPlaces = (piece: Piece, tones: OfTones): Outline =>
  outlined(piece, tones, withSections)

function outlined(
  piece: Piece,
  tones: OfTones | undefined,
  told: (found: Found<Remark>, timeline: Timeline) => Remark,
): Outline {
  const timeline = timelineOf(piece)
  const parts = perform(piece, timeline).filter(({ notes, held }) => notes.length + held.length > 0)
  const outline = outlineOf(piece, timeline, parts)
  return {
    ...{ title: piece.title, seconds: rounded(timeline.seconds, 3), piece: outline },
    remarks: [
      ...[
        ...slipsIn(parts, timeline, tones ? toldIn(tones.told) : UNTOLD),
        ...offKeyAsWritten(parts, timeline, ({ part }) => levelInGroup(part, piece.groups)),
        ...groovesIn(parts, timeline),
        ...bareIn(parts, timeline),
        ...handsIn(parts, lockedIn(parts, timeline, outline)),
        ...samenessIn(parts, timeline, outline),
      ].map((each) => told(each, timeline)),
      ...(tones?.remarks ?? []),
    ],
  }
}

/**
 * The report on a piece that is not made yet: what its outline says and what is
 * wrong with its notes, and nothing where a report has what was measured. What a
 * person said of one that was made can be held against that.
 */
export function unmeasured(
  { title, seconds, piece, remarks }: Outline,
  problems: readonly Problem[],
): Report {
  const loudness = null
  return {
    ...{ format: REPORT_FORMAT, title, problems, remarks },
    whole: {
      ...{ seconds, sampleRate: 0, channels: 0, loudness, loudest: null, peak: null },
      ...{ range: null, width: null, balance: [], silence: [0, 0] },
    },
    piece: {
      ...{ ...piece, limited: 0 },
      sections: piece.sections.map((each) => ({ ...each, loudness, levels: {} })),
      parts: piece.parts.map((each) => ({ ...each, loudness, heard: 0 })),
    },
  }
}

/** The outline of a piece from what each of its parts plays. */
export function outlineOf(
  piece: Piece,
  timeline: Timeline,
  parts: readonly PlayedPart[],
): PieceOutline {
  const { form, key, loop, groups, mix } = piece
  const through = throughOf(piece)
  return {
    bars: form.reduce((sum, { bars }) => sum + bars, 0),
    tempo: [rounded(form[0].tempo[0], 2), rounded(form[form.length - 1].tempo[1], 2)],
    key: key ? keyName(key) : null,
    loop,
    asked: { loudness: mix.loudness, peak: mix.peak },
    ...(through && { through }),
    sections: timeline.places.map((place) => ({
      ...{ name: place.section.name, bar: place.bar, bars: place.section.bars },
      startSec: rounded(place.startSec, 2),
      endSec: rounded(place.endSec, 2),
      notesPerBar: rounded(notesPerBar(parts, place)),
      parts: parts.filter(({ part }) => playsIn(part, place.section)).map(({ part }) => part.name),
    })),
    parts: parts.map((played) => ({
      ...{ name: played.part.name, sound: played.part.sound.id },
      ...presetOf(played.part.sound),
      ...{ role: played.part.role, level: levelInGroup(played.part, groups) },
      ...countNotes(played, timeline, key),
      ...roundIn(played, timeline),
      ...whereUp(played, timeline),
    })),
    ...strangeNotes(parts, timeline),
  }
}

function presetOf({ plays }: PartSound): Pick<PartOutline, 'preset'> {
  if (plays.kind !== 'instrument') return {}
  const { deviceId, preset } = plays.patch.instrument
  return { preset: preset ?? asItComes(deviceId) ?? null }
}
