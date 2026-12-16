// Writes the files of the sampler that is in Logic and in GarageBand, part by
// part, from what was seen in real ones: a head of 84 bytes, and fields that
// are told by how far they lie from where their part begins.

import { joinBytes } from './byte-writer'

export interface ExsZone {
  readonly name?: string
  /** 1 rings to its end, 2 keeps its pitch, 4 goes backwards. */
  readonly options?: number
  readonly root?: number
  readonly keys?: readonly [number, number]
  readonly velocities?: readonly [number, number]
  readonly frames?: readonly [from: number, to: number]
  /** It goes round these where `loops` says so. */
  readonly loop?: readonly [from: number, to: number]
  readonly loops?: boolean
  readonly crossfade?: number
  readonly semitones?: number
  readonly cents?: number
  readonly volume?: number
  readonly pan?: number
  readonly group?: number
  readonly sample?: number
}

export interface ExsGroup {
  readonly name?: string
  readonly volume?: number
  readonly keys?: readonly [number, number]
  readonly velocities?: readonly [number, number]
  /** How many of its notes sound at once. */
  readonly voices?: number
  /** Those with one number stop each other. */
  readonly cuts?: number
  readonly onRelease?: boolean
  readonly controller?: number
  readonly range?: readonly [number, number]
  /** Which string of a guitar it is, or for which tempo it was recorded. */
  readonly variant?: number
  readonly articulation?: number
}

export interface ExsSample {
  readonly folder: string
  readonly file: string
  readonly frames?: number
  readonly rate?: number
}

export interface ExsParts {
  readonly zones?: readonly ExsZone[]
  readonly groups?: readonly ExsGroup[]
  readonly samples?: readonly ExsSample[]
  /** What stands beside the kind of a part. 0x80 comes with another mark, and with a bit in each size. */
  readonly flag?: 0 | 0x40 | 0x80
  /** Whether the low byte of a number comes first, as it does in all that were seen. */
  readonly little?: boolean
  /** Parts of other kinds, each with as many bytes as are said. */
  readonly others?: readonly (readonly [kind: number, bytes: number])[]
}

export function exsFile({
  zones = [],
  groups = [],
  samples = [],
  flag = 0,
  little = true,
  others = [],
}: ExsParts): Uint8Array {
  const part = (
    kind: number,
    name: string,
    size: number,
    fill: (at: DataView, text: (at: number, text: string) => void) => void = () => undefined,
  ): Uint8Array => {
    const bytes = new Uint8Array(84 + size)
    const view = new DataView(bytes.buffer)
    const text = (at: number, written: string): void => {
      bytes.set(new TextEncoder().encode(written), at)
    }
    view.setUint32(0, flag * 2 ** 24 + kind * 2 ** 24 + 0x101, little)
    view.setUint32(4, flag === 0x80 ? size + 0x8000 : size, little)
    text(16, flag === 0x80 ? (little ? 'JBOS' : 'SOBJ') : little ? 'TBOS' : 'SOBT')
    text(20, name)
    fill(view, text)
    return bytes
  }
  const pair = (view: DataView, at: number, [first, last]: readonly [number, number]): void => {
    view.setUint8(at, first)
    view.setUint8(at + 1, last)
  }
  return joinBytes(
    part(0, 'An instrument', 40),
    ...others.map(([kind, bytes]) => part(kind, `Of kind ${kind}`, bytes)),
    ...zones.map((zone, i) =>
      part(1, zone.name ?? `Zone ${i + 1}`, 136, (view) => {
        view.setUint8(84, zone.options ?? 0)
        view.setUint8(85, zone.root ?? 60)
        view.setInt8(86, zone.cents ?? 0)
        view.setInt8(87, zone.pan ?? 0)
        view.setInt8(88, zone.volume ?? 0)
        pair(view, 90, zone.keys ?? [0, 127])
        pair(view, 93, zone.velocities ?? [0, 127])
        const [from, to] = zone.frames ?? [0, 44100]
        const [first, last] = zone.loop ?? [0, 0]
        ;[from, to, first, last, zone.crossfade ?? 0].forEach((frame, field) => {
          view.setUint32(96 + 4 * field, frame, little)
        })
        // Another bit of the same byte has nothing to say of it.
        view.setUint8(117, zone.loops ? 3 : 2)
        view.setInt8(164, zone.semitones ?? 0)
        view.setInt32(172, zone.group ?? -1, little)
        view.setUint32(176, zone.sample ?? 0, little)
      }),
    ),
    ...groups.map((group, i) =>
      part(2, group.name ?? `Group ${i + 1}`, 132, (view) => {
        view.setInt8(84, group.volume ?? 0)
        view.setUint8(86, group.voices ?? 2)
        view.setUint8(88, group.cuts ?? 0)
        pair(view, 89, group.velocities ?? [0, 127])
        view.setUint8(157, group.onRelease ? 1 : 0)
        view.setUint32(164, 0xffffffff)
        view.setUint8(169, group.controller ?? 0)
        pair(view, 170, group.range ?? [0, 127])
        pair(view, 172, group.keys ?? [0, 127])
        view.setUint8(174, group.variant ?? 0)
        view.setUint8(175, group.articulation ?? 0)
      }),
    ),
    ...samples.map((sample) =>
      part(3, sample.file, 592, (view, text) => {
        view.setUint32(88, sample.frames ?? 44100, little)
        view.setUint32(92, sample.rate ?? 44100, little)
        view.setUint32(96, 16, little)
        text(164, sample.folder)
        text(420, sample.file)
      }),
    ),
    part(4, 'The rest', 304),
  )
}
