// Delay compensation that counts what is sent (`engine.alignLatency({ sends:
// true })`): what every way of a sound through the engine is held back by, so
// that all of them bring it to the output on one sample.
//
// The alignment without it holds a track back ahead of its fader. What the
// track sends is then as late as the track itself, and comes back from a
// return later still, by what the return takes. Here each way out of a strip
// is held back by itself: the one to its destination behind the gate, where
// the sends have been taken off, and each send in the send. Where sounds are
// summed there is one arrival, that of the latest that comes in, and every
// other way in waits for it.
//
// Nothing here has a node. The engine describes its paths and puts in the
// stages this asks for, so a test can ask about a graph with no audio context.

import {
  buildLatencyReport,
  chainCompensationSamples,
  chainLatencySamples,
  type LatencyPathInput,
  type LatencyReport,
} from './pdc'

/** What the ways out of one path are held back by, in whole samples. */
export interface PathHolds {
  /** The way to its destination. */
  readonly output: number
  /** Each of its sends, in their order. */
  readonly sends: readonly number[]
}

/** One way out of a path. */
interface Way {
  /** Key of the path it leads to, or null for the output. */
  readonly to: string | null
  /** What the devices a sound has passed by then take. */
  readonly takes: number
  /** What the stages among those devices hold it back by now. */
  readonly waits: number
  /** What the stage in the way itself does. */
  readonly held: number
}

/** A path with its ways out, the one to its destination first; null for one that is not followed. */
interface Stop {
  readonly path: LatencyPathInput
  readonly ways: readonly (Way | null)[]
}

/** Every way out of a path: to its destination, then each of its sends. */
function waysOut(path: LatencyPathInput, sampleRate: number): Way[] {
  const takes = chainLatencySamples(path.devices, sampleRate)
  const waits = chainCompensationSamples(path.devices)
  return [
    { to: path.destination, takes, waits, held: path.heldSamples ?? 0 },
    ...(path.sends ?? []).map(({ target: to, ahead, heldSamples: held = 0 }) =>
      ahead ? { to, takes: 0, waits: 0, held } : { to, takes, waits, held },
    ),
  ]
}

/**
 * The paths that sound, in rings: those that lead to each other make one
 * together, and any other is one by itself. What leads to a path comes before
 * it, but for a way back to where the sound has been, which is not followed:
 * so a ring is gone round once. A source may feed any path but a return, so a
 * return is among them only when something leads there. A destination that is
 * not among the paths is the output, and a send to such a one is not followed.
 */
function followSound(paths: readonly LatencyPathInput[], sampleRate: number): Stop[][] {
  const byKey = new Map(paths.map((path) => [path.key, path]))
  const trail = new Set<string>()
  // Each path by its place in the order they were come to, or Infinity once its ring is whole.
  const met = new Map<string, number>()
  const open: Stop[] = []
  const rings: Stop[][] = []
  /** Follows a path to its end, and answers how early a path a sound comes back to from there. */
  const visit = (path: LatencyPathInput): number => {
    const own = met.size
    const before = open.length
    met.set(path.key, own)
    trail.add(path.key)
    let earliest = own
    const ways = waysOut(path, sampleRate).map((way, index): Way | null => {
      const next = way.to === null ? undefined : byKey.get(way.to)
      if (!next) return index === 0 ? { ...way, to: null } : null
      earliest = Math.min(earliest, met.get(next.key) ?? visit(next))
      return trail.has(next.key) ? null : way
    })
    trail.delete(path.key)
    open.push({ path, ways })
    if (earliest === own) {
      const ring = open.splice(before).reverse()
      for (const stop of ring) met.set(stop.path.key, Infinity)
      rings.push(ring)
    }
    return earliest
  }
  for (const path of paths) if (path.kind !== 'return' && !met.has(path.key)) visit(path)
  return rings.reverse()
}

/**
 * When the last of what comes into each path is there, with the output under
 * null, where a sound spends `spends(way)` on a path it leaves by `way`. The
 * paths of a ring are as far apart as a sound that goes round takes between
 * them, and the ring waits as one for the latest that comes into any of them.
 * A wait between two of them would come again each time round.
 */
function arrivalsOf(
  rings: readonly (readonly Stop[])[],
  spends: (way: Way) => number,
): Map<string | null, number> {
  const arrivals = new Map<string | null, number>()
  for (const ring of rings) {
    // How much later a sound is in each path of the ring than in the first.
    const round = new Map<string | null, number>()
    follow(ring, spends, round)
    const first = ring.map(({ path: { key } }) => (arrivals.get(key) ?? 0) - (round.get(key) ?? 0))
    arrivals.set(ring[0].path.key, Math.max(...first))
    follow(ring, spends, arrivals)
  }
  return arrivals
}

/** Sends the sound in each path on along its ways, and keeps the latest that comes into each. */
function follow(
  ring: readonly Stop[],
  spends: (way: Way) => number,
  arrivals: Map<string | null, number>,
): void {
  for (const { path, ways } of ring) {
    const here = arrivals.get(path.key) ?? 0
    for (const way of ways) {
      if (way) arrivals.set(way.to, Math.max(arrivals.get(way.to) ?? 0, here + spends(way)))
    }
  }
}

/**
 * What every way out of each path has to be held back by for all of them to
 * reach the output together. A path that is not in the result holds nothing
 * back: a return nothing reaches, one that is not `alignable` (a bus has no
 * stage), and everything a live input that may not wait goes through. What
 * else goes into such a path waits before it.
 */
export function holdsForSends(
  paths: readonly LatencyPathInput[],
  sampleRate: number,
): Map<string, PathHolds> {
  const rings = followSound(paths, sampleRate)
  const monitored = new Set<string | null>()
  for (const ring of rings) {
    const live = ring.some(
      ({ path }) =>
        monitored.has(path.key) || (path.kind === 'live-input' && path.alignable === false),
    )
    if (!live) continue
    for (const { path, ways } of ring) {
      monitored.add(path.key)
      for (const way of ways) if (way) monitored.add(way.to)
    }
  }

  const arrivals = arrivalsOf(rings, (way) => way.takes)
  const holds = new Map<string, PathHolds>()
  const lack = (path: LatencyPathInput, way: Way): number =>
    (arrivals.get(way.to) ?? 0) - (arrivals.get(path.key) ?? 0) - way.takes
  // From the output back: what cannot wait leaves what it lacks to those before it, a ring as one.
  for (const ring of rings.reverse()) {
    const waiting = ring.filter(({ path }) => path.alignable !== false && !monitored.has(path.key))
    for (const { path, ways } of waiting) {
      const [output, ...sends] = ways.map((way) => (way ? lack(path, way) : 0))
      holds.set(path.key, { output, sends })
    }
    if (waiting.length > 0) continue
    const inside = new Set<string | null>(ring.map(({ path }) => path.key))
    const lacks = ring.flatMap(({ path, ways }) =>
      ways.flatMap((way) => (way && !inside.has(way.to) ? [lack(path, way)] : [])),
    )
    if (lacks.length === 0) continue
    const least = Math.min(...lacks)
    for (const key of inside) arrivals.set(key, (arrivals.get(key) ?? 0) + least)
  }
  return holds
}

/**
 * The latency report where the sends are counted, from the stages as they are
 * now. How late a path is then includes how late what comes into it is, so
 * once every way is held back as `holdsForSends` has it, all that sounds says
 * the same arrival. Nothing is measured by a path that does not sound, or by
 * what has been round a ring.
 */
export function buildSendsReport(
  paths: readonly LatencyPathInput[],
  sampleRate: number,
): LatencyReport {
  // What each path says by itself counts from its own input on.
  const alone = buildLatencyReport(paths, sampleRate)
  const onward = new Map<string | null, number>(
    alone.paths.map((path) => [path.key, path.arrivalSamples]),
  )
  const rings = followSound(paths, sampleRate)
  const late = arrivalsOf(rings, (way) => way.takes)
  const arrivals = arrivalsOf(rings, (way) => way.takes + way.waits + way.held)
  const sounding = new Set(rings.flat().map(({ path }) => path.key))

  const reported = alone.paths.map((path, index) => {
    const here = arrivals.get(path.key) ?? 0
    const sends = waysOut(paths[index], sampleRate).slice(1)
    return {
      ...path,
      latencySamples: path.latencySamples + (late.get(path.key) ?? 0),
      arrivalSamples: path.arrivalSamples + here,
      sounds: sounding.has(path.key),
      sends: sends.map(({ to, takes, waits, held }) => ({
        target: to,
        compensationSamples: held,
        arrivalSamples: here + takes + waits + held + (onward.get(to) ?? 0),
      })),
    }
  })
  const maxArrivalSamples = arrivals.get(null) ?? 0
  return {
    ...alone,
    maxLatencySamples: late.get(null) ?? 0,
    maxArrivalSamples,
    paths: reported.map((path) => ({
      ...path,
      arrivalSec: path.arrivalSamples / sampleRate,
      deficitSamples: path.sounds ? Math.max(0, maxArrivalSamples - path.arrivalSamples) : 0,
    })),
  }
}
