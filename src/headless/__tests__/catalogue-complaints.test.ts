// Whoever says what is wrong with a sound has that sound, and asks for what
// mends it. The same words said of a sound that is looked for ask for the sound.

import { describe, expect, it } from 'vitest'

import { catalogueEntries } from '../catalogue/entries'
import { searchCatalogue } from '../catalogue/search'
import { type CatalogueHit } from '../catalogue/types'

const bank = catalogueEntries()
const hitsFor = (text: string): readonly CatalogueHit[] => searchCatalogue(bank, { text }).hits
/** A hit as it would be written. */
const named = ({ entry: { id, preset = '' } }: CatalogueHit): string => `${id} ${preset}`

describe('what is said to be wrong with a sound', () => {
  it.each([
    // It is so, of a sound that is there already.
    ['the bass is muddy', /mud|firm|rumble|high-pass/i],
    ['my voice sounds dry and naked', /room|hall|plate|chamber/i],
    ['everything sounds flat and narrow', /wide|width|spread/i],
    ['my guitar is mono', /^(?!.*(?:mono|narrow)).*(?:wid|spread)/i],
    ['it is all mono, open it up', /^(?!.*(?:mono|narrow)).*(?:wid|spread)/i],
    ['the guitar is boring, make it move', /chorus|phaser|tremolo|sway|drift|current|rotary/i],
    ['my synth is thin, make it fat', /thick|warm|weight|double|octave|large/i],
    ['the singer is out of tune', /snap-to-key|in the key|scale/i],
    ['the strings sound fake', /tape|reel|vibrato|room/i],
    ['the synth sounds cheap', /tape|reel|warm|vibrato|room/i],
    ['the snare hurts my ears', /tamer|harsh|eased|low-pass|shade/i],
    ['the vocals sound thin, harsh and far away', /thick|warm|weight|tamer|harsh|close|double/i],
    ['vocals are a little boxy', /mud|firm|rumble|high-pass|tamer/i],
    ['it hurts my ears', /tamer|harsh|eased|low-pass|shade/i],
    ['it sounds sterile', /warm|tape|tube|valve|grit|reel/i],
    ['the drums sound like cardboard', /mud|firm|rumble|high-pass|tamer/i],
    ['my guest sounds like he is in a bathroom', /de-reverb|clos/i],
    ['the guitars sound as if they were recorded in a church', /de-reverb|clos/i],
    ['the vocal sounds like it is in a cave', /de-reverb|clos/i],
    ["there's a buzz on the guitar", /de-hum/i],
    ['the mix is getting muddy', /mud|firm|rumble|high-pass/i],
    ['keep the bass from getting muddy', /mud|firm|rumble|high-pass/i],
    ['the piano comes out harsh', /tamer|harsh|eased|low-pass|shade/i],
    ['the kick boomy', /mud|firm|rumble|high-pass/i],
    ['the drums come across as weak', /comp|squash|punch|strike|attack|crunch|limiter/i],
    ["I don't want it to sound muddy", /mud|firm|rumble|high-pass/i],
    ["the piano shouldn't sound harsh", /tamer|harsh|eased|low-pass|shade/i],
    ["this shouldn't be muddy", /mud|firm|rumble|high-pass/i],
    ["the kick won't cut through the mix", /clarity|presence|forward/i],
    ['the guitar is thin and clicky', /thick|warm|weight|double|octave|large/i],
    // It is too much so.
    ['it is too clean', /warm|tape|tube|valve|grit|drive|reel/i],
    ['the piano is too bright', /shade|dark|low-pass|tamer/i],
    ['some words of the singer are too loud and others too soft', /comp|limiter|level|fader/i],
    ['the footsteps are too loud', /comp|limiter|back|level|fader/i],
    ['my drums are too clean', /warm|tape|tube|valve|grit|crunch|reel/i],
    ['the reverb is too much', /de-reverb/i],
    ['the reverb on the voice is too much', /de-reverb/i],
    ['in the chorus the reverb is too much', /de-reverb/i],
    ['the voice is good but the reverb is too much', /de-reverb/i],
    ['the kick is too long', /gate/i],
    ['the reverb is too long', /de-reverb|small|tight|short/i],
    ['the voice is drowned in reverb', /de-reverb/i],
    ['the vocal is swallowed by the guitars', /duck|clear|presence|clarity/i],
    ['the voice gets covered by the pads', /duck|clear|presence|clarity/i],
    ['the organ covers the choir', /duck|clear|presence|clarity/i],
    ['the guitars mask the singer', /duck|clear|presence|clarity/i],
    ['the drums bury the piano', /duck|clear|presence|clarity/i],
    ['the synth hides the voice', /duck|clear|presence|clarity/i],
    ['the strings are too loud', /comp|limiter|back|level|fader/i],
    ['vocals too loud', /comp|limiter|back|level|fader/i],
    // There is too much of something in it.
    ['too many s sounds in the voice', /de-ess/i],
    ['there is a hum on my recording', /de-hum/i],
    ["there's a click at the start of my recording", /de-click/i],
    ['my recording is full of noise', /de-noise|noisy/i],
    ['too much reverb on the vocals', /de-reverb/i],
    ['I can hear the room too much', /de-reverb|clos/i],
    ['remove the reverb from the voice', /de-reverb/i],
    ['remove the hum from the guitar and the bass', /de-hum/i],
    ['make the drums less boomy', /mud|firm|rumble|high-pass|subsonic/i],
    ['take the boom out of the kick', /mud|firm|rumble|high-pass|subsonic/i],
    ['fix the muddy low end', /mud|firm|rumble|high-pass|subsonic/i],
    ['I need something against a muddy bass', /mud|firm|rumble|high-pass|subsonic/i],
    ['something against hiss', /de-noise|noisy|gate/i],
    ['a plugin against hiss, hum or crackle', /de-noise|de-hum|gate/i],
    ['the reverb is muddy', /mud|firm|rumble|high-pass|subsonic/i],
    // It has none of something.
    ['the drums have no punch', /comp|squash|punch|strike|attack|crunch|limiter/i],
    ['the drums have no punch and no weight', /^iron-weight .*(?:comp|crunch|limiter)/i],
    ['my drums have neither punch nor weight', /^iron-weight .*(?:comp|crunch|limiter)/i],
    ['the voice is neither clear nor loud', /clarity|presence|sparkle|open|air|bright/i],
    ['my kick has no weight', /weight|low|sub|warm|deep/i],
    ['the voice has no ambience', /ambience|room|hall|plate|chamber/i],
    ['the piano is not bright enough', /bright|sparkle|air|presence|open|sheen/i],
    ['my voice lacks body', /warm|body|weight|thick|low/i],
    ['not enough bass', /weight|low|sub|warm|deep/i],
    ['there is barely any bass in my mix', /weight|low|sub|warm|deep/i],
    ['the vocals sound thin instead of full', /thick|warm|weight|double|octave|large/i],
    ['no punch in the drums', /comp|squash|punch|strike|attack|crunch|limiter/i],
    ['the voice is not clear', /clarity|presence|sparkle|open|air|bright/i],
    ["the vocal isn't loud enough", /comp|limiter|level|louder|lift/i],
    ['not loud enough', /comp|limiter|level|louder|lift/i],
    ['not dark enough', /shade|low-pass/i],
    ['the kick is all click and no body', /warm|body|weight|thick|low/i],
    ['could it be a bit darker', /dark|shade|low-pass/i],
    ['the voice could use some air', /air|presence|open|sparkle/i],
    // A word for nothing but what is wrong says so by itself, and wherever in the sound it is.
    ['boring', /chorus|current|phaser|tremolo|rotary|drift/i],
    ['sibilant', /de-ess/i],
    ['the s sounds are harsh', /de-ess/i],
    ['the esses are too loud', /de-ess/i],
    ['my singer is too loud on the s sounds', /de-ess/i],
    ['the violin screeches', /tamer|harsh|eased|low-pass|shade/i],
    ['the cymbals are killing my ears', /tamer|harsh|eased|low-pass|shade/i],
    ['the whole thing feels small', /wid|spread|large|thick/i],
    ['there is a whistle in my recording', /eased|tamer|hum/i],
    ['there is a beep in the background of my recording', /eased|tamer|hum/i],
    ["the guitar and the voice are in each other's way", /duck|stack|presence|clarity/i],
    // What can as well be wanted is not, where it is called ugly.
    ['the snare has an ugly ring', /eased|tamer|gate/i],
    ['the guitar has an annoying buzz', /de-hum/i],
    ['my synth has a weird whine', /eased|tamer|de-hum|gate/i],
    ["there's an awful click when the bass starts", /de-click/i],
    ['the drums sound like they were recorded in a box', /mud|firm|rumble|high-pass|tamer/i],
    // There is to be more or less of a part of it.
    ['boost the highs', /presence|open|sparkle|edge|clarity/i],
    ['lift the top end a little', /presence|open|sparkle|edge|clarity/i],
    ['turn up the bass', /weight|low|sub|warm|deep/i],
    ['turn the bass down', /mud|firm|rumble|high-pass|subsonic/i],
    ['cut the low end', /mud|firm|rumble|high-pass|subsonic/i],
    ['roll off the top', /shade|low-pass/i],
    ['lower the treble', /shade|low-pass/i],
    ['bring out the attack of the snare', /comp|squash|punch|strike|attack/i],
    ['something that cuts the lows', /mud|firm|rumble|high-pass|subsonic/i],
    ['take off some of the highs', /shade|low-pass/i],
    ['take the highs out of the piano', /shade|low-pass/i],
    ['get the mud out of the mix', /mud|firm|rumble|high-pass|subsonic/i],
    ['get the breaths out of the vocal', /gate/i],
    ['get rid of the breaths in the vocal', /gate/i],
    ['filter out the hum', /de-hum/i],
    ['clean up the low end', /mud|firm|rumble|high-pass|subsonic/i],
    ['take the low end out', /mud|firm|rumble|high-pass|subsonic/i],
    ['dial out the harshness', /tamer|harsh|eased|low-pass|shade/i],
    ['quieten the hiss', /de-noise|noisy|gate/i],
    ['silence the hum', /de-hum/i],
    ['kill the hum', /de-hum/i],
    ['quiet the breaths between the lines', /gate/i],
    ['fewer highs', /shade|low-pass/i],
    ['bring the highs out', /presence|open|sparkle|edge|clarity/i],
    ['something to tame the highs', /shade|low-pass/i],
    ['I need something to boost the bass', /weight|low|sub|warm|deep/i],
    ['something that adds air to a voice', /air|presence|open|sparkle/i],
    ['the top end is missing', /presence|open|sparkle|edge|clarity/i],
    ['the bottom is missing', /warm|body|weight|thick|low/i],
    ['more room on the snare', /room/i],
    ['bring the room up on the drums', /room/i],
    ['boost the room a little', /room/i],
    // It is to become so, and is not yet.
    ['make it darker', /shade|low-pass/i],
    ['darken the strings', /shade|low-pass/i],
    ['a bit darker please', /shade|low-pass/i],
    ['I want the piano to be darker', /shade|low-pass/i],
    ['soften the cymbals', /soft|shade|eased|low-pass/i],
    ['make the strings smoother', /soft|shade|eased|tamer|low-pass/i],
    ['make the guitar crisper', /presence|open|sparkle|edge|clarity/i],
    ['make the voice sound clear', /presence|open|sparkle|edge|clarity/i],
    ['make the voice clearer', /presence|open-top|sparkle|edge|clarity/i],
    ['make the bass heavier', /weight|warm|thick|sub octave|large/i],
    ['make the pad lighter', /mud|high-pass|firm/i],
    ['make it quieter', /back|comp|tucked|limiter|lower/i],
    ['make the bass tighter', /comp|squash|strikes|firm|gate/i],
    ['make it more aggressive', /grit|valve|bite|drive/i],
    ['make the pad livelier', /chorus|current|phaser|tremolo|rotary|drift/i],
    ['bring the piano forward', /clos|forward/i],
    ['push the drums back', /back|far|distance|across/i],
    ['the vocal needs to sit further back', /steps back/i],
    ['the voice needs to come forward', /clos|forward/i],
    ['the lead needs to be up front', /clos|forward/i],
    ['the strings could go back a bit', /steps back/i],
    ['the guitar should sit behind the voice', /steps back/i],
    ['the piano is too far forward', /steps back/i],
    ['the voice is too far away', /clos|forward/i],
    ['make it a lot cleaner', /noise|mud|gate|stack/i],
    ['make it deeper', /octave|weight|low|deep|large/i],
    ['make it less warm', /mud|firm|rumble|high-pass|subsonic/i],
    ['make it not so wide', /narrow|mono|middle/i],
    ['make the strings airier', /air|presence|open|sparkle/i],
    ['make the voice higher', /octave|pitch/i],
    ['make it move', /chorus|current|phaser|tremolo|rotary|drift/i],
    ['put the choir in the background', /back|far|distan|across/i],
    // By one word for both.
    ['soften the voice', /soft|shade|eased|low-pass/i],
    ['sharpen the guitar', /presence|open|sparkle|edge|clarity/i],
    ['deepen the voice', /octave|weight|low|large/i],
    ['liven up the pad', /chorus|current|phaser|tremolo|rotary|drift/i],
    ['take some weight off the piano', /mud|high-pass|firm/i],
    // Of no sound that is named, or of a part of one.
    ['make the sound brighter', /presence|open|sparkle|edge|clarity/i],
    ['something to make a sound darker', /shade|low-pass/i],
    ['darken the mix', /shade|low-pass/i],
    ['something to brighten the mix', /presence|open-top|sparkle|edge|clarity/i],
    ['lengthen the tail', /long|hall|plate/i],
    ['a longer tail', /long|hall|plate/i],
    ['tighter low end', /comp|squash|strikes|firm|gate/i],
    ['make the snare sound huge', /vast|hall|cathedral|nave/i],
    ['make the voice drier', /de-reverb|clos/i],
    // What makes a room is asked for itself, and an echo is darker by its own.
    ['make it echo', /echo|delay|repeats/i],
    ['make two voices sound like they are in one room', /room/i],
    ['an echo that comes back, darker', /echo|canon|repeats|prism/i],
  ])('is mended by an effect: %s', (text, mends) => {
    const hits = hitsFor(text)
    expect(hits.slice(0, 3).map(({ entry }) => entry.kind)).toEqual(['effect', 'effect', 'effect'])
    expect(hits.slice(0, 3).map(named).join(', ')).toMatch(mends)
  })

  it('says with each hit what it is against', () => {
    expect(hitsFor('it is too clean')[0].why[0]).toMatch(/^too clean: named /)
    expect(hitsFor('the bass is muddy')[0].why[0]).toMatch(/^muddy: named /)
    expect(hitsFor('the drums have no punch')[0].why[0]).toMatch(/^no punch: named /)
  })

  it('is none, where a word for it can as well be wanted and nothing is said of it', () => {
    expect(named(hitsFor('a washy sound')[0])).toMatch(/wash/i)
    expect(named(hitsFor('a nasty bass')[0])).toMatch(/driven|growl/i)
    expect(named(hitsFor('something with too much reverb')[0])).not.toMatch(/de-reverb/)
  })

  it('is mended by no sound, so where one is asked for the words are only words', () => {
    const text = 'the strings are out of tune'
    const { hits, unused } = searchCatalogue(bank, { text, kind: 'sound' })
    expect(unused).toEqual([])
    expect(named(hits[0])).toMatch(/detuned strings/i)
  })

  it('is what is said of a sound, where an effect is asked for', () => {
    const { hits } = searchCatalogue(bank, { text: 'a harsh flute', kind: 'effect' })
    expect(named(hits[0])).toMatch(/tamer|eased/i)
    expect(hits[0].meets).toBeGreaterThan(0.5)
  })

  it('leaves no word of it over', () => {
    for (const text of [
      'it is too clean',
      'too many s sounds in the voice',
      'the drums lack punch',
    ])
      expect(searchCatalogue(bank, { text }).unused, text).toEqual([])
  })

  it.each([
    // Somebody looks for a sound that is like that, or is not.
    'a piano that is not too bright',
    'a lead that is loud',
    'a muddy bass',
    'a bass that is deep but not muddy',
    'a bland piano',
    'a modern pad',
    'a thin lonely violin',
    'a choir, slow and not too loud',
    'strings with less vibrato',
    "a flute that shouldn't sound breathy",
    'rain against a window',
    'a pad that is neither bright nor dark',
    'a less bright piano',
    'a darker piano',
    'a lower buzz',
    'the bell has a nice ring',
    'quiet breathing',
    'kill the lights',
    'something darker than a cello',
    'I need something darker',
    'make a sound like a church bell',
    'I need a piano, the one I have is too bright',
    'a snare that is tight and dry',
    'a voice that sounds like it is in a cave',
    'I need something boomy',
    // It says where, and what is there.
    'it was too dark to see, then a wolf howls',
    'it is too quiet in the forest, I need birds',
    'too quiet in the forest',
    'there should be a little sparkle when the star appears',
    'the engine is too hot and it hisses',
    'an old saloon, the piano is out of tune',
    'the bell sounds in the old church',
    'the piano plays under a soft hiss',
    // It says what something does, or how somebody is.
    'the hero is weak and tired',
    'the snake is hissing',
    'two cats are fighting',
    'the door is squeaking',
    'hide the treasure',
    // Something is lacking, and it is a sound.
    'the song needs a bass',
    'the song has no drums, I need a kit',
    'no drums, just bass',
    'a guitar with no effects',
  ])('is no complaint, where a sound is asked for: %s', (text) => {
    expect(hitsFor(text)[0].entry.kind).not.toBe('effect')
  })
})
