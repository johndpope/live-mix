// Every kind of layer there is, by its name.

import { type KindName } from '../types'
import { blown } from './blown'
import { burst } from './burst'
import { cymbal } from './cymbal'
import { humming } from './humming'
import { type Kind } from './kind'
import { played } from './played'
import { poured } from './poured'
import { recorded } from './recorded'
import { rubbed } from './rubbed'
import { scattered } from './scattered'
import { struck } from './struck'
import { tone } from './tone'
import { voiced } from './voiced'
import { walking } from './walking'

export const KINDS: Readonly<Record<KindName, Kind>> = {
  struck,
  cymbal,
  rubbed,
  scattered,
  burst,
  blown,
  poured,
  humming,
  walking,
  voiced,
  tone,
  played,
  recorded,
}
