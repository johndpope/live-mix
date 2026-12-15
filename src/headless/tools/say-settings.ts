// What can be set of a thing that comes with the package, in a line each: what
// is written for it, what it is where nothing is, and what it does to the
// sound. A device has controls, and a layer of a sound effect has handles.

import { type CatalogueControl } from '../catalogue'
import { listed } from '../names'
import { amount } from '../say'
import { type Handle } from '../sound'

const oneOf = (words: readonly string[]): string =>
  listed(
    words.map((word) => JSON.stringify(word)),
    'or',
  )

const range = (least: number, most: number, unit = ''): string =>
  `${amount(least)} to ${amount(most)}${unit === '' ? '' : ` ${unit}`}`

const value = (usual: string | number): string =>
  typeof usual === 'number' ? amount(usual) : usual

/** A control of an instrument or an effect. */
export function controlSaid(
  name: string,
  { says, least, most, usual, unit, words }: CatalogueControl,
): string {
  const takes = words ? oneOf(words) : range(least, most, unit)
  return `${name}, ${takes} (${value(usual)}): ${says}`
}

/** A handle of a layer. One that moves takes a list as well. */
export const handleSaid = (name: string, handle: Handle): string =>
  `${name}, ${takenBy(handle)}${'moves' in handle && handle.moves ? ', moves' : ''}: ${handle.says}`

function takenBy(handle: Handle): string {
  switch (handle.takes) {
    case 'amount': {
      const { least, most, unit, usual } = handle
      const said = typeof usual === 'number' ? amount(usual) : JSON.stringify(usual)
      return `${range(least, most, unit)} (${said})`
    }
    case 'word':
      return `${oneOf(handle.words)} (${handle.usual})`
    case 'pitch': {
      const { least, most, usual } = handle
      return `a note or ${range(least, most, 'Hz')} (${usual === undefined ? 'its own' : value(usual)})`
    }
    case 'flag':
      return `true or false (${handle.usual})`
    case 'text':
      return `${handle.what}${handle.needed ? ', needed' : ''}`
    case 'map':
      return 'a map'
  }
}
