// What is wrong with a piece, and with any other finished sound. Only what
// would be wrong in anyone's ears is in here. What may be meant is in
// `remarks.ts`.

import { type JsonObject } from '../../core/json'
import { type Duck } from '../piece/format'
import { dbOf, gainOf, HOP_SEC, loudnessOf } from '../piece/series'
import { counted, quoted } from '../say'
import { type HeardPiece } from './heard'
import { hiddenParts } from './hidden'
import { crowdedLowEnd } from './low-end'
import { isSilence, isSilent, type SoundMeasures } from './measure'
import { withoutLostMoves, withoutMoves } from './moves'
import { type PartRows } from './rows'
import { isHeard, NOT_HEARD, rounded, roundedOr } from './say'
import { type Problem } from './types'

/** From how far under the whole on it is all the same how far a part lies there, in LU. */
const MEASURED_UNDER = 60
/** What moves and ducking can take from a part before it is far away, in dB. A slow fade from nothing takes 13. */
const FAR = 15
/** The gentlest ducking that is heard as one. */
const GENTLE: Pick<Duck, 'down' | 'back'> = { down: 6, back: 0.5 }
/** What answers a part that no change of its own brings back: what is done to the whole takes it away, or to its group. */
const LOST_IN_THE_WHOLE =
  'What is done to the whole takes it away: change the effects of the mix or the moves of its level, and not the part'
const lostIn = (group: string): string =>
  `What is done to ${quoted(group)} takes it away: change the effects of that group, and not the part`
/** How far from the loudness that was asked for a piece can be, in LU. */
const NEAR = 1
/** Silence of so many seconds is a hole, where it is more than half of a section. */
const HOLE_SEC = 3
/** How often a sound can stand flat at full scale: one or two are a wave that just reached it. */
const FLAT_ENOUGH = 3

/** What is wrong with a piece, the worst first. */
export function problemsOf(heard: HeardPiece): Problem[] {
  if (isSilent(heard.measures)) return [silent]
  const soft = softParts(heard)
  const told = new Set(soft.flatMap(({ parts }) => parts ?? []))
  return [
    ...soft.filter(({ code }) => code === 'silent_part'),
    ...hiddenParts(heard, told),
    ...soft.filter(({ code }) => code === 'far_part'),
    ...crowdedLowEnd(heard),
    ...emptySections(heard),
    ...missedLoudness(heard),
  ]
}

/** What is wrong with a sound that came from anywhere. */
export function soundProblems({ power, flats, cut, endsUnder }: SoundMeasures): Problem[] {
  if (isSilent({ power })) return [silent]
  const problems: Problem[] = []
  if (flats >= FLAT_ENOUGH) {
    problems.push({
      code: 'clipped',
      said: `the sound is cut off flat at full scale in ${counted(flats, 'place')}`,
      ...{ measured: flats, wanted: 0 },
      how: 'What lay over it is lost. Make it again with a lower level',
    })
  }
  if (cut) {
    problems.push({
      code: 'cut_ending',
      said: `it stops ${rounded(endsUnder ?? 0)} dB under its loudest, with no end to it`,
      measured: rounded(endsUnder ?? 0),
      how: 'Give it a fade out, or the time to ring out',
    })
  }
  return problems
}

const silent: Problem = {
  code: 'silent',
  said: 'nothing is heard in it from its start to its end',
}

// --- Parts that are too soft --------------------------------------------------------

function softParts(heard: HeardPiece): Problem[] {
  const { masking, rendered, measures } = heard
  const whole = roundedOr(measures.whole.integratedLufs)
  return masking.parts.flatMap((rows): Problem[] => {
    const { part } = rows.part
    const parts = [part.name]
    const named = quoted(part.name)
    if (!rows.sounds) {
      // Where there is anything at all, it stands at its place in the file all the same.
      const up = Math.round(dbOf(rows.part.gain))
      const said = `${named} plays and makes no sound that can be heard${up > 0 ? ` until the mix turns it up by ${up} dB` : ''}`
      const sections = withoutLostMoves(heard, part.name, [])
      const bare: JsonObject = {
        parts: { [part.name]: { effects: null } },
        ...(Object.keys(sections).length > 0 ? { sections } : {}),
      }
      return part.effects.length > 0
        ? [{ code: 'silent_part', said, parts, try: bare, how: 'Or give it another sound' }]
        : [{ code: 'silent_part', said, parts, how: 'Give it another sound, or other notes' }]
    }
    const taken = -rows.moved - rows.ducked
    const loudness = loudnessOf(rows.power)
    if (!isHeard(roundedOr(loudness), whole)) {
      const under = Math.min(MEASURED_UNDER, rendered.loudness - loudness)
      const group = rows.part.within?.group
      const levels = [part.level, group?.level ?? 0].map((level) => Math.min(0, level))
      // All that its own level, that of its group, its moves and its stepping back take from it.
      const lacks = taken - levels[0] - levels[1]
      /** Whether it is heard with so much more of it. That is no figure where all of it was taken away. */
      const isBackWith = (db: number): boolean =>
        db === Infinity ||
        isHeard(roundedOr(loudnessOf(rows.power.map((power) => power * gainOf(db) ** 2))), whole)
      const byGroup = group !== undefined && group.level < part.level
      const back: JsonObject = byGroup
        ? { groups: { [group.name]: { level: 0 } } }
        : { parts: { [part.name]: { level: 0 } } }
      return [
        {
          ...{ code: 'silent_part', parts },
          said: `${named} is not heard: it lies ${under < MEASURED_UNDER ? '' : 'more than '}${Math.round(under)} dB under the whole`,
          ...{ measured: rounded(-under), wanted: -NOT_HEARD },
          ...(!isBackWith(lacks)
            ? {
                how:
                  group && isBackWith(lacks - rows.behindGroup)
                    ? lostIn(group.name)
                    : LOST_IN_THE_WHOLE,
              }
            : -Math.min(...levels) > taken
              ? { try: back }
              : nearer(heard, rows)),
        },
      ]
    }
    if (taken < FAR) return []
    const by =
      rows.moved < rows.ducked
        ? 'its moves take'
        : `stepping back for ${quoted(part.duck?.by ?? '')} takes`
    return [
      {
        ...{ code: 'far_part', parts },
        said: `${named} is far away most of the time: ${by} ${Math.round(taken)} dB from it over the whole piece`,
        ...{ measured: rounded(-taken), wanted: -FAR },
        ...nearer(heard, rows),
      },
    ]
  })
}

/** What brings back a part that is moved out of hearing, or steps back too far. */
function nearer(
  { document, rendered }: HeardPiece,
  { part: { part }, moved, ducked }: PartRows,
): Pick<Problem, 'try' | 'how'> {
  if (moved < ducked) {
    // Its own moves, and those of the group it is in.
    const names = part.group === undefined ? [part.name] : [part.name, part.group]
    const targets = names.map((name) => `${name}.level`)
    return { try: { sections: withoutMoves(document, (move) => targets.includes(move)) } }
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
function emptySections({ places, measures, rendered }: HeardPiece): Problem[] {
  const found = new Map<string, number>()
  for (const { place, from, to } of places) {
    let run = 0
    let longest = 0
    for (let row = from; row < to; row += 1) {
      run = isSilence(measures.power[row]) ? run + 1 : 0
      longest = Math.max(longest, run)
    }
    const seconds = longest * HOP_SEC
    if (seconds > HOLE_SEC && longest > (to - from) / 2) {
      found.set(place.section.name, Math.max(seconds, found.get(place.section.name) ?? 0))
    }
  }
  const form = rendered.prepared.timeline.places.map(({ section }) => section.name)
  return [...found].map(([name, seconds]) => {
    const left = form.filter((other) => other !== name)
    return {
      code: 'empty_section',
      said: `section ${quoted(name)} is silent for ${counted(Math.round(seconds), 'second')}`,
      sections: [name],
      ...{ measured: rounded(seconds), wanted: 0 },
      ...(left.length > 0 ? { try: { form: left } } : {}),
      how: `${left.length > 0 ? 'Leave it out, or give' : 'Give'} it something to play`,
    }
  })
}

function missedLoudness({ rendered }: HeardPiece): Problem[] {
  const { loudness, peak } = rendered.prepared.piece.mix
  if (Math.abs(rendered.loudness - loudness) <= NEAR) return []
  const reached = Math.floor(rendered.loudness)
  return [
    {
      code: 'loudness_missed',
      said: `it came to ${rendered.loudness.toFixed(1)} LUFS where ${rounded(loudness)} was asked: its peaks stand too high over the rest to bring it there under ${rounded(peak)} dBTP`,
      ...{ measured: rounded(rendered.loudness), wanted: loudness },
      try: { mix: { loudness: reached } },
      how: 'Ask for what it came to, or soften what strikes hardest',
    },
  ]
}
