// The letters on a picture. They are drawn here, five dots wide and seven
// high, so that a picture needs no font and looks the same everywhere. Twice
// or three times as large they can be read by a person and by a model that
// is shown the picture.

import { fill, type Sheet } from './png'

/** How wide and how high a letter is, and how far it is from one to the next, in its own dots. */
const WIDE = 5
const HIGH = 7
const NEXT = 6
/** The letters that stand lower than the others, and how much. */
const HANGING = 'gpqy'
const LOWER = 2

/** What stands for a letter there is none of, and for the rest of a text that is cut. */
const UNKNOWN = '□'
const CUT = '…'

/** Each letter over its dots. */
const DRAWN = `
A     B     C     D     E     F     G     H     I     J     K     L     M
.###. ####. .###. ###.. ##### ##### .###. #...# .###. ..### #...# #.... #...#
#...# #...# #...# #..#. #.... #.... #...# #...# ..#.. ...#. #..#. #.... ##.##
#...# #...# #.... #...# #.... #.... #.... #...# ..#.. ...#. #.#.. #.... #.#.#
##### ####. #.... #...# ####. ####. #.### ##### ..#.. ...#. ##... #.... #.#.#
#...# #...# #.... #...# #.... #.... #...# #...# ..#.. ...#. #.#.. #.... #...#
#...# #...# #...# #..#. #.... #.... #...# #...# ..#.. #..#. #..#. #.... #...#
#...# ####. .###. ###.. ##### #.... .###. #...# .###. .##.. #...# ##### #...#

N     O     P     Q     R     S     T     U     V     W     X     Y     Z
#...# .###. ####. .###. ####. .#### ##### #...# #...# #...# #...# #...# #####
##..# #...# #...# #...# #...# #.... ..#.. #...# #...# #...# #...# #...# ....#
##..# #...# #...# #...# #...# #.... ..#.. #...# #...# #...# .#.#. .#.#. ...#.
#.#.# #...# ####. #...# ####. .###. ..#.. #...# #...# #.#.# ..#.. ..#.. ..#..
#..## #...# #.... #.#.# #.#.. ....# ..#.. #...# #...# #.#.# .#.#. ..#.. .#...
#..## #...# #.... #..#. #..#. ....# ..#.. #...# .#.#. ##.## #...# ..#.. #....
#...# .###. #.... .##.# #...# ####. ..#.. .###. ..#.. #...# #...# ..#.. #####

a     b     c     d     e     f     g     h     i     j     k     l     m
..... #.... ..... ....# ..... ..##. .#### #.... ..#.. ...#. #.... .##.. .....
..... #.... ..... ....# ..... .#..# #...# #.... ..... ..... #.... ..#.. .....
.###. ####. .###. .#### .###. .#... #...# ####. .##.. ..##. #..#. ..#.. ##.#.
....# #...# #...# #...# #...# ###.. #...# #...# ..#.. ...#. #.#.. ..#.. #.#.#
.#### #...# #.... #...# ##### .#... .#### #...# ..#.. ...#. ##... ..#.. #.#.#
#...# #...# #...# #...# #.... .#... ....# #...# ..#.. #..#. #.#.. ..#.. #.#.#
.#### ####. .###. .#### .###. .#... .###. #...# .###. .##.. #..#. .###. #.#.#

n     o     p     q     r     s     t     u     v     w     x     y     z
..... ..... ####. .#### ..... ..... .#... ..... ..... ..... ..... #...# .....
..... ..... #...# #...# ..... ..... .#... ..... ..... ..... ..... #...# .....
####. .###. #...# #...# #.##. .#### ####. #...# #...# #...# #...# #...# #####
#...# #...# #...# #...# ##..# #.... .#... #...# #...# #...# .#.#. #...# ...#.
#...# #...# ####. .#### #.... .###. .#... #...# #...# #.#.# ..#.. .#### ..#..
#...# #...# #.... ....# #.... ....# .#..# #...# .#.#. #.#.# .#.#. ....# .#...
#...# .###. #.... ....# #.... ####. ..##. .#### ..#.. .#.#. #...# .###. #####

0     1     2     3     4     5     6     7     8     9     □     …     %
..#.. ..#.. .###. .###. ...#. ##### ..##. ##### .###. .###. ##### ..... ##..#
.#.#. .##.. #...# #...# ..##. #.... .#... ....# #...# #...# #...# ..... ##..#
#...# ..#.. ....# ....# .#.#. ####. #.... ...#. #...# #...# #...# ..... ...#.
#...# ..#.. ...#. ..##. #..#. ....# ####. ..#.. .###. .#### #...# ..... ..#..
#...# ..#.. ..#.. ....# ##### ....# #...# ..#.. #...# ....# #...# ..... .#...
.#.#. ..#.. .#... #...# ...#. #...# #...# ..#.. #...# ...#. #...# ..... #..##
..#.. .###. ##### .###. ...#. .###. .###. ..#.. .###. .##.. ##### #.#.# #..##

.     ,     :     ;     -     +     =     _     /     #     &     '     "
..... ..... ..... ..... ..... ..... ..... ..... ....# .#.#. .##.. ..#.. .#.#.
..... ..... .##.. .##.. ..... ..#.. ..... ..... ....# .#.#. #..#. ..#.. .#.#.
..... ..... .##.. .##.. ..... ..#.. ##### ..... ...#. ##### #.#.. ..... .....
..... ..... ..... ..... .###. ##### ..... ..... ..#.. .#.#. .#... ..... .....
..... .##.. .##.. .##.. ..... ..#.. ##### ..... .#... ##### #.#.# ..... .....
.##.. ..#.. .##.. ..#.. ..... ..#.. ..... ..... #.... .#.#. #..#. ..... .....
.##.. .#... ..... .#... ..... ..... ..... ##### #.... .#.#. .##.# ..... .....

(     )     [     ]     <     >     !     ?     *     |     ~     $     @
...#. .#... .###. .###. ...#. .#... ..#.. .###. ..... ..#.. ..... ..#.. .###.
..#.. ..#.. .#... ...#. ..#.. ..#.. ..#.. #...# ..#.. ..#.. ..... .#### #...#
.#... ...#. .#... ...#. .#... ...#. ..#.. ....# #.#.# ..#.. .#... #.#.. #.###
.#... ...#. .#... ...#. #.... ....# ..#.. ...#. .###. ..#.. #.#.# .###. #.#.#
.#... ...#. .#... ...#. .#... ...#. ..#.. ..#.. #.#.# ..#.. ...#. ..#.# #.##.
..#.. ..#.. .#... ...#. ..#.. ..#.. ..... ..... ..#.. ..#.. ..... ####. #....
...#. .#... .###. .###. ...#. .#... ..#.. ..#.. ..... ..#.. ..... ..#.. .###.
`

/** The dots of each letter, row by row: true where there is one. */
const LETTERS = new Map<string, readonly boolean[]>([[' ', []]])
for (const block of DRAWN.trim().split('\n\n')) {
  const [names, ...rows] = block.split('\n')
  for (let at = 0; at < names.length; at += NEXT) {
    const dots = rows.flatMap((row) => [...row.slice(at, at + WIDE)].map((dot) => dot === '#'))
    LETTERS.set(names[at], dots)
  }
}

/** Letters and signs that are no other one with an accent, and what is written for them. */
const ALSO: Readonly<Record<string, string>> = {
  ...{ ø: 'o', Ø: 'O', ł: 'l', Ł: 'L', đ: 'd', Đ: 'D', ð: 'd', Ð: 'D', ı: 'i' },
  ...{ æ: 'ae', Æ: 'AE', œ: 'oe', Œ: 'OE', ß: 'ss', þ: 'th', Þ: 'Th' },
  ...{ '‘': "'", '’': "'", '“': '"', '”': '"', '–': '-', '—': '-', '−': '-' },
  ...{ '♯': '#', '♭': 'b', '×': 'x' },
}

/**
 * A text in the letters there are: without its accents, on one line, and an
 * open square for whatever there is no letter for.
 */
export function lettersOf(text: string): string {
  const letters = [...text.normalize('NFC')].map((letter) => {
    if (LETTERS.has(letter)) return letter
    const plain = (ALSO[letter] ?? letter.normalize('NFKD'))
      .replace(/[\p{M}\p{Cf}]/gu, '')
      .replace(/\s/g, ' ')
    return [...plain].every((each) => LETTERS.has(each)) ? plain : UNKNOWN
  })
  return letters.join('')
}

/** How wide letters are when each of their dots is `size` by `size`. */
export const widthOf = (letters: string, size: number): number =>
  Math.max(0, (letters.length * NEXT - (NEXT - WIDE)) * size)

/** How high they are. */
export const heightOf = (size: number): number => HIGH * size

/** As much of them as there is room for, with three dots for the rest. Nothing where not even one letter would be left. */
export function cutTo(letters: string, room: number, size: number): string {
  const fit = Math.floor((room / size + NEXT - WIDE) / NEXT)
  if (letters.length <= fit) return letters
  return fit < 2 ? '' : letters.slice(0, fit - 1).trimEnd() + CUT
}

/** Writes letters, with the upper left corner of the first at `x` and `y` where it is a capital. */
export function write(
  sheet: Sheet,
  letters: string,
  x: number,
  y: number,
  size: number,
  colour: number,
): void {
  for (let n = 0; n < letters.length; n += 1) {
    const top = HANGING.includes(letters[n]) ? LOWER : 0
    LETTERS.get(letters[n])?.forEach((dot, i) => {
      if (!dot) return
      const across = n * NEXT + (i % WIDE)
      const down = top + Math.floor(i / WIDE)
      fill(sheet, x + across * size, y + down * size, size, size, colour)
    })
  }
}
