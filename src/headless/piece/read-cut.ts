// A recording that a section cuts into pieces: which, in what order, how fast
// the recording runs, and whether it can be brought to the piece like that.

import { beatsTake, type LoopFacts } from '../../library/fit'
import { type FieldReader, type Fields, inside } from '../fields'
import { at as putAt } from '../issues'
import { type LaidWord, readWords } from '../music'
import { quoted } from '../say'
import { MOST_MOVED, planCut, type Run } from './cut-plan'
import { type CutPiece, type Line } from './format'
import { beforeItsEnd, keepsTempo, type PlayContext, readPlaces, readVelocity } from './play-fields'
import { type Cutting, inOneWord, type Span, spanWords } from './spans'

/** `written` is where its pieces stand, which is the play itself where that is nothing but their text. */
export function readCut(
  map: Fields,
  path: string,
  context: PlayContext,
  reader: FieldReader,
  written = inside(path, 'cut'),
): Line[] {
  const { sound, shape } = context
  const { plays } = sound
  if (plays.kind !== 'recording') {
    reader.wrong(
      path,
      `${quoted(sound.name)} is an instrument, and only a loop or another recording can be cut into pieces`,
    )
    return []
  }
  reader.only(map, path, ['cut', 'speed', 'semitones', 'at', 'velocity'])
  const speed = reader.number(map.speed ?? 1, inside(path, 'speed'), {
    ...{ what: 'the speed it runs at, 1 for its own,', least: 0.25, most: 4 },
  })
  const semitones = reader.number(map.semitones ?? 0, inside(path, 'semitones'), {
    ...{ what: 'the semitones to move it by', least: -MOST_MOVED, most: MOST_MOVED },
  })
  const velocity = readVelocity(map, path, reader)
  if (speed === undefined || semitones === undefined) return []
  const run: Run = { speed, semitones }
  const loop = plays.loop === 'bed' ? undefined : plays.loop
  const cutting = loop
    ? loopCut(loop, run, context, path, reader)
    : runCut(plays.seconds, run, context)
  if (!cutting) return []

  const { text, said } = typeof map.cut === 'string' ? inOneWord(map.cut) : { text: map.cut }
  if (said !== undefined) reader.mended(written, said)
  const cut = spanWords(cutting)
  // Where its places are given it is played at those, and does not come again to fill the section.
  const places = map.at === undefined ? undefined : readPlaces(map, path, shape, reader)
  const row = places ? { beatsPerBar: shape.beatsPerBar } : shape
  const { value, issues } = readWords(text, row, cut.words, { velocity })
  reader.add(...putAt(written, issues))
  for (const each of cut.said) reader.mended(written, each)
  const pieces = value.map((word) => pieceOf(word, cut.spans[word.note], cutting))
  const played = places?.flatMap((place) =>
    pieces.map((piece) => ({ ...piece, beat: piece.beat + place })),
  )
  const all = played ? beforeItsEnd(played, shape, path, reader) : pieces
  return all.length > 0 ? [{ kind: 'cut', pieces: all, ...run }] : []
}

/** A piece from where it begins to where it ends, also where only the one is written: then it goes on until its time is up. */
function pieceOf(
  { beat, beats, velocity, loose }: LaidWord,
  { from, to }: Span,
  { loop, seconds }: Cutting,
): CutPiece {
  return {
    ...{ beat, velocity, from, to: to ?? (loop ? from + beats : seconds) },
    ...(!loose && { beats }),
  }
}

/** A loop as it is cut, in beats of the piece. Nothing where it does not fit, which is said as it is of one that is held. */
function loopCut(
  loop: LoopFacts,
  run: Run,
  context: PlayContext,
  path: string,
  reader: FieldReader,
): Cutting | undefined {
  if (!keepsTempo(context, path, reader)) return undefined
  const { sound, key, tempo } = context
  const name = quoted(sound.name)
  const fitted = planCut(loop, { bpm: tempo[0], key }, run)
  if ('refused' in fitted) {
    reader.wrong(path, `${name} does not fit: ${fitted.refused}`)
    return undefined
  }
  const { plan } = fitted
  const isGuess = (loop.beats ?? loop.tempo) === undefined
  if (plan.how !== 'as it is' || isGuess) reader.mended(path, `${name} is a loop: ${plan.said}`)
  const seconds = beatsTake(loop)
  return { name, seconds, perSecond: plan.beats / seconds, loop: true }
}

/** A recording with no beat as it is cut, in seconds. How many beats they take is counted at the fastest the section is. */
function runCut(
  seconds: number,
  { speed, semitones }: Run,
  { sound, tempo }: PlayContext,
): Cutting {
  const faster = speed * 2 ** (semitones / 12)
  const perSecond = Math.max(...tempo) / 60 / faster
  return { name: quoted(sound.name), seconds, perSecond, loop: false }
}
