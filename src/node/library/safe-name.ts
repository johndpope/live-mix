// What somebody calls a sound or a library, as a name that is one on every disk:
// letters, digits, spaces and a few signs, and no path.

/**
 * The name of a file or a folder. An ending that `ending` finds is taken off.
 * `otherwise` is what it is called when nothing is left.
 */
export function safeName(name: string, ending: RegExp, otherwise: string): string {
  const signs = name
    .normalize('NFC')
    .replace(ending, '')
    .replace(/[^\p{L}\p{M}\p{N}_\-.,()&+#']+/gu, ' ')
    .replace(/^[. ]+/, '')
  const short = [...signs]
    .slice(0, 60)
    .join('')
    .replace(/[. ]+$/, '')
  // To Windows these are devices and no files, with any ending.
  return short.replace(/^(aux|con|nul|prn|(com|lpt)\d)(?=\.|$)/i, `$& ${otherwise}`) || otherwise
}
