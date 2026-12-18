// The requests that were kept aside. Two language models that had seen nothing of what
// ships wrote down what they would ask for, each with the families that would answer it,
// and the words of the search were chosen without these. They stand here as they were
// written, slips and all, to tell a search that got worse. A word that is added for one
// of them alone makes their share say less: what it is held to is what nobody foresaw.

import { describe, expect, it } from 'vitest'

import { catalogueEntries } from '../catalogue/entries'
import { searchCatalogue } from '../catalogue/search'
import { type CatalogueFamily } from '../catalogue/types'

const KEPT_ASIDE: readonly (readonly [request: string, fits: readonly CatalogueFamily[]])[] = [
  ['rain on the skylight', ['weather']],
  ['dread', ['drone', 'strings', 'texture']],
  ['seventies string machine', ['strings', 'pad']],
  ['I need something still and a bit holy to improvise over.', ['drone', 'organ', 'voice', 'pad']],
  ['old lift coming up to our floor', ['machines']],
  ['blackbird, last one singing', ['creatures']],
  ['bass clarinet', ['wind']],
  ['The title comes up and I need one enormous low boom.', ['impacts', 'transitions']],
  ['striking a match in the dark', ['fire', 'objects']],
  ['just brushes, going round and round on the snare', ['drums']],
  ['old man on a bench playing accordian', ['organ']],
  ['waves dragging the pebbles back', ['water', 'places']],
  ['shimmer', ['texture', 'pad', 'space']],
  ['tapestop', ['transitions', 'colour']],
  ['fridge', ['machines']],
  ['muted trumpet, 3am', ['wind']],
  ['monster, but more sad than angry', ['creatures']],
  ['tanpura', ['drone', 'plucked']],
  ['theatre just before the lights go down', ['places', 'people']],
  ['rubbery synth bass', ['bass']],
  ['campfire nearly out', ['fire']],
  ['the bing-bong before an airport announcement', ['interface', 'bell']],
  ['the bit after the record ends and nobody gets up', ['texture', 'colour']],
  ['dying flourescent tube', ['machines']],
  ['nylon guitar, gray and lazy', ['plucked']],
  ['backwards cymbal into the chorus', ['transitions', 'drums']],
  ['dripping tap', ['water']],
  ['dark plate', ['space']],
  ['vibes with the motor on', ['bell']],
  ['purr', ['creatures']],
  ['1960s computer thinking', ['machines', 'interface']],
  ['Her head goes under and it all goes muffled.', ['water', 'transitions', 'colour']],
  ['barn on fire', ['fire']],
  ['granular guitar, just hanging there', ['texture', 'pad']],
  ['wind under the door', ['weather']],
  ['jumpscare', ['transitions', 'impacts']],
  ['wet finger round a wine glass', ['bell', 'pad']],
  ['big slow clock', ['objects', 'machines']],
  ['shout across a canyon and wait', ['echo', 'space']],
  ['harbour in fog', ['places', 'water', 'machines']],
  ['something warm to sit under a sad conversation', ['pad', 'strings', 'drone']],
  ['dark hum that never ends', ['drone', 'pad']],
  ['tinkly music box for a lullaby', ['bell']],
  ['guitar you pick with fingers', ['plucked']],
  ['closed hi-hat', ['drums']],
  ['make it sound like an old cassette', ['colour']],
  ['shimmery sparkly cloud', ['texture', 'pad']],
  ['crackly vinyl bed', ['texture', 'colour']],
  ['big gong hit', ['bell']],
  ['wine glass ringing', ['bell']],
  ['accordian', ['organ']],
  ['spooky whispering voices', ['voice', 'texture']],
  ['synth that plays like a piano but weirder', ['keys']],
  ['low bowed rumble', ['bass', 'drone', 'strings']],
  ['someone blowing across a bottle', ['wind']],
  ['concert hall reverb', ['space']],
  ['angelic', ['pad', 'voice', 'strings']],
  ['slow swell of strings for the big reveal', ['strings', 'pad']],
  ['ping pong delay', ['echo']],
  ['click for a button', ['interface']],
  ['door creaking open slowly', ['objects']],
  ['keys jingling in a pocket', ['objects', 'people']],
  ['heavy scared breathing', ['people']],
  ['monster growl', ['creatures']],
  ['crickets at night', ['creatures', 'places']],
  ['rain on a tin roof', ['weather']],
  ['dripping tap in a quiet kitchen', ['water']],
  ['someone jumping into a pool', ['water']],
  ['a whole house burning', ['fire']],
  ['fan humming in the corner', ['machines']],
  ['fire alarm', ['machines']],
  ['retro computer starting up beeps', ['machines', 'interface']],
  ['huge explosion', ['impacts']],
  ['heavy thud like something big landed', ['impacts']],
  ['whoosh for a scene change', ['transitions']],
  ['forest at night', ['places']],
  ['city street with traffic', ['places', 'machines']],
  ['notificaton ping', ['interface']],
  ['something falling off a shelf', ['objects', 'impacts']],
  ['audience clapping', ['people']],
  ['gloopy squelchy bubbles', ['water']],
]

describe('requests that nobody tuned the search for', () => {
  it('bring something of the kind that was meant among the first eight, nine times in ten', () => {
    const bank = catalogueEntries()
    const missed = KEPT_ASIDE.filter(([text, fits]) => {
      const { hits } = searchCatalogue(bank, { text, limit: 8 })
      return !hits.some(({ entry }) => fits.includes(entry.family))
    }).map(([text]) => text)
    const share = 1 - missed.length / KEPT_ASIDE.length
    expect(share, `these bring nothing of it: ${missed.join(', ')}`).toBeGreaterThanOrEqual(0.9)
  }, 120_000)
})
