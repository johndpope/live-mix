// Drums that end each other, as an SFZ file says it: which groups its regions
// are in, which group's strokes end them, and how fast. Which number a group is
// given in the map is nobody's business, so what is asked is who ends whom.

import { describe, expect, it } from 'vitest'

import { parseSfz, writeSfz } from '../sfz'
import { normalizeZoneMap } from '../zone-map'

const zonesOf = (text: string) => normalizeZoneMap(parseSfz(text).map).map.zones

/** Whose strokes end whose, by the names of their samples: `closed ends open`. */
function endings(text: string): string[] {
  const zones = zonesOf(text)
  return zones.flatMap(({ sample: struck, choke: its }) =>
    zones.flatMap(({ sample: sounding, choke }) =>
      its?.group !== undefined && choke?.by?.includes(its.group)
        ? [`${struck} ends ${sounding}`]
        : [],
    ),
  )
}

const notKept = (text: string): string[] => parseSfz(text).unsupported.map(({ name }) => name)

describe('regions that end each other', () => {
  it.each([
    [
      'the regions',
      `<region> sample=closed key=42 group=1
       <region> sample=open key=46 group=2 off_by=1`,
    ],
    [
      'their groups',
      `<group> group=1
       <region> sample=closed key=42
       <group> group=2 off_by=1
       <region> sample=open key=46`,
    ],
    [
      'their masters',
      `<master> group=1
       <group> key=42
       <region> sample=closed
       <master> group=2 off_by=1
       <group> key=46
       <region> sample=open`,
    ],
    [
      'the global section of each',
      `<global> group=1
       <region> sample=closed key=42
       <global> group=2 off_by=1
       <region> sample=open key=46`,
    ],
    [
      'the other names of the same',
      `<region> sample=closed key=42 polyphony_group=1
       <region> sample=open key=46 polyphony_group=2 offby=1`,
    ],
  ])('are read where it is written on %s', (_, text) => {
    expect(endings(text)).toEqual(['closed ends open'])
    expect(notKept(text)).toEqual([])
  })

  it('takes the word that stands nearest to a region, and 0 and -1 for none', () => {
    const text = (nearer: string) => `
      <global> off_by=1
      <group> group=1
      <region> sample=closed key=42 off_by=0
      <group> group=3
      <region> sample=open key=46 ${nearer}`
    expect(endings(text(''))).toEqual(['closed ends open'])
    // Its own strokes end it now, and no longer those of the other.
    expect(endings(text('off_by=3'))).toEqual(['open ends open'])
    for (const none of ['off_by=0', 'off_by=-1']) expect(endings(text(none))).toEqual([])
    expect(
      endings(`<global> group=1
        <region> sample=closed key=42 group=0
        <region> sample=pedal key=44 group=-1
        <region> sample=foot key=45
        <region> sample=open key=46 group=2 off_by=1`),
    ).toEqual(['foot ends open'])
    // And 0 is no group of its own, whose strokes would end each other.
    expect(
      endings(`<group> group=0 off_by=0
        <region> sample=low key=41
        <region> sample=high key=48`),
    ).toEqual([])
  })

  it('has a drum end itself only where the file says so', () => {
    const own = '<region> sample=whistle key=71 group=4 off_by=4'
    const other = '<region> sample=long key=72 group=4 off_by=4'
    expect(endings(own)).toEqual(['whistle ends whistle'])
    expect(endings(`${own}\n${other}`)).toEqual([
      ...['whistle ends whistle', 'whistle ends long'],
      ...['long ends whistle', 'long ends long'],
    ])
  })

  it('keeps the numbers of the file, with the group that a region is in itself', () => {
    const [closed, open] = zonesOf(
      `<region> sample=closed key=42 group=22
       <region> sample=open key=46 group=25 off_by=22`,
    )
    expect(closed.choke).toEqual({ group: 22 })
    expect(open.choke).toEqual({ group: 25, by: [22] })
  })

  it('says nothing of groups that end nobody', () => {
    // One is there to count voices, and nobody is in the one that is waited for.
    const text = `
      <region> sample=kick key=36 group=1 polyphony=1
      <region> sample=snare key=38 group=2 off_by=9 note_polyphony=2`
    expect(zonesOf(text).map((zone) => 'choke' in zone)).toEqual([false, false])
    // What a map has no place for is still told.
    expect(notKept(text)).toEqual(['polyphony', 'note_polyphony'])
  })

  it('leaves out who ends others only when a key is let go or a pedal is down', () => {
    expect(
      endings(`
        <region> sample=lifted key=42 group=1 trigger=release
        <region> sample=pressed key=43 group=1 locc64=64
        <region> sample=open key=46 off_by=1`),
    ).toEqual([])
  })
})

describe('how fast a region goes', () => {
  const fadeOf = (words: string): number | undefined => {
    const [, open] = zonesOf(`
      <region> sample=closed key=42 group=1
      <region> sample=open key=46 off_by=1 ${words}`)
    expect(open.choke?.by).toEqual([1])
    return open.choke?.fadeSec
  }

  it('is as fast as can be where the file says nothing or says that', () => {
    expect(fadeOf('')).toBeUndefined()
    expect(fadeOf('off_mode=fast')).toBeUndefined()
    // Neither the release of a key nor a time is for this way of going.
    expect(fadeOf('off_mode=fast ampeg_release=0.4 off_time=0.5')).toBeUndefined()
  })

  it('is its release where it goes as if its key were let go', () => {
    expect(fadeOf('off_mode=normal ampeg_release=0.25')).toBe(0.25)
    expect(fadeOf('OFF_MODE=NORMAL ampeg_release=0.25')).toBe(0.25)
    expect(fadeOf('off_mode=normal')).toBeUndefined()
  })

  it('is the time that is given for it', () => {
    expect(fadeOf('off_mode=time off_time=0.1')).toBe(0.1)
    // Whoever writes a time and no mode means the time.
    expect(fadeOf('off_time=0.1')).toBe(0.1)
    expect(fadeOf('off_mode=time')).toBeUndefined()
  })

  it('says so where a mode is none', () => {
    const { warnings } = parseSfz(`
      <region> sample=closed key=42 group=1
      <region> sample=open key=46 off_by=1 off_mode=slowly`)
    expect(warnings).toEqual(['off_mode=slowly is not a way to end a sound'])
  })
})

describe('regions that are there to end others and are not heard', () => {
  it.each([
    ['silence for a sample', 'sample=*silence'],
    ['an end of -1', 'sample=closed end=-1'],
    ['both', 'sample=*silence end=-1'],
  ])('gives their groups to what is heard on their keys: %s', (_, silent) => {
    // A pedal closes a hat as a stick does, and ends the closed one as well.
    const text = `
      <region> sample=closed key=42 group=22 off_by=21
      <region> sample=edge key=43 group=22 off_by=21
      <region> sample=pedal key=44 group=21
      <region> sample=open key=46 group=25 off_by=24
      <region> sample=ride key=51 group=24 off_by=24
      <group> ${silent} group=24 off_by=23
      <region> key=42
      <region> key=44`
    expect(endings(text)).toEqual([
      ...['closed ends open', 'closed ends ride'],
      ...['pedal ends closed', 'pedal ends edge', 'pedal ends open', 'pedal ends ride'],
      ...['ride ends open', 'ride ends ride'],
    ])
    expect(notKept(text)).toEqual([])
  })

  it('counts them only where all of a zone lies under them', () => {
    const text = (keys: string) => `
      <region> sample=closed lokey=42 hikey=43 hivel=90
      <region> sample=hard lokey=42 hikey=43 lovel=91
      <region> sample=open key=46 off_by=24
      <group> sample=*silence group=24
      ${keys}`
    expect(endings(text('<region> key=42\n<region> key=43'))).toEqual([
      'closed ends open',
      'hard ends open',
    ])
    expect(endings(text('<region> lokey=42 hikey=43 hivel=90'))).toEqual(['closed ends open'])
    expect(endings(text('<region> lokey=42 hikey=43 lovel=50'))).toEqual(['hard ends open'])
    expect(endings(text('<region> key=42'))).toEqual([])
    // And one that comes to nothing is told as what a map has no place for.
    expect(notKept(text('<region> key=42'))).toEqual(['sample=*silence'])
    expect(notKept(text('<region> lokey=42 hikey=43'))).toEqual([])
  })

  it('says what is lost where nothing is heard on their keys', () => {
    // A hand that is laid on a cymbal: a map has nothing to strike there.
    const text = `
      <region> sample=crash key=49 off_by=7
      <region> sample=*silence key=58 group=7
      <region> sample=crash end=-1 key=59 group=7`
    expect(endings(text)).toEqual([])
    expect(notKept(text)).toEqual(['sample=*silence', 'end=-1'])
  })

  it.each([
    ['are in no group', ''],
    ['are in one that nobody waits for', 'group=2'],
  ])('leaves them alone where they %s, or not there when a key is struck', (_, words) => {
    const text = `
      <region> sample=closed key=42
      <region> sample=open key=46 off_by=1
      <region> sample=*silence key=42 ${words}
      <region> sample=*silence key=42 group=1 locc64=64`
    expect(endings(text)).toEqual([])
    expect(notKept(text)).toEqual(['sample=*silence'])
    expect(parseSfz(text).warnings).toEqual([])
  })
})

describe('a map that is written out', () => {
  it('reads back with the same strokes ending the same ones, as fast', () => {
    const { text, warnings } = writeSfz({
      zones: [
        { sample: 'closed.wav', rootKey: 42, choke: { group: 1 } },
        { sample: 'open.wav', rootKey: 46, choke: { group: 2, by: [1], fadeSec: 0.05 } },
        { sample: 'whistle.wav', rootKey: 71, choke: { group: 4, by: [4] } },
        { sample: 'kick.wav', rootKey: 36 },
      ],
    })
    expect(warnings).toEqual([])
    expect(zonesOf(text).map(({ choke }) => choke)).toEqual([
      { group: 1 },
      { group: 2, by: [1], fadeSec: 0.05 },
      { group: 4, by: [4] },
      undefined,
    ])
  })

  it('says so where a zone has more groups that end it than a region can name', () => {
    const { text, warnings } = writeSfz({
      zones: [
        { sample: 'closed.wav', rootKey: 42, choke: { group: 1 } },
        { sample: 'pedal.wav', rootKey: 44, choke: { group: 2 } },
        { sample: 'open.wav', rootKey: 46, choke: { by: [1, 2] } },
      ],
    })
    expect(endings(text)).toEqual(['closed.wav ends open.wav'])
    expect(warnings).toEqual([
      'open.wav: strokes of 2 groups end it and a region can name one, so the others are left out',
    ])
  })
})

describe('a file that is made to take for ever', () => {
  it('is read in a moment where every region ends every other', () => {
    const groups = Array.from({ length: 10_000 }, (_, i) => i + 1)
    const text = [
      ...groups.map((i) => `<region> sample=${i}.wav group=${i} off_by=${10_001 - i}`),
      ...groups.map((i) => `<region> sample=*silence group=${i} lokey=${i % 100}`),
    ].join('\n')
    expect(zonesOf(text)).toHaveLength(10_000)
  })
})
