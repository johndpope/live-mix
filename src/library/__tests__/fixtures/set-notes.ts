// The pitched one-shots of the labelled set: which preset of which instrument,
// at which keys.
//
// How they were chosen, before anything was there to hear them with. Every
// instrument of the package that answers one key with one note at that key's
// pitch is here once, which leaves out the kits, the samplers, weather and
// noise, the drones, and the instruments that play a chord, walk, or sing over
// or under their key. Of each it is the preset nearest to what a sample pack
// holds: close, dry or in a small room, with no note maker and no echo. A
// preset with a tone an octave under its key as loud as the key itself was
// passed over for another of the same instrument, since nobody could say which
// of the two it should be called by. Those with a softer one are in. The keys
// lie where the instrument is at home, two or three to each, and between them
// they are all twelve of the octave.

import { type SoundFamily } from '../../types'
import { bankPatch, type SetRecipe, struck } from './set-recipe'

type Line = readonly [preset: string, family: SoundFamily, holdSec: number, ...notes: number[]]

const LINES: readonly Line[] = [
  ['close-felt-piano', 'piano', 0.9, 34, 58, 79],
  ['dark-wood-upright', 'piano', 0.6, 43, 67],
  ['piano-under-the-lid', 'piano', 0.7, 48, 73],
  ['dry-booth-tines', 'keys', 0.6, 41, 62, 76],
  ['slow-accord-almost-a-piano', 'keys', 0.8, 42, 63],
  ['dead-stop-keys', 'keys', 0.6, 53, 70],
  ['dry-brush-quill-small-room', 'keys', 0.5, 51, 67],
  ['common-air-paper-cradle', 'keys', 0.9, 48, 64],
  ['turned-time-keys-small-room', 'keys', 0.6, 55, 72],
  ['bare-felt-strike', 'keys', 0.7, 39, 58],
  ['ridge-lines-felt-attic', 'keys', 0.7, 49, 68],
  ['returning-wave-window-glass', 'keys', 0.6, 57, 74],
  ['bronze-vowels-felt-on-tape', 'keys', 0.7, 46, 62],
  ['climbing-gong-plate-keys-room', 'keys', 0.6, 54, 71],
  ['setting-glass-quench-small-plate', 'keys', 0.5, 61, 76],
  ['glass-bell-plate', 'bell', 0.4, 65, 82],
  ['near-ice-pings', 'bell', 0.2, 72, 89],
  ['stopped-glass-four', 'bell', 0.3, 69, 85],
  ['tierce-bells-handbells-on-tape', 'bell', 0.5, 62, 77],
  ['short-wood-marimba', 'mallet', 0.2, 53, 72],
  ['concert-xylophone', 'mallet', 0.2, 68, 86],
  ['handpan-up-close', 'mallet', 0.3, 50, 65],
  ['gate-thumb-piano', 'mallet', 0.3, 60, 75],
  ['close-pizzicato', 'pluck', 0.2, 46, 63],
  ['small-harp-room', 'pluck', 0.5, 43, 70],
  ['plain-zither-plate', 'pluck', 0.5, 52, 69],
  ['wire-lantern-koto-paper-room', 'pluck', 0.4, 56, 73],
  ['pluck-and-plate', 'pluck', 0.8, 50, 66],
  ['flatpick-chamber', 'guitar', 0.8, 40, 57, 71],
  ['thumb-picked-steel', 'guitar', 0.8, 45, 64],
  ['bridge-pickup-plate', 'guitar', 0.8, 47, 66],
  ['round-ladder-bass', 'bass', 0.6, 28, 43],
  ['thumbed-neck-bass', 'bass', 0.6, 31, 42],
  ['pure-sine-sub-floor', 'bass', 0.8, 29, 36],
  ['round-fm-knock', 'bass', 0.5, 33, 45],
  ['acid-soft-dark-line', 'bass', 0.5, 30, 40],
  ['night-drum-spoken-low', 'bass', 0.5, 36, 48],
  ['closed-eyes-reed-gives-out', 'bass', 0.8, 35, 47],
  ['quartet-on-ee', 'choir', 1.2, 51, 63],
  ['small-chamber-organ', 'organ', 0.9, 48, 61, 74],
  ['flute-small-room', 'winds', 0.9, 67, 81],
  ['tongued-clarinet', 'winds', 0.7, 55, 70],
  ['flame-organ-candle-flute-chapel', 'winds', 1, 60, 78],
  ['rose-window-reed-by-the-wall', 'winds', 0.9, 53, 65],
  ['open-trumpet-solo', 'brass', 0.7, 58, 71],
  ['hand-horn-light-in-the-middle', 'brass', 0.8, 46, 60],
  ['aurora-quick-brass-section', 'brass', 0.5, 49, 62],
  ['close-solo-strings', 'strings', 1, 50, 69],
  ['viola-rank-room', 'strings', 1.2, 54, 68],
  ['saw-table-strings', 'strings', 1.2, 56, 73],
  ['brisk-tape-strings', 'strings', 0.7, 44, 65],
  ['close-bow', 'strings', 1, 44, 59],
  ['soft-brass-pad', 'pad', 1.4, 52, 64],
  ['dusk-soft-brass', 'pad', 1.3, 45, 59],
  ['gathered-unison', 'pad', 1.4, 47, 66],
  ['bent-blade-soprano-long-plate', 'lead', 1.1, 66, 80],
]

export const noteRecipes = (): SetRecipe[] =>
  LINES.flatMap(([preset, family, holdSec, ...notes]) =>
    notes.map((note) => ({
      is: { name: `${preset} at ${note}`, family, loop: false, note },
      patch: bankPatch(preset),
      play: struck(note, holdSec, 3),
      cut: true,
    })),
  )
