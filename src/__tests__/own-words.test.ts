// The package says things in its own words. This reads what goes into it as text, and what is
// read beside it (docs/, the changesets, the two pages at the root), and finds the names of
// others. Into the package go package.json and the parts it names. For dist this reads src/ and
// the sources of Pro UI, whose comments go along in the scripts, the types and the source maps.
//
// Not read: CHANGELOG.md, docs/plans and docs/solutions, which tell what was at their time; the
// tests, the examples and the demo of pro-ui; and the site, which has a check of its own. A
// descriptor also lists what a preset was called before. Those names are in saved pieces, and
// are passed over.

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  FACTORY_CHAINS,
  FACTORY_PACKS,
  FACTORY_PRESETS,
  FACTORY_SOUNDS,
  loadFactoryPackChains,
  loadFactoryPacks,
  loadFactoryPackSounds,
} from '../dsp/factory'
import { namedAfter, othersNames } from './own-words'

const root = fileURLToPath(new URL('../../', import.meta.url))

/** Where a name of others stands, which names, and what connects the code to it. */
const STANDS: readonly (readonly [place: string, names: RegExp, why: string])[] = [
  ['docs/link.md', /ableton/i, 'the library of Ableton Link and its licence'],
  ['docs/native.md', /ableton/i, 'the licence of the library the plug-in host is built with'],
  ['native/', /ableton/i, 'the library the plug-in host is built with'],
  ['src/native/', /ableton/i, 'the library in the plug-in host'],
  ['THIRD-PARTY-NOTICES.md', /ableton/i, 'the licence of that library'],
  ['.changeset/ableton-link.md', /ableton/i, 'the library of Ableton Link'],
  ['.changeset/link-audio-in.md', /ableton/i, 'the library of Ableton Link'],
  ['docs/push.md', /ableton/i, 'whose manual of the controller the driver follows'],
  ['.changeset/ableton-push.md', /ableton/i, 'whose manual of the controller the driver follows'],
  ['src/core/control/push/', /ableton/i, 'the names of its ports, and its manual'],
  ['src/testing/virtual-push.ts', /ableton/i, 'the names of its ports'],
  ['docs/README.md', /garageband/i, 'a page on the files of that program'],
  ['docs/instrument-formats.md', /garageband/i, 'the files that are read'],
  ['.changeset/a-persons-own-sounds.md', /garageband/i, 'the files that are read'],
  ['docs/sound-library.md', /ableton|garageband|kontakt|logic pro/i, 'folders and files on a disk'],
  ['skills/use-sound-libraries/', /ableton|garageband|kontakt/i, 'folders and files on a disk'],
  ['src/headless/tools/guide/pages.gen.ts', /ableton|garageband|kontakt/i, 'holds that page'],
  ['src/library/', /ableton|garageband/i, 'the files that are read'],
  ['src/library/words.ts', /clavinet|hammond|rhodes|wurlitzer|t[rb] \d/i, 'names of recordings'],
  ['src/node/library/', /ableton|garageband|kontakt|logic pro/i, 'folders and files on a disk'],
  ['src/headless/catalogue/synonyms', /clavinet|harmonizer/i, 'words that a search is typed with'],
  ['src/headless/music/performing/hands.ts', /rhodes/i, 'a word in the name of a part'],
  ['docs/wam.md', /big.?muff|csound/i, 'the plug-ins that were loaded'],
  ['src/react/', /futura/i, 'a typeface that is asked for'],
  ['.changeset/instrument-preset-names.md', /ebow|solina/i, 'what a preset was called before'],
  ['.changeset/preset-packs-complete.md', /ebow|solina/i, 'what a preset was called before'],
  ['pro-ui/docs/gestures.md', /fabfilter|native.instruments/i, 'their manuals, as the source'],
]

const { files: shipped } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
  files: readonly string[]
}

const PARTS = [
  ...shipped.filter((part) => part !== 'dist' && !part.startsWith('!')),
  ...['package.json', 'src', 'pro-ui/src', 'pro-ui/api.mjs', 'pro-ui/helpers.d.ts'],
  ...['docs', '.changeset', 'AGENTS.md', 'CONCEPTS.md'],
]

const TEXT = /\.(?:cmake|cpp|css|dsp|glsl|h|js|json|md|mjs|mm|mts|ts|tsx|txt)$/
const PASSED_OVER = /^cpp\/test\/|^docs\/(?:api|plans|solutions)\/|^src\/.*(?:__tests__|\.test\.)/

/** The files with text in a part, or the part itself when it is a file, from the root. */
const filesOf = (part: string): string[] => {
  if (statSync(join(root, part)).isFile()) return [part]
  return readdirSync(join(root, part), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && TEXT.test(entry.name))
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .filter((file) => !PASSED_OVER.test(file))
}

/** Without the table of the names that presets had before. */
const withoutFormer = (text: string) =>
  text.replace(/"?formerPresets"?: \{[^}]*\}/g, (table) => table.replace(/[^\n]/g, ' '))

const found = PARTS.flatMap(filesOf).flatMap((file) => {
  const text = withoutFormer(readFileSync(join(root, file), 'utf8'))
  return othersNames(text).map((one) => ({ file, ...one }))
})

describe('the package in its own words', () => {
  it('names nobody else, except where the code opens the thing or talks to it', () => {
    const stands = ({ file, name }: { file: string; name: string }) =>
      STANDS.some(([place, names]) => file.startsWith(place) && names.test(name))
    // Say what the thing does in its place, or put the place on the list with what connects it.
    expect(found.filter((one) => !stands(one))).toEqual([])
  })

  it('keeps no place on the list that has none of its names any more', () => {
    // A changeset goes with the next version, which moves its text into CHANGELOG.md. Its line
    // on the list does no harm until somebody takes it out.
    const idle = STANDS.filter(
      ([place, names]) =>
        !place.startsWith('.changeset/') &&
        !found.some(({ file, name }) => file.startsWith(place) && names.test(name)),
    )
    expect(idle.map(([place]) => place)).toEqual([])
  })

  it('reads something of every part', () => {
    expect(PARTS.filter((part) => filesOf(part).length === 0)).toEqual([])
  })

  it('calls no preset, chain, sound or pack of the bank after somebody or something', async () => {
    const bank = [
      ...[FACTORY_PRESETS, FACTORY_CHAINS, FACTORY_SOUNDS, FACTORY_PACKS].flat(),
      ...(await loadFactoryPacks()),
      ...(await loadFactoryPackChains()),
      ...(await loadFactoryPackSounds()),
    ]
    const after = bank.filter(({ name, description }) => namedAfter(`${name}. ${description}`))
    // A stop of the organ, two cages and a voice, as the words say.
    expect(after.map(({ name }) => name).sort()).toEqual([
      'Cracked vox humana',
      'Cricket cage',
      'Mine cage signal',
      'Vox under glass',
    ])
  }, 60_000)

  it.each([
    ['a chord harp after the Omnichord', 'Omnichord'],
    ['the TB-303 of the bank', 'TB-303'],
    ['as in Ableton', 'Ableton'],
    ['a slow piece like Eno would', 'Eno'],
    ['two old Moogs', 'Moogs'],
    ['a pre-Fairlight sound', 'Fairlight'],
    ['kMoogLadder', 'Moog'],
    ['vactrol_rise', 'vactrol'],
    ['the plug-ins of Native Instruments', 'Native Instruments'],
    ['the even keys of a DX-7', 'DX-7'],
    ['a voice through Auto-Tune', 'Auto-Tune'],
    ['after the Space\n * Echo', 'Space\n * Echo'],
  ])('finds the name in "%s"', (words, name) => {
    expect(othersNames(words).map((one) => one.name)).toEqual([name])
    expect(namedAfter(words)).toBe(true)
  })

  it('says on which line a name stands', () => {
    expect(othersNames('one\n// a Hammond\nthree, and\n// four with kHammondDrive')).toEqual([
      { name: 'Hammond', line: 2 },
      { name: 'Hammond', line: 4 },
    ])
  })

  it.each([
    'Ableton Link', // what the engine talks to
    'the clock of Ableton\n// Link',
    'enough', // a word that begins with one
    'beatless', // and one that begins with a name and an s
    'chopIn', // and one that is made of two
    'native instruments', // the engine's own, compiled
    'autoTune', // what is done to a recording
    'a hull against the fenders',
    'a well-tempered scale',
  ])('leaves "%s" alone', (words) => {
    expect(othersNames(words)).toEqual([])
  })

  it('knows the words that are a name only in what a sound is called', () => {
    expect(othersNames('The birds in a cage')).toEqual([])
    expect(namedAfter('Prepared piano, Cage')).toBe(true)
  })
})
