// What the folders of a sound are read as before its name is: the number of a machine that
// is a bass elsewhere, and the word for a kind of file that is a style of music elsewhere.

import { type Part } from './name-parts'

/** The number of the best-known machine of drums, which by itself is the bass that it plays. */
const MACHINE = '808'
const KIT = new Set(['kit', 'kits'])

/**
 * A folder of the one-shots of that machine, or of its kit, holds all of its drums, and no
 * basses alone: "Tape 808 One Shots". One that has a word for a bass, or for another thing,
 * is of that.
 */
export function asMachine(part: Part): Part {
  const [number, ...others] = part.families
  const isOfAll = part.loop?.value === false || part.pieces.some(({ low }) => KIT.has(low))
  if (number?.word !== MACHINE || others.length > 0 || !isOfAll) return part
  const { word, at, end } = number
  return {
    ...part,
    families: [],
    groups: [...part.groups, { group: 'drums', weight: 1, word, at, end }],
    tags: [...part.tags, { word, at }],
  }
}

/** Kinds of files, and what an acid sound is a kind of. */
const FILES = /^(?:wave?|aiff?|flac|rex|rx2)$/i
const STYLES = /^(?:house|techno|trance|jazz|bass|basses|lines?|synths?|303|tb)$/i

/**
 * The name of a folder without the word that says for which program its files were cut: the
 * one in "ACID WAV" and in "ACID Loops" is no style. An acid bass is one, and so is what lies
 * in "Acid Loops", which can be of that.
 */
export function withoutFormat(folder: string): string {
  if (!/acid/i.test(folder)) return folder
  // The words, with what stands between two of them.
  const all = folder.split(/([^\p{L}\d]+)/u)
  const isFormat = (word: string, i: number): boolean => {
    if (word.toLowerCase() !== 'acid') return false
    const [before, after] = [all.at(i - 2) ?? '', all.at(i + 2) ?? '']
    const isProgram = word === 'ACID' && /^[Ll]oops?$/.test(after)
    return FILES.test(after) || (i > 1 && FILES.test(before) && !STYLES.test(after)) || isProgram
  }
  return all.filter((word, i) => !isFormat(word, i)).join('')
}
