// What is said of a sound that its report alone does not tell. That is on the
// samples of the first variation, and knows nothing of the recipe: here is
// what is wrong with the others and how loud each of them is, and whether the
// length that was asked for cuts off the space the sound is in.

import { type PlanarAudio } from '../../core/render/encode'
import { listed } from '../names'
import { type Problem, type ProblemCode, type Remark, type Report } from '../report'
import { listedShort } from '../report/say'
import { amount, quoted } from '../say'
import { type SoundLayer, type SoundRecipe } from '../sound'
import { KINDS } from '../sound/kinds'
import { roomOf } from '../sound/place'
import { letGoSec, OVER_DB } from '../sound/render'
import { LOOK_SEC, powersOf } from '../sound/shapes/levels'

/** How loud one variation is: its loudest 50 ms in LUFS, and its peak in dBTP. */
export type TakeLevel = Pick<Report['whole'], 'loudest' | 'peak'>

/** The report on a sound in several variations. All that is measured is of the first, but for this. */
export interface TakesReport extends Report {
  readonly takes?: readonly TakeLevel[]
}

export interface Take {
  readonly audio: PlanarAudio
  readonly report: Report
}

/** Makes the first variation of a recipe. */
type Make = (recipe: SoundRecipe) => Promise<PlanarAudio>

/** The report on the first of them, with what is wrong with others alone. */
export async function reportOnTakes(
  recipe: SoundRecipe,
  takes: readonly Take[],
  make: Make,
): Promise<TakesReport> {
  const [{ audio, report }] = takes
  const cut = await ringCut(recipe, audio, make)
  const remarks = cut
    ? [...report.remarks.filter(({ code }) => code !== cut.code), cut]
    : report.remarks
  return {
    ...{ ...report, remarks },
    problems: [...report.problems, ...ofOthers(takes.map((take) => take.report))],
    ...(takes.length > 1 && {
      takes: takes.map(({ report: { whole } }) => ({ loudest: whole.loudest, peak: whole.peak })),
    }),
  }
}

/** What is wrong with one of the later variations and not with the first, with which others have it too. */
function ofOthers([first, ...others]: readonly Report[]): readonly Problem[] {
  const known = new Set(first.problems.map(({ code }) => code))
  /** The first problem of each kind, with the variations that have one. */
  const found = new Map<ProblemCode, { readonly problem: Problem; readonly numbers: number[] }>()
  for (const [index, { problems }] of others.entries()) {
    for (const problem of problems.filter(({ code }) => !known.has(code))) {
      const same = found.get(problem.code) ?? { problem, numbers: [] }
      same.numbers.push(index + 2)
      found.set(problem.code, same)
    }
  }
  return [...found.values()].map(({ problem, numbers: [one, ...more] }) => {
    const which = `variation${more.length === 1 ? '' : 's'} ${listed(more.map(String))}`
    const same = more.length === 0 ? '' : `. The same is wrong with ${which}`
    return { ...problem, said: `in variation ${one}: ${problem.said}${same}` }
  })
}

/** How loud each variation is, in a sentence. Nothing for one alone, or in a report from before this was kept. */
export function levelsSaid({ takes = [] }: TakesReport): readonly string[] {
  if (takes.length === 0) return []
  const each = (level: keyof TakeLevel): string =>
    listed(takes.map((take) => take[level]?.toFixed(1) ?? 'none'))
  return [
    `They are brought to one loudness, and their peaks come out as they do: loudest moment ${each('loudest')} LUFS, peak ${each('peak')} dBTP.`,
  ]
}

/** What is so far under the loudest moment of a sound is not missed where it is cut off, in dB. */
const NOT_MISSED = 50
/** And neither is what would have been over in less than so many seconds, as a small room is. */
const SOON_OVER = 0.5
/** The seconds in which it is measured how loud a sound still is right before it is let go of. */
const END_SEC = 0.1

/**
 * What there is to say where `seconds` ends a sound while it still rings in its
 * space. How long it would be without them is measured on one that is made so.
 */
export async function ringCut(
  recipe: SoundRecipe,
  { channels, sampleRate }: PlanarAudio,
  make: Make,
): Promise<Remark | undefined> {
  const { seconds, ...free } = recipe
  const { loop = false, space, layers, fade: [, out] = [0, 0] } = free
  if (seconds === undefined || loop || space === undefined) return undefined
  const { room, wet } = roomOf(space)
  // One that says how it goes out is meant to end while it rings.
  if (wet === 0 || out > letGoSec(seconds)) return undefined
  // It is measured as it is when a sound is over that has no length of its own.
  const [left, right = left] = channels
  const powers = powersOf([left, right], sampleRate)
  const end = seconds - letGoSec(seconds)
  const [from, to] = [end - END_SEC, end].map((at) => Math.max(0, Math.round(at / LOOK_SEC)))
  const last = powers.subarray(from, Math.max(from + 1, to))
  const still = last.reduce((sum, each) => sum + each, 0) / last.length
  const under = 10 * Math.log10(powers.reduce((most, each) => Math.max(most, each), 0) / still)
  if (!(under < NOT_MISSED)) return undefined
  const goOn = Object.entries(layers).flatMap(([name, layer]) =>
    goesOn(layer, seconds) ? quoted(name) : [],
  )
  // One that has to say how long it is cannot be made without. What is left dies away as its space does.
  const lasts =
    goOn.length > 0 || Object.values(layers).some(hasNoNumber)
      ? undefined
      : secondsOf(await make(free))
  const more =
    lasts === undefined ? (1 - under / OVER_DB) * (room.decaySec ?? Infinity) : lasts - seconds
  if (more < SOON_OVER) return undefined
  const how =
    lasts === undefined
      ? noTime(goOn)
      : `. Without "seconds" it is over after about ${amount(Math.round(10 * lasts) / 10)} s`
  const { name } = typeof space === 'string' ? { name: space } : space
  const where = name === undefined ? 'its space' : `the space ${quoted(name)}`
  return {
    code: 'sudden_end',
    said: `its "seconds" end it while it still rings in ${where}, ${amount(Math.round(10 * under) / 10)} dB under its loudest moment. With "fade": [0, ${goesOut(seconds)}] beside them it dies away by then${how}`,
  }
}

/** A third of its length, in which a sound that is stopped while it rings can die away. */
const goesOut = (seconds: number): number => Math.max(0.1, Math.round((10 * seconds) / 3) / 10)

/** Whether nothing says how often a layer comes, so that it needs a sound which says how long it is. */
const hasNoNumber = ({ repeat }: SoundLayer): boolean => repeat !== undefined && !repeat.times

/**
 * Whether a layer is heard until the whole is over: a wind that has no end of
 * its own, or none that is sooner, or a knock that comes again until then.
 */
function goesOn(layer: SoundLayer, whole: number): boolean {
  const { kind, at = 0, seconds, repeat } = layer
  if (repeat) return hasNoNumber(layer) && (repeat.quicken ?? 1) >= 1
  const { lasts } = KINDS[kind]
  // A knock rings out by itself, and a recording is over when it is.
  if (lasts === 'rings out' || kind === 'recorded') return false
  return at + (seconds ?? (lasts === 'goes on' ? whole : 0)) >= whole
}

const secondsOf = ({ channels, sampleRate }: PlanarAudio): number => channels[0].length / sampleRate

/** What there is to say of layers that are heard until the whole is over. */
function noTime(layers: readonly string[]): string {
  if (layers.length === 0) return ''
  const [go, own] = layers.length === 1 ? ['goes', 'an end of its'] : ['go', 'ends of their']
  return `. ${listedShort(layers)} ${go} on to the end, which leaves the space no time. With ${own} own, and no "seconds" for the whole, the space rings out`
}
