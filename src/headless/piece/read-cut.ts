// A recording that a section cuts into pieces: which, in what order, how fast
// the recording runs, and whether it can be brought to the piece like that.

import { beatsTake, type LoopFacts } from '../../library/fit'
import { type FieldReader, type Fields, inside } from '../fields'
import { at as putAt } from '../issues'
import { type BarShape, type LaidWord, readWords } from '../music'
import { NEAR } from '../music/bars'
import { quoted } from '../say'
import { planCut, type Run, speedFor } from './cut-plan'
import { leftAsItWas, readMoved, saidElsewhere } from './cut-ways'
import { type CutPiece, type Line } from './format'
import { keepsTempo, pastItsEnd, type PlayContext, readPlaces, readVelocity } from './play-fields'
import { type Cutting, inOneWord, type Span, spanWords } from './spans'
import { loopSaid } from './takes'
import { readTight } from './tight'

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
  const known = ['cut', 'speed', 'semitones', 'at', 'velocity', 'tight']
  reader.only(map, path, known, (key) => saidElsewhere(key, sound))
  const speed = reader.number(map.speed ?? 1, inside(path, 'speed'), {
    ...{ what: 'the speed it runs at, 1 for its own,', least: 0.25, most: 4 },
  })
  const loop = plays.loop === 'bed' ? undefined : plays.loop
  const semitones = readMoved(map.semitones ?? 0, inside(path, 'semitones'), sound, reader)
  const velocity = readVelocity(map, path, reader)
  if (speed === undefined || semitones === undefined) return []
  const run: Run = { speed, semitones }
  const cutting = loop
    ? loopCut(loop, run, context, path, reader, map.cut)
    : runCut(plays.seconds, run, context)
  if (!cutting) return []
  const tight = readTight(map, path, context, cutting, run, reader)
  if (tight === null) return []

  const { text, said } = typeof map.cut === 'string' ? inOneWord(map.cut) : { text: map.cut }
  if (said !== undefined) reader.mended(written, said)
  const cut = spanWords(tight?.cutting ?? cutting)
  // Where its places are given it is played at those, and does not come again to fill the section.
  const isPlaced = map.at != null
  const row = isPlaced ? { beatsPerBar: shape.beatsPerBar } : shape
  const { value, issues } = readWords(text, row, cut.words, { velocity })
  reader.add(...putAt(written, issues))
  for (const each of cut.said) reader.mended(written, each)
  const its = value.map((word) => pieceOf(word, cut.spans[word.note], cutting))
  const laid = tight && its.length > 0 ? tight.lay(its, value, 0) : undefined
  if (laid) reader.mended(path, laid.said)
  const pieces = laid?.pieces ?? its
  // Laid on the beat it is another row at each place: the tempo and the swing there are others.
  const at = (place: number): readonly CutPiece[] =>
    laid && tight ? tight.lay(its, value, place).pieces : its
  const all = isPlaced ? placed(pieces.length, at, map, path, shape, reader) : pieces
  return all.length > 0 ? [{ kind: 'cut', pieces: all, ...run }] : []
}

/** A row of pieces at each of its places. Where it goes on past the end of the section it is cut off there, which is said. */
function placed(
  each: number,
  rowAt: (place: number) => readonly CutPiece[],
  map: Fields,
  path: string,
  shape: BarShape,
  reader: FieldReader,
): CutPiece[] {
  const end = shape.beatsPerBar * shape.bars
  let isCut = false
  const all = readPlaces(map, path, shape, reader, each).flatMap((place) => {
    const row = rowAt(place)
    const there = row
      .map((piece) => ({ ...piece, beat: piece.beat + place }))
      .filter(({ beat }) => beat < end - NEAR)
    if (there.length === row.length) return there
    isCut = true
    return there.map((piece) => {
      const left = end - piece.beat
      return (piece.beats ?? Infinity) > left ? { ...piece, beats: left } : piece
    })
  })
  if (isCut) reader.mended(path, pastItsEnd(shape))
  return all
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
  cut: unknown,
): Cutting | undefined {
  if (!keepsTempo(context, path, reader)) return undefined
  const { sound, key, tempo } = context
  const name = quoted(sound.name)
  const into = { bpm: tempo[0], key }
  const fitted = planCut(loop, into, run)
  if ('refused' in fitted) {
    const at = speedFor(loop, into, run.semitones)
    const how = at === undefined ? '' : `. With "speed": ${at.speed} it does`
    reader.wrong(path, `${name} does not fit: ${fitted.refused}${how}`)
    return undefined
  }
  const { plan } = fitted
  const said = loopSaid(loop, plan, key)
  const isGuess = (loop.beats ?? loop.tempo) === undefined
  if (said !== undefined) {
    const kept = plan.how !== 'as it is' || isGuess ? leftAsItWas(cut, isGuess) : ''
    reader.mended(path, `${name} ${said}${kept}`)
  }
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
