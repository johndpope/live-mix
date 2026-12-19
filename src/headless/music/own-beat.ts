// The beat that somebody kept by himself, found in where his strokes begin.
// Every tempo is tried on them, a few seconds at a time, since a hand that
// follows no click is seldom as fast at the end as it was at the start. From
// where they lie nearest to the parts of a beat, that beat is followed from
// stroke to stroke to both ends. So each stroke is on the place it was meant
// for, also where all of them drift.

/** A stroke as a beat has it, or several that were struck as one. */
export interface BeatStroke {
  /** When it begins, in whatever it was given in: seconds, or beats. */
  readonly at: number
  /** The beat it was played on, if the beat went evenly from start to end, and the one it belongs on. */
  readonly beat: number
  readonly place: number
}

/** Some strokes on a beat, however well they keep it. */
export interface OnBeats {
  /** Into how many parts a beat falls: 4 for sixteenths, 3 for triplets. */
  readonly parts: number
  readonly strokes: readonly BeatStroke[]
}

/** The beat of some strokes that nobody gave a tempo. */
export interface OwnBeat extends OnBeats {
  /** How fast it goes on the whole, in beats a minute, and between which two tempos. */
  readonly bpm: number
  readonly slowest: number
  readonly fastest: number
  /** How far nine of ten of the strokes are at the most from where the beat around them has their places, in ms. */
  readonly within: number
  /** The same from an even beat that goes through all of them. It is more where the tempo gives. */
  readonly strays: number
  /** Whether they are so near to their places that it is a beat, and no chance. */
  readonly keeps: boolean
}

/** Fewer strokes than this keep no beat that could be told from another. */
const FEWEST_STROKES = 8
/** All that begins in so many seconds is one stroke: the strings of a chord. */
const AS_ONE_SEC = 0.045
/** What another comes after so soon leads to that, in seconds, unless it is so near to a place of its own, in parts of a beat. */
const GRACE_SEC = 0.1
const ON_PLACE = 0.2
/** The tempos that are tried, and by how much each is faster than the last. */
const SLOWEST = 56
const FASTEST = 184
const STEP = 0.0025
/** What most people would count is near to this tempo, and less often so the further it is from there, in octaves. */
const USUAL = 110
const WIDE = 0.7
/** So many seconds are heard at once, and the next so many of them later. */
const WINDOW_SEC = 12
const HOP_SEC = 6
/** What strokes come to on triplets counts so much of what they do on sixteenths: evenly spaced they are the plainer thing. */
const TRIPLETS = 0.8
/** How much it counts for a tempo that they are on its beats, and on its eighths. */
const PLAINLY = 0.35
/** How far a beat is brought to each stroke that it is followed to, and how fast it goes beside that. */
const PULL = 0.3
const SPEEDS = 0.06
/** Strokes are on a beat where so large a share of them is so near to its places, as a share of the way to the next. */
const MOST = 0.9
const NEARLY = 0.27
/** Few of them come so near by chance. From so many on they do not. */
const ENOUGH = 20
/** Strokes on known beats are on triplets where they lie so much nearer to those than to sixteenths, as a share. */
const CLEARLY = 0.6
/** A recording that is counted at another tempo than it was played in is no further from that than this share. */
const A_LITTLE = 0.08
/** The beat around a stroke is what those have in common that are no further from it than so many beats. */
const NEIGHBOURS = 4

/** The beat of some strokes that begin at these seconds. Nothing where they are too few. */
export function ownBeat(onsetsSec: readonly number[]): OwnBeat | undefined {
  const secs = asOne(onsetsSec, AS_ONE_SEC)
  if (secs.length < FEWEST_STROKES) return undefined
  const windows = windowsOf(secs)
  let best = { parts: 4, score: -Infinity, bpm: USUAL }
  for (let bpm = SLOWEST; bpm <= FASTEST; bpm *= 1 + STEP) {
    const fit = fitOf(windows, bpm)
    if (fit.score > best.score) best = { ...fit, bpm }
  }
  return measured(secs, followed(secs, windows, best), best.parts)
}

/** Strokes on beats that are known, as those of a loop are, and the parts of a beat that they lie on. */
export function onBeats(beats: readonly number[], beatSec: number): OnBeats {
  const those = asOne(beats, AS_ONE_SEC / beatSec)
  const [sixteenths, triplets] = [4, 3].map((parts) => laidOn(those, parts).far)
  // A hand that strays is by chance near to any: others are meant only where they are far nearer.
  const parts = triplets < CLEARLY * sixteenths ? 3 : 4
  const secs = those.map((beat) => beat * beatSec)
  const drifting = driftingOn(those, secs, 60 / beatSec, parts)
  if (drifting) return drifting
  const places = those.map((beat) => Math.round(beat * parts))
  const meant = meantFor(secs, places, beatSec / parts)
  return {
    parts,
    strokes: those.map((beat, n) => ({ at: beat, beat, place: meant[n] / parts })),
  }
}

/**
 * Strokes that go past the places of the beat they are counted on, since they
 * were played a little faster or slower than that. The nearest place would be
 * another one from some stroke on: their own beat says which each was meant for.
 */
function driftingOn(
  beats: readonly number[],
  secs: readonly number[],
  bpm: number,
  parts: number,
): OnBeats | undefined {
  const off = beats.map((beat) => Math.abs(beat * parts - Math.round(beat * parts)))
  if (off.length === 0 || shareOf(off, MOST) <= NEARLY) return undefined
  const own = ownBeat(secs)
  if (!own?.keeps || Math.abs(own.bpm / bpm - 1) > A_LITTLE) return undefined
  const by = Math.round((beats[0] - own.strokes[0].place) * own.parts) / own.parts
  return {
    parts: own.parts,
    strokes: beats.map((beat, n) => ({ at: beat, beat, place: own.strokes[n].place + by })),
  }
}

/** Strokes that begin so soon after one another that they are one, by the first of them. */
function asOne(ats: readonly number[], near: number): number[] {
  const those: number[] = []
  for (const at of [...ats].sort((a, b) => a - b)) {
    if (those.length === 0 || at - those[those.length - 1] > near) those.push(at)
  }
  return those
}

// --- Finding it ---------------------------------------------------------------------

/** The strokes a few seconds at a time, where those hold enough to say something. */
function windowsOf(secs: readonly number[]): (readonly number[])[] {
  const [first, last] = [secs[0], secs[secs.length - 1]]
  const windows: number[][] = []
  for (let from = first; from === first || from + HOP_SEC < last; from += HOP_SEC) {
    const those = secs.filter((sec) => sec >= from && sec < from + WINDOW_SEC)
    if (those.length >= FEWEST_STROKES / 2) windows.push(those)
  }
  return windows.length > 0 ? windows : [secs]
}

/** How well a tempo fits, and with which parts of a beat. */
function fitOf(
  windows: readonly (readonly number[])[],
  bpm: number,
): { readonly parts: number; readonly score: number } {
  /** One where they all lie on places that come so many times a beat, and about nothing where they lie anywhere. */
  const on = (parts: number): number => {
    let [near, all] = [0, 0]
    for (const secs of windows) {
      near += secs.length * (1 - 4 * laidOn(secs, (bpm * parts) / 60).far)
      all += secs.length
    }
    return near / all
  }
  const [beats, eighths, sixteenths, triplets] = [1, 2, 4, 3].map(on)
  const likely = 2 ** -((Math.log2(bpm / USUAL) / WIDE) ** 2)
  const isThree = TRIPLETS * triplets > sixteenths
  const nearest = isThree ? TRIPLETS * triplets : sixteenths
  const plainly = Math.max(0, beats) + (isThree ? 0 : Math.max(0, eighths))
  return { parts: isThree ? 3 : 4, score: likely * (nearest + PLAINLY * plainly) }
}

/** Some strokes on places that come so many times in what they are measured in: how late they are together, and how far off beside that. */
function laidOn(ats: readonly number[], often: number): { late: number; far: number } {
  let [across, up] = [0, 0]
  for (const at of ats) {
    const angle = 2 * Math.PI * at * often
    across += Math.cos(angle)
    up += Math.sin(angle)
  }
  const late = Math.atan2(up, across) / (2 * Math.PI)
  const far = ats.reduce((sum, at) => {
    const place = at * often - late
    return sum + Math.abs(place - Math.round(place))
  }, 0)
  return { late, far: far / ats.length }
}

// --- Following it -------------------------------------------------------------------

/** The part of a beat that each stroke belongs on, followed from where that is plainest to both ends. */
function followed(
  secs: readonly number[],
  windows: readonly (readonly number[])[],
  { bpm, parts }: { readonly bpm: number; readonly parts: number },
): number[] {
  const often = (bpm * parts) / 60
  const plainest = windows
    .map((those) => ({ those, ...laidOn(those, often) }))
    .reduce((best, each) => (each.far < best.far ? each : best))
  const start = secs.indexOf(plainest.those[plainest.those.length >> 1])
  const begins = Math.round(secs[start] * often - plainest.late)
  const places = secs.map(() => begins)
  for (const way of [1, -1]) {
    let [at, lasts, place] = [(begins + plainest.late) / often, 1 / often, begins]
    for (let n = start; n >= 0 && n < secs.length; n += way) {
      const on = Math.round((secs[n] - at) / lasts)
      at += on * lasts
      place += on
      places[n] = place
      const off = secs[n] - at
      // One that is far beside its place says nothing of where the beat is.
      if (Math.abs(off) > NEARLY * lasts) continue
      at += PULL * off
      if (on !== 0) lasts += (SPEEDS * off) / on
    }
  }
  return places
}

/** What there is to say of strokes that belong on those parts of a beat. */
function measured(secs: readonly number[], places: readonly number[], parts: number): OwnBeat {
  const { lasts: about } = lineOf(secs, places)
  // What only leads to another stroke is as early as a hand likes, and says nothing of the beat.
  const its = secs.flatMap((sec, n) =>
    isOrnament(secs, places, n, about) ? [] : [{ sec, on: places[n] }],
  )
  const [ats, ons] = [its.map(({ sec }) => sec), its.map(({ on }) => on)]
  const { at, lasts } = lineOf(ats, ons)
  const off = ats.map((sec, n) => (sec - at) / lasts - ons[n])
  const beside = off.map((each, n) => each - middleOf(around(off, ons, n, NEIGHBOURS * parts)))
  const tempos = windowsOf(ats).flatMap((those) => {
    const from = ats.indexOf(those[0])
    const on = ons.slice(from, from + those.length)
    const isLong = on[on.length - 1] - on[0] >= NEIGHBOURS * parts
    return isLong ? [60 / (parts * lineOf(those, on).lasts)] : []
  })
  const bpm = 60 / (parts * lasts)
  const first = Math.floor(places[0] / parts) * parts
  const far = shareOf(beside.map(Math.abs), MOST)
  const meant = meantFor(secs, places, about)
  return {
    ...{ bpm, slowest: Math.min(bpm, ...tempos), fastest: Math.max(bpm, ...tempos), parts },
    strokes: secs.map((sec, n) => ({
      ...{ at: sec, beat: ((sec - at) / lasts - first) / parts },
      place: (meant[n] - first) / parts,
    })),
    within: 1000 * lasts * far,
    strays: 1000 * lasts * shareOf(off.map(Math.abs), MOST),
    keeps: far <= NEARLY * Math.min(1, ats.length / ENOUGH),
  }
}

/** The part of a beat that each stroke belongs on, of which each lasts so many seconds: an ornament goes with what it leads to. */
const meantFor = (secs: readonly number[], places: readonly number[], lasts: number): number[] =>
  places.map((place, n) => (isOrnament(secs, places, n, lasts) ? places[n + 1] : place))

/** Whether a stroke is a grace note: another comes right after it, or on the same place, and none so soon before. */
function isOrnament(
  secs: readonly number[],
  places: readonly number[],
  n: number,
  lasts: number,
): boolean {
  if (n + 1 === secs.length) return false
  const [apart, on] = [secs[n + 1] - secs[n], places[n + 1] - places[n]]
  // At a fast tempo a sixteenth comes as soon before the next, and is where it belongs.
  const isOwn = on > 0 && Math.abs(apart / lasts - on) <= ON_PLACE
  const isSoon = on === 0 || (apart < GRACE_SEC && !isOwn)
  return isSoon && (n === 0 || secs[n] - secs[n - 1] > 1.5 * GRACE_SEC)
}

/** The even beat that goes through some strokes on their places: when place 0 of it is, and how long each lasts. */
function lineOf(
  secs: readonly number[],
  places: readonly number[],
): { readonly at: number; readonly lasts: number } {
  const [sec, place] = [meanOf(secs), meanOf(places)]
  let [across, along] = [0, 0]
  secs.forEach((each, n) => {
    across += (places[n] - place) * (each - sec)
    along += (places[n] - place) ** 2
  })
  const lasts = across / along
  return { at: sec - place * lasts, lasts }
}

/** Those of some values whose places are no further from the nth than this, but for its own. */
function around(
  values: readonly number[],
  places: readonly number[],
  n: number,
  far: number,
): number[] {
  const those: number[] = []
  for (let i = n - 1; i >= 0 && places[n] - places[i] <= far; i -= 1) those.push(values[i])
  for (let i = n + 1; i < values.length && places[i] - places[n] <= far; i += 1) {
    those.push(values[i])
  }
  return those
}

const meanOf = (values: readonly number[]): number =>
  values.reduce((sum, each) => sum + each, 0) / values.length

const middleOf = (values: readonly number[]): number =>
  values.length === 0 ? 0 : shareOf(values, 0.5)

/** What so large a share of some values is no more than. */
function shareOf(values: readonly number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.ceil(share * sorted.length) - 1]
}
