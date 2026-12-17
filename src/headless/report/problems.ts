// What is wrong with a piece, and with any other finished sound. Only what
// would be wrong in anyone's ears is in here. What may be meant is in
// `remarks.ts`.

import { type JsonObject } from '../../core/json'
import { type Duck } from '../piece/format'
import { HOP_SEC, loudnessOf } from '../piece/series'
import { counted, quoted } from '../say'
import { barsAtWork, type HeardPiece, heldDown, mapIn, meanOf } from './heard'
import { hiddenParts } from './hidden'
import { crowdedLowEnd } from './low-end'
import { type Rows } from './masking'
import { type SoundMeasures } from './measure'
import { holding, joined, type Spot, type Stretch, tenthFrom, type Wrong } from './moments'
import { type PartRows } from './rows'
import { rounded } from './say'
import { type Problem } from './types'

/** How far under the whole a part is not heard any more, in LU, and from where on it is all the same. */
const SILENT_UNDER = 35
const MEASURED_UNDER = 60
/** What moves and ducking can take from a part before it is far away, in dB. A slow fade from nothing takes 13. */
const FAR = 15
/** The gentlest ducking that is heard as one. */
const GENTLE: Pick<Duck, 'down' | 'back'> = { down: 6, back: 0.5 }
/** How far from the loudness that was asked for a piece can be, in LU. */
const NEAR = 1
/** Silence of so many seconds is a hole, where it is more than half of a section. Silence is this loud. */
const HOLE_SEC = 3
const HALF = 0.5
const SILENCE = -65
/** How often a sound can stand flat at full scale: one or two are a wave that just reached it. */
const FLAT_ENOUGH = 3
/** A figure that comes this near to one of these limits came near to being a problem: within a tenth of it. */
const NEARLY = 0.9
/** From this far under its loudest on a sound that stops has died away, and nearly from here, in dB. */
const DIED_AWAY = 30
const HARDLY_DIED_AWAY = 33
/** How much of its end is listened to, in seconds. */
const END_SEC = 2

/** What is wrong with a piece, the worst first, and what came near to it. */
export function problemsOf(heard: HeardPiece): Wrong[] {
  if (heard.measures.whole.silent) return [silent]
  const soft = softParts(heard)
  const wrong = soft.filter(({ near }) => !near)
  const told = new Set(wrong.flatMap(({ its: { parts } }) => parts ?? []))
  return [
    ...soft.filter(({ its }) => its.code === 'silent_part'),
    ...hiddenParts(heard, told),
    ...soft.filter(({ its }) => its.code === 'far_part'),
    ...crowdedLowEnd(heard),
    ...emptySections(heard),
    ...missedLoudness(heard),
  ]
}

/** What is wrong with a sound that came from anywhere, and what came near to it. */
export function soundProblems({
  whole: { silent: isSilent, seconds },
  flats,
  flatAt,
  cut,
  stops,
  endsUnder,
}: SoundMeasures): Wrong[] {
  if (isSilent) return [silent]
  const problems: Wrong[] = []
  if (flats >= FLAT_ENOUGH) {
    problems.push({
      its: {
        code: 'clipped',
        said: `the sound is cut off flat at full scale in ${counted(flats, 'place')}`,
        ...{ measured: flats, wanted: 0 },
        how: 'What lay over it is lost. Make it again with a lower level',
      },
      where: flatAt.map(({ atSec, count }) => tenthFrom(atSec, seconds, count)),
    })
  }
  const under = rounded(endsUnder ?? 0)
  const where = [{ startSec: Math.max(0, seconds - END_SEC), endSec: seconds, weight: 1 }]
  if (cut) {
    problems.push({
      its: {
        code: 'cut_ending',
        said: `it stops ${under} dB under its loudest, with no end to it`,
        measured: under,
        how: 'Give it a fade out, or the time to ring out',
      },
      where,
    })
  } else if (stops && under < HARDLY_DIED_AWAY) {
    const said = `it stops ${under} dB under its loudest, and with less than ${DIED_AWAY} it would have no end`
    problems.push({ its: { code: 'cut_ending', said }, where, near: true })
  }
  return problems
}

const silent: Wrong = {
  its: { code: 'silent', said: 'nothing is heard in it from its start to its end' },
  where: [],
}

// --- Parts that are too soft --------------------------------------------------------

function softParts(heard: HeardPiece): Wrong[] {
  const { masking, rendered } = heard
  return masking.parts.flatMap((rows): Wrong[] => {
    const { part } = rows.part
    const parts = [part.name]
    const named = quoted(part.name)
    const atWork = barsAtWork(heard, rows)
    const bars = (atWork.length > 0 ? atWork : [leadIn(heard)]).map((bar) => ({
      ...bar,
      // It is missed most where it is made strongest.
      weight: meanOf(rows.made, bar.from, bar.to),
    }))
    if (!rows.sounds) {
      const said = `${named} plays and makes no sound that can be heard`
      const bare: JsonObject = { parts: { [part.name]: { effects: null } } }
      const its: Problem =
        part.effects.length > 0
          ? { code: 'silent_part', said, parts, try: bare, how: 'Or give it another sound' }
          : { code: 'silent_part', said, parts, how: 'Give it another sound, or other notes' }
      return [{ its, where: joined(bars) }]
    }
    const taken = -rows.moved - rows.ducked
    const underAt = (from = 0, to = rows.power.length): number =>
      Math.min(MEASURED_UNDER, rendered.loudness - loudnessOf(rows.power, from, to))
    const under = underAt()
    const softer = (limit: number): Spot[] =>
      joined(holding(bars, ({ from, to }) => underAt(from, to) - limit))
    if (under > SILENT_UNDER) {
      const group = rows.part.within?.group
      const byGroup = group !== undefined && group.level < part.level
      const turnedDown = -Math.min(part.level, group?.level ?? 0) > taken
      const back: JsonObject = byGroup
        ? { groups: { [group.name]: { level: 0 } } }
        : { parts: { [part.name]: { level: 0 } } }
      return [
        {
          its: {
            ...{ code: 'silent_part', parts },
            said: `${named} is not heard: it lies ${under < MEASURED_UNDER ? '' : 'more than '}${Math.round(under)} dB under the whole`,
            ...{ measured: rounded(-under), wanted: -SILENT_UNDER },
            ...(turnedDown ? { try: back } : nearer(heard, rows)),
          },
          where: softer(SILENT_UNDER),
        },
      ]
    }
    const hardly: Wrong[] =
      under > SILENT_UNDER * NEARLY
        ? [
            {
              its: {
                ...{ code: 'silent_part', parts },
                said: `${named} lies ${rounded(under)} dB under the whole, and from ${SILENT_UNDER} on it is not heard`,
              },
              ...{ where: softer(SILENT_UNDER * NEARLY), near: true },
            },
          ]
        : []
    if (taken < FAR * NEARLY) return hardly
    const by =
      rows.moved < rows.ducked
        ? 'its moves take'
        : `stepping back for ${quoted(part.duck?.by ?? '')} takes`
    const far = (limit: number): Spot[] => {
      const all = bars.map((bar) => ({ ...bar, weight: rows.takenIn(bar.from, bar.to) }))
      return joined(holding(all, ({ weight }) => weight - limit))
    }
    if (taken < FAR) {
      const said = `${by} ${rounded(taken)} dB from ${named} over the whole piece, and from ${FAR} on it is far away`
      const its = { code: 'far_part', said, parts } as const
      return [...hardly, { its, where: far(FAR * NEARLY), near: true }]
    }
    return [
      ...hardly,
      {
        its: {
          ...{ code: 'far_part', parts },
          said: `${named} is far away most of the time: ${by} ${Math.round(taken)} dB from it over the whole piece`,
          ...{ measured: rounded(-taken), wanted: -FAR },
          ...nearer(heard, rows),
        },
        where: far(FAR),
      },
    ]
  })
}

/** What comes before the first bar. A part that is at work in none leads into that one, and does nothing else. */
const leadIn = ({ bars: [{ startSec, from }] }: HeardPiece): Stretch & Rows => ({
  ...{ startSec: 0, endSec: startSec },
  ...{ from: 0, to: from },
})

/** What brings back a part that is moved out of hearing, or steps back too far. */
function nearer(
  { document, rendered }: HeardPiece,
  { part: { part }, moved, ducked }: PartRows,
): Pick<Problem, 'try' | 'how'> {
  if (moved < ducked) {
    // Its own moves, and those of the group it is in.
    const names = part.group === undefined ? [part.name] : [part.name, part.group]
    const targets = names.map((name) => `${name}.level`)
    const without = Object.entries(mapIn(document, 'sections')).flatMap(([name, section]) => {
      const there = targets.filter((target) => Object.hasOwn(mapIn(section, 'moves'), target))
      if (there.length === 0) return []
      return [[name, { moves: Object.fromEntries(there.map((each) => [each, null])) }] as const]
    })
    return { try: { sections: Object.fromEntries(without) } }
  }
  const { by, note } = part.duck ?? { by: '' }
  const drums = rendered.prepared.piece.parts.find(({ name }) => name === by)?.sound.drums ?? {}
  const voice = Object.keys(drums).find((name) => drums[name] === note)
  return {
    try: { parts: { [part.name]: { duck: { by, ...(voice && { voice }), ...GENTLE } } } },
  }
}

// --- The whole ----------------------------------------------------------------------

/** Sections that are for the most part silence. */
function emptySections(heard: HeardPiece): Wrong[] {
  const form = heard.rendered.prepared.timeline.places.map(({ section }) => section.name)
  return [...new Set(form)].flatMap((name): Wrong[] => {
    const [holes, nearly] = [1, NEARLY].map((much) => holesIn(heard, name, much))
    if (nearly.length === 0) return []
    const seconds = Math.max(...(holes.length > 0 ? holes : nearly).map(({ weight }) => weight))
    const silentFor = `section ${quoted(name)} is silent for`
    if (holes.length === 0) {
      const said = `${silentFor} ${counted(rounded(seconds), 'second')}, and over ${HOLE_SEC}, where that is more than half of it, it is a hole`
      return [{ its: { code: 'empty_section', said }, where: nearly, near: true }]
    }
    const left = form.filter((other) => other !== name)
    return [
      {
        its: {
          code: 'empty_section',
          said: `${silentFor} ${counted(Math.round(seconds), 'second')}`,
          sections: [name],
          ...{ measured: rounded(seconds), wanted: 0 },
          ...(left.length > 0 ? { try: { form: left } } : {}),
          how: `${left.length > 0 ? 'Leave it out, or give' : 'Give'} it something to play`,
        },
        where: holes,
      },
    ]
  })
}

/** The longest silence of a section at each of its places, where it is a hole, or this much of one. */
function holesIn({ places, measures }: HeardPiece, name: string, much: number): Spot[] {
  return places.flatMap(({ place, from, to }) => {
    if (place.section.name !== name) return []
    let run = 0
    let [longest, end] = [0, 0]
    for (let row = from; row < to; row += 1) {
      run = loudnessOf(measures.power, row, row + 1) < SILENCE ? run + 1 : 0
      if (run > longest) [longest, end] = [run, row + 1]
    }
    const seconds = longest * HOP_SEC
    if (seconds <= HOLE_SEC * much || longest <= (to - from) * HALF * much) return []
    return [
      {
        startSec: Math.max(place.startSec, end * HOP_SEC - seconds),
        endSec: Math.min(place.endSec, end * HOP_SEC),
        weight: seconds,
      },
    ]
  })
}

function missedLoudness(heard: HeardPiece): Wrong[] {
  const { rendered } = heard
  const { loudness, peak } = rendered.prepared.piece.mix
  const missed = Math.abs(rendered.loudness - loudness)
  if (missed <= NEAR * NEARLY) return []
  const where = heldDown(heard)
  const came = `it came to ${rendered.loudness.toFixed(1)} LUFS where ${rounded(loudness)} was asked`
  if (missed <= NEAR) {
    const said = `${came}, and more than ${NEAR} LU from it is a miss`
    return [{ its: { code: 'loudness_missed', said }, where, near: true }]
  }
  const reached = Math.floor(rendered.loudness)
  return [
    {
      its: {
        code: 'loudness_missed',
        said: `${came}: its peaks stand too high over the rest to bring it there under ${rounded(peak)} dBTP`,
        ...{ measured: rounded(rendered.loudness), wanted: loudness },
        try: { mix: { loudness: reached } },
        how: 'Ask for what it came to, or soften what strikes hardest',
      },
      where,
    },
  ]
}
