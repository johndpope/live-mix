// What a report holds. It is JSON as it stands and is kept beside the sound,
// so the next version can be set against it with nothing rendered again.
// Levels are in dB, loudness is in LUFS, and null is a figure there was
// nothing to measure on.

import { type JsonObject } from '../../core/json'
import { type Role } from '../piece/roles'
import { type GameReport } from './game'
import { type Close } from './moments'
// Without a trace in what runs: that module reads the bands below while it is loaded.
import { type ProfileReport } from './profile-figures'
import { type Unseen } from './unseen'

/**
 * What form a report is in. It goes up by one when a report can say something that
 * it could not, or says it in more cases, and `SAID_FROM` in compare.ts has what.
 */
export const REPORT_FORMAT = 10

/**
 * What can be wrong, and what each of them means. Nothing else is called a
 * problem: each of these was found where it was planted, and in none of the
 * pieces that were good.
 */
export const PROBLEMS = {
  silent: 'Nothing is heard in it at all.',
  silent_part: 'A part plays and is not heard: it makes no sound, or is far too soft.',
  hidden_part: 'A part is covered by others that play in its place at the same time.',
  far_part: 'What moves a part or makes it step back keeps it far down most of the time.',
  crowded_low_end: 'A part is as strong as the bass, down where the bass lives.',
  empty_section: 'A section has more silence in it than sound.',
  loudness_missed: 'The piece could not be made as loud as was asked.',
  clipped: 'The sound is cut off at full scale.',
  cut_ending: 'The sound stops while it is still loud.',
  one_sided: 'One of its two sides lies 6 dB or more under the other.',
  clash:
    'Two parts hold tones a half step apart, in whichever octave, and nothing in the music asks for it.',
  clash_in_part: 'One part holds two low notes a half step apart, in whichever octave.',
  chord_rings_on: 'A low tone of the chord before is louder than the new one it rubs with.',
  overtone_clash: 'A strong overtone of a low part rubs with a tone that another part holds.',
  out_of_tune: 'A part, or one of its tones, lies 15 cents or more beside the others.',
  tone_outside: 'A part holds a tone that neither the chord nor the scale has.',
  unwritten_notes: 'An instrument sounds other notes than its keys, or a second one with each.',
  gone_in_mono:
    'It, or a part of it, is all but gone where left and right come out of one speaker.',
  missing: 'Something that a game asks for could not be had.',
  never_heard:
    'Something that a game asks for was dropped every time, since too much else was heard or it had waited too long.',
  covered_line: 'What plays under a spoken line is too near to it.',
  held_down:
    'What a game plays at once is so loud that its end holds the peaks far down, and all else with them.',
  cut_music: 'Music was left in the middle of a phrase, since none of its phrases ended in time.',
  gap_in_music:
    'Music all but stops: the layers that a dial has in have no notes in some of its sections, or none is in.',
} as const

export type ProblemCode = keyof typeof PROBLEMS

/** A place in a finished sound. */
export interface Moment {
  /** Seconds into the file, and how long it lasts. */
  readonly seconds: number
  readonly lasts?: number
  /** The section it is in, where the sound has any. */
  readonly section?: string
  /** Its bar, counted from 1 over the whole piece as the outline counts them, and the beat of that bar. */
  readonly bar?: number
  readonly beat?: number
  /** The parts that are meant there, where it is not all of those that are named. */
  readonly parts?: readonly string[]
  /**
   * The notes that are wrong there, `Eb4` and `D4`, where it is single notes that are: the one that has
   * to give way first. Absent in a report from before this was kept.
   */
  readonly notes?: readonly string[]
  /** The chord that a note by itself is heard over, where one is written. */
  readonly over?: string
}

/** Something that is wrong, and what answers it. */
export interface Problem {
  readonly code: ProblemCode
  /** What was measured and what was wanted, in words that can be read alone. */
  readonly said: string
  /** Where it is heard, the worst place first. */
  readonly at?: readonly Moment[]
  readonly parts?: readonly string[]
  /** Every section it is heard in. Of no part, it is of these, and with neither it is of all of the piece. */
  readonly sections?: readonly string[]
  readonly measured?: number
  readonly wanted?: number
  /**
   * What was measured in each of its sections, where `measured` is that of the worst one, counts the
   * places of all or is over the whole piece. `wanted` is there where it is not the same in that one.
   * Absent in a report from before this was kept.
   */
  readonly bySection?: readonly {
    readonly section: string
    readonly measured: number
    readonly wanted?: number
  }[]
  /** A change to the piece that answers it, as `changePiece` takes one. */
  readonly try?: JsonObject
  /** What else would, in words. */
  readonly how?: string
}

/** Something that may be meant. It is worth a look, and nothing is wrong where it was. */
export interface Remark {
  readonly code: RemarkCode
  readonly said: string
  /** Where it is heard, the plainest place first. */
  readonly at?: readonly Moment[]
  /** The parts it is about, where it is about some of them. */
  readonly parts?: readonly string[]
  /** Every section it is heard in, where it names its places: `at` has three of those at the most. */
  readonly sections?: readonly string[]
}

/** What can be worth a look, and what each of them means. */
export const REMARKS = {
  wrong_notes: 'Written notes lie outside both the chord and the key.',
  rubbing_notes: 'Long notes lie a half step over a note of the chord.',
  low_thirds: 'A part plays notes a third or less apart far down.',
  drum_off_key: 'A drum that rings at notes of its own does so outside the key.',
  muddy_pedal: 'Low notes ring on under a pedal into another harmony.',
  close_tones: 'Two tones lie a half step apart, and something in the music asks for it.',
  struck_at_once: 'The notes of each chord of a part begin in one instant.',
  one_touch: 'A part strikes all of its notes about as hard.',
  no_figure: 'Over drums that go round, the chords never settle on a rhythm that comes back.',
  bare: 'Over drums that go round, hardly anybody joins the beat, the bass and the chords.',
  hollow: 'Between the strokes of a groove the middle of the mix falls away.',
  bare_tone: 'A tune from C5 up has next to nothing over the first partial of its notes.',
  limited: 'Its peaks are held far down to make it as loud as was asked.',
  too_peaky:
    'Before its last limiter its peaks are too high to make it as loud as was asked and as dense as the recordings it is read beside.',
  lopsided:
    'One of its bands is far over what an even mix has there, or over what the recordings span that it is read beside.',
  dark: 'Its highs are far under what an even mix has there, or under what those recordings span.',
  dry: 'Nothing in it stands in a room or has an echo.',
  wet: 'Its rooms still ring half a second later, louder than leaves the next note room.',
  clean: 'Nothing drives, holds together or roughens any of its sounds.',
  narrow: 'Left and right are nearly the same, or its sides are under what those recordings span.',
  one_loudness: 'All of its sections are about as loud.',
  all_play: 'Every part plays in every section.',
  same_again: 'A section comes back often and is written once.',
  one_bar: 'A part plays one bar over and over.',
  silence_before: 'It begins with more than a second of silence.',
  silence_inside: 'It is silent for long between two things that are heard.',
  sudden_end:
    'From 20 to 40 dB under the whole takes it less than half a second, so it stops and does not die away.',
  over_full_scale: 'Its peaks go over full scale between the samples.',
  held_noise: 'A noise stands still under most of it.',
  ringing_stroke: 'A stroke up high that is one short tone comes back all through it, as a tick.',
  off_the_beat:
    'The strokes of a recording stray from the beat that a drum keeps, or from those of another part.',
  low_note_stops: 'The low note of the last chord stops while the rest of it rings on.',
  as_made:
    'Something in the bank or the script of a game came out otherwise than it is written there.',
} as const

export type RemarkCode = keyof typeof REMARKS

/** The whole of a sound. */
export interface WholeReport {
  readonly seconds: number
  readonly sampleRate: number
  readonly channels: number
  /** Null for a sound under 400 ms: there is no such thing as its loudness. */
  readonly loudness: number | null
  /** How loud its loudest 50 ms are, which a short sound has too. */
  readonly loudest: number | null
  /** How loud its loudest 400 ms are: a meter calls that momentary. Null under 400 ms, absent in a report from before this was kept. */
  readonly momentary?: number | null
  /** The highest peak between the samples, in dBTP. */
  readonly peak: number | null
  /** How far the soft stretches lie under the loud ones, in LU. */
  readonly range: number | null
  /** How strong the sides are beside the middle, in dB. Null for one that has no sides, and 200 for one with nothing in its middle. */
  readonly width: number | null
  /**
   * How much louder its right side is than its left, in dB, and under 0 where the left is: the side that a `pan` of -1
   * is. 200 or -200 where one of them is empty, null for one channel, absent in a report from before this was kept.
   */
  readonly lean?: number | null
  /**
   * How far each of `BALANCE_BANDS` lies over or under what an even mix has
   * there that is as loud, in dB. An even one falls 4.5 dB with each octave.
   */
  readonly balance: readonly (number | null)[]
  /** The seconds of silence before the first sound and after the last. */
  readonly silence: readonly [before: number, after: number]
}

/** The bands of `balance`, the lowest first, from each one's number in Hz to the next. */
export const BALANCE_BANDS = [
  ['sub', 20],
  ['bass', 60],
  ['low mids', 250],
  ['mids', 500],
  ['upper mids', 2000],
  ['highs', 4000],
  ['air', 10_000],
] as const

/** What a piece was asked to be and what its notes come to. All of it is known with nothing rendered. */
export interface PieceOutline {
  readonly bars: number
  /** Beats per minute at its start and at its end. */
  readonly tempo: readonly [from: number, to: number]
  readonly key: string | null
  readonly loop: boolean
  readonly asked: { readonly loudness: number; readonly peak: number }
  /** What the whole goes through. Absent where that is nothing, and in a report from before this was kept. */
  readonly through?: MixOutline
  /** Its sections as they are played, one after another. */
  readonly sections: readonly SectionOutline[]
  /** The parts that play something. */
  readonly parts: readonly PartOutline[]
  /** Notes that lie outside both the chord and the key, and long ones that rub against the chord. */
  readonly outside: readonly NoteReport[]
  readonly rubbing: readonly NoteReport[]
}

/** What the whole of a piece goes through. */
export interface MixOutline {
  /** The ready chain that its effects are, by its name. Absent where they are its own. */
  readonly chain?: string
  /** Each of them by its id, in the order the sound goes through them. */
  readonly effects: readonly string[]
  /**
   * How loud all of it comes to them, in LUFS, where the mix says that. Left out
   * where it is what the ready chain has, and null for a chain that has it no more.
   */
  readonly into?: number | null
  /**
   * What is turned in them over the whole piece, apart from how they are
   * written, by the name a change has for it, such as `ambient-eq.air`. Null
   * for what goes somewhere and does not stay.
   */
  readonly turned: Readonly<Record<string, number | null>>
  /**
   * What sections turn in them for themselves, by the same names. What is
   * turned over the whole piece is not heard in those sections.
   */
  readonly inSections: readonly string[]
}

/** A finished piece: its outline, and what was measured of each thing in it. */
export interface PieceReport extends PieceOutline {
  /** How far its peaks were held down. */
  readonly limited: number
  /**
   * How much less its loudest two seconds stand over the softer half of it
   * than before they were, in dB. Absent in a report from before this was kept.
   */
  readonly liftLost?: number
  /**
   * How far its highest peak lay over its loudness before they were, in dB.
   * Null when nothing is heard, and absent in a report from before this was
   * kept: the finished file does not tell it.
   */
  readonly overLoudness?: number | null
  /**
   * How far the kick stands over what lies between its strokes from 30 to 120
   * Hz, in dB, before the effects of a group and of the mix. Absent where no
   * kick strikes or nothing else is down there, and in a report from before
   * this was kept.
   */
  readonly kickOver?: number
  /** How loud its rooms are. Absent where no part is sent to one, and in a report from before this was kept. */
  readonly rooms?: RoomReport
  readonly sections: readonly SectionReport[]
  readonly parts: readonly PartReport[]
  /** How much of what is heard each of the twelve notes has, from C to B, in percent. */
  readonly twelve?: readonly number[]
}

export interface SectionOutline {
  readonly name: string
  /** The number of its first bar in the piece, from 1. */
  readonly bar: number
  readonly bars: number
  readonly startSec: number
  readonly endSec: number
  /** How many notes are struck in a bar of it, over all parts, with the pieces of recordings that begin there. */
  readonly notesPerBar: number
  /** The parts that play in it. */
  readonly parts: readonly string[]
}

export interface SectionReport extends SectionOutline {
  readonly loudness: number | null
  /**
   * How loud each part that plays in it is beside the whole of it, in dB,
   * with nothing of what the spaces give back of it.
   */
  readonly levels: Readonly<Record<string, number | null>>
  /** How deep the hole is between the strokes of its chords. Absent where those do not go round with its drums. */
  readonly hole?: HoleReport
  /**
   * How strong it is over 200 Hz beside the loudest tenth of the piece there,
   * in dB: what a small speaker leaves of it. Absent in a report from before
   * this was kept.
   */
  readonly small?: number
  /** How loud the rooms are in it. Absent where nothing comes back late in it, and in a report from before this was kept. */
  readonly rooms?: RoomReport
}

/**
 * How loud the rooms are beside what is played at once, in dB: each time the
 * mean over what is heard, a moment after another, from -40 to 20. An echo is no
 * room.
 */
export interface RoomReport {
  /** All that they give back. */
  readonly all: number
  /**
   * What of it comes half a second after it was played, and later. What comes back
   * of a note that is still held is not counted, where its sound does not die away.
   */
  readonly late: number
  /** The space and the part that give most of that. */
  readonly space: string
  readonly part: string
}

/** Where the middle of a groove falls away furthest, 250 to 2500 Hz, for two sixteenths in every two bars. */
export interface HoleReport {
  /** How far under the strokes of those two bars it lies there, in dB. */
  readonly deep: number
  /** In which of the two that is, 1 or 2, and on which beat of it. */
  readonly bar: number
  readonly beat: number
}

export interface PartOutline {
  readonly name: string
  /** What finds its sound again. */
  readonly sound: string
  /**
   * The preset it plays of an instrument, also where that is the one it comes
   * with, or null for one that begins from settings no preset has. Absent for a
   * recording, and in a report from before this was kept.
   */
  readonly preset?: string | null
  readonly role: Role
  /** As the document has it, with the level of its group in it. */
  readonly level: number
  /** Its lowest and its highest note. Left out for drums, and for a recording with no note. */
  readonly range?: readonly [lowest: string, highest: string]
  /** The drums it strikes, for a kit. */
  readonly drums?: readonly string[]
  /** How many pieces of its recording it plays, where it plays any. Those that go on from each other are one. */
  readonly pieces?: number
  /** How many notes it strikes, in how many bars it is heard, and how many of those are unlike each other. */
  readonly notes: number
  readonly bars: number
  readonly different: number
  /** The rhythm of what it strikes, where that goes round three times or more. Left out for drums, for a tune, for what lies behind the rest, and for what strikes as evenly as a pulse or no more than three times in two bars. */
  readonly figure?: FigureOutline
  /** Where its pedal comes up, for each section it is used in. Left out for a part that uses none. */
  readonly pedal?: readonly PedalOutline[]
}

/** The rhythm that a part comes back to most, whatever its notes are. */
export interface FigureOutline {
  /** How many bars it has: 1 to 4, or as many as a cell that runs on over the bar lines takes to begin on the one again. */
  readonly bars: number
  /** Its strokes as a document has them as steps, a sixteenth for each sign or a third of a beat: `x..x..x.|..x..x..`. */
  readonly row: string
  /** The part cut into stretches of so many bars from the start of each section on: how many of them it strikes something in. */
  readonly stretches: number
  /** In how many of those it is the very same. */
  readonly same: number
  /** In how many it is that, has one stroke more or one less, or has all of its strokes and up to half as many in between. */
  readonly near: number
  /** In how many the rhythm is that of the stretch before or behind it, whichever that is: a verse and a chorus can each have a figure of their own. */
  readonly again: number
}

/** What a foot does with the sustain pedal in a section. */
export interface PedalOutline {
  readonly section: string
  /** How many beats that has. */
  readonly beats: number
  /** The beats it comes up on, to be changed or to stay up. They count from 0, as the marks of a pedal do. */
  readonly changes: readonly number[]
}

export interface PartReport extends PartOutline {
  /** How loud it is in the finished piece, but for what its last limiter holds down. */
  readonly loudness: number | null
  /** The same with what its spaces give back of it. Left out unless it is heard through those alone. */
  readonly withSpaces?: number
  /**
   * How clear it is beside everything else, together with the parts that go
   * along with it: 1 is as little as is heard among so many, and from 3.5 on
   * it is clear.
   */
  readonly heard: number
  /**
   * Of a part of ticks, whose loudness says little of its strokes: the section
   * in which they peak over all that sounds with them by most, and by how much,
   * in dB. Left out where they stand out of none.
   */
  readonly peaks?: { readonly section: string; readonly over: number }
  /**
   * What the kick of a kit rings on in each section, note after note where that
   * changes within one, and once more for a section that is not the same each
   * time it is played. Left out where no move changes that note or the
   * character of the kit.
   */
  readonly kick?: readonly { readonly section: string; readonly on: readonly string[] }[]
  /**
   * How many of its pieces begin in the middle of a phrase of the recording,
   * where it is a `lead` or a `voice`. Absent for any other part, and where the
   * recording could not be read again.
   */
  readonly inside?: number
  /** How much of its power lies under 250 Hz, in per cent, where most of its notes lie under C3. A small speaker leaves that out. */
  readonly low?: number
  /** Who strikes half of those notes and more an octave or two higher with it, where anybody does. */
  readonly higher?: readonly string[]
}

/** A written note, and where to find it in the document. */
export interface NoteReport {
  readonly part: string
  readonly section: string
  /** The bar of the section and the beat of the bar, from 1. A beat is a quarter note. */
  readonly bar: number
  readonly beat: number
  readonly note: string
  /** The chord it stands over, when there is one. */
  readonly over: string | null
  /** How often it is played. */
  readonly times: number
}

/** All that is known of a finished sound. */
export interface Report {
  /** `REPORT_FORMAT`, as it was when this one was made. */
  readonly format: number
  readonly title: string
  readonly problems: readonly Problem[]
  readonly remarks: readonly Remark[]
  readonly whole: WholeReport
  /** Set for a piece that was made here: what it is made of. */
  readonly piece?: PieceReport
  /** Set for a rehearsal: what the game did in it. */
  readonly game?: GameReport
  /** How loud each twelfth of any other sound is. */
  readonly stretches?: readonly { readonly startSec: number; readonly loudness: number | null }[]
  /** What those who made the recordings in it ask to be said wherever it is heard. Absent where nobody asks. */
  readonly credits?: readonly string[]
  /** What came near to being a problem and is none. The text has nothing of it. */
  readonly close?: readonly Close[]
  /** What it is read beside, in place of an even mix. It is never kept with what was made: it is laid over the report when that is told. */
  readonly profile?: ProfileReport
  /** What was not looked at in it. */
  readonly unseen?: readonly Unseen[]
}
