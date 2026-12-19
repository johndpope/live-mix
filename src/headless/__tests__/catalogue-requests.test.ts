// What people ask for, in the words they use, on everything that ships: what is
// asked for is told apart from what is only said beside it.

import { describe, expect, it } from 'vitest'

import { FACTORY_PRESETS } from '../../dsp/factory'
import { catalogueEntries } from '../catalogue/entries'
import { searchCatalogue } from '../catalogue/search'

const bank = catalogueEntries()
/** The first eight for some words, as `id` or `id/preset`. */
const found = (text: string): string[] =>
  searchCatalogue(bank, { text }).hits.map(({ entry: { id, preset } }) =>
    preset === undefined ? id : `${id}/${preset}`,
  )
const familiesOf = (text: string): string[] =>
  searchCatalogue(bank, { text }).hits.map(({ entry }) => entry.family)

describe('what people ask the bank for', () => {
  it('is found with what they want it to go through', () => {
    const through = (text: string, limit: number) =>
      searchCatalogue(bank, { text, kind: 'sound', limit }).hits.map(
        ({ entry: { id, family } }) => {
          const { effects = [] } = FACTORY_PRESETS.find((preset) => preset.id === id) ?? {}
          return [family, ...effects.map(({ deviceId }) => deviceId)]
        },
      )
    const [first] = through('electric piano through a phaser', 1)
    expect(first).toEqual(expect.arrayContaining(['keys', 'phaser']))
    for (const used of through('a guitar with a spring reverb', 2)) {
      expect(used).toEqual(expect.arrayContaining(['plucked', 'spring-reverb']))
    }
  })

  it('is less of what there is too much of', () => {
    expect(familiesOf('the snare is too dry')[0]).toBe('space')
    const { hits } = searchCatalogue(bank, { text: 'the piano is too bright', limit: 4 })
    // An effect's brightness in the facts is by how much it changes that of a sound.
    for (const { entry } of hits) {
      expect(entry.kind).toBe('effect')
      expect(entry.facts?.brighter).toBeLessThan(0)
    }
  })

  it('is anything else, where all that is said is what it is not to be', () => {
    expect(familiesOf('not a piano')).not.toContain('keys')
    expect(familiesOf('anything but a piano')).not.toContain('keys')
  })

  it('is an instrument, and then how it is played', () => {
    for (const [text, name] of [
      ['double bass plucked', /upright/i],
      ['double bass slap', /upright/i],
    ] as const) {
      const [first] = searchCatalogue(bank, { text }).hits
      expect(`${first.entry.id} ${first.entry.preset}`, text).toMatch(name)
      expect(first.meets, text).toBeGreaterThan(0.8)
    }
  })

  it('is found by the name that everybody uses for it', () => {
    expect(familiesOf('808 bass')[0]).toBe('bass')
    expect(found('808 bass')[0]).toMatch(/sub/)
    expect(found('a carpenter at work')[0]).toBe('saw')
    expect(found('tambourine')).toContain('sleigh-bells')
    expect(found('theremin')[0]).toMatch(/sine|saw/)
    expect(found('all stops out')[0]).toMatch(/full organ/i)
    expect(found('human footsteps')).toEqual(found('footsteps'))
    expect(familiesOf('grand piano')[0]).toBe('keys')
    expect(found('grand piano')[0]).toMatch(/piano/)
    expect(found('an Irish whistle')[0]).toMatch(/recorder|flute/)
    expect(found('vhs')[0]).toMatch(/videotape/)
    expect(found('nervous strings')[0]).toMatch(/tremol|quiver|shiver|nervous|restless/i)
    expect(familiesOf('chiptune')[0]).toBe('wind')
    expect(familiesOf('make it sound like chiptune')[0]).toBe('colour')
    expect(found('a sweep up into the drop')[0]).toBe('riser')
    expect(found('a sweep down')[0]).toBe('downer')
    expect(found('explosion')[0]).toBe('explosion')
    expect(familiesOf('explosion')).toContain('impacts')
    expect(familiesOf('tape')[0]).toBe('colour')
    expect(found('someone types on a laptop')[0]).toBe('typing-key')
    expect(found('a woody percussion hit')[0]).toMatch(/wood/)
    expect(found('an ethnic string instrument')[0]).toMatch(/koto|zither|tanpura|gut/)
    expect(found("music for a children's app").slice(0, 3).join()).toMatch(/toy|music-box/)
    // In a large church a sound takes seconds to die away.
    for (const { entry } of searchCatalogue(bank, { text: 'cathedral', limit: 3 }).hits) {
      expect(entry).toMatchObject({ kind: 'effect', family: 'space' })
      expect(entry.facts?.tail).toBeGreaterThan(2)
    }
  })

  it.each([
    ['ride', 'ride-cymbal'],
    ['ride cymbal', 'ride-cymbal'],
    ['a jazz ride', 'ride-cymbal'],
    ['ride bell', 'ride-bell'],
    ['flat ride', 'flat-ride'],
    ['crash cymbal', 'crash-cymbal'],
    ['a choked crash', 'crash-choke'],
    ['splash cymbal', 'splash-cymbal'],
    ['cymbal swell', 'cymbal-swell'],
    ['cymbal roll', 'cymbal-swell'],
    ['a suspended cymbal with mallets', 'cymbal-swell'],
  ])('is a cymbal that is one, before the drum machine that has one: %s', (text, id) => {
    expect(found(text)[0]).toBe(id)
  })

  it('is a cymbal among other things of that name, and none that goes backwards', () => {
    for (const [text, id] of [
      ['crash', 'crash-cymbal'],
      ['splash', 'splash-cymbal'],
    ] as const) {
      const before = found(text).slice(0, found(text).indexOf(id) + 1)
      expect(before, text).toContain(id)
      expect(before.join(), text).not.toMatch(/kit|reverse/)
    }
    expect(found('cymbal').slice(0, 5).join()).not.toMatch(/kit|reverse|rewind/)
    // Those are still found by what they are called, and a car still crashes.
    expect(found('reverse cymbal')[0]).toBe('reverse-swell')
    expect(found('a car crash')[0]).toBe('car-crash')
  })

  it.each([
    ['monks', 'voice'],
    ['upright piano', 'keys'],
    ['whoosh', 'transitions'],
    ['big cinematic boom', 'transitions'],
    ['door bell', 'interface'],
    ['make the drums dirty', 'colour'],
    ['lo-fi', 'colour'],
    ['dusty electric piano', 'keys'],
    ['fiddle', 'strings'],
    ['sax', 'wind'],
    ['church organ', 'organ'],
    ['marching band', 'wind'],
    ['a hypnotic mallet loop', 'bell'],
    ['acoustic guitar', 'plucked'],
    ['rainstorm', 'weather'],
    ['someone walking on gravel', 'people'],
    ['spaceship engine', 'machines'],
    ['ping pong delay', 'echo'],
    ['huge reverb', 'space'],
    ['kitten', 'creatures'],
    ['sword fight', 'impacts'],
    ['bubbling water', 'water'],
    ['bonfire', 'fire'],
    ['vinyl crackle on everything', 'colour'],
    ['hi hats', 'drums'],
    ['tibetan bowls', 'bell'],
    ['white noise to fall asleep to', 'texture'],
    ['female vocal pad', 'pad'],
    ['low drone for a horror scene', 'drone'],
    // What a place has is not the place, however much of it is told.
    ['a forest with birds and a stream', 'places'],
    ['a cafe with cups and a coffee machine', 'places'],
    ['sewer ambience with drips and a low hum', 'places'],
    ['something scary under the bed', 'places'],
    // What a thing does is not the thing, and neither is where it does it.
    ['engine rumble', 'machines'],
    ['crowd roar', 'places'],
    ['snake hiss', 'creatures'],
    ['bass growl', 'bass'],
    ['kitchen clock ticking', 'machines'],
    ['dog barking outside', 'creatures'],
    ['footsteps upstairs', 'people'],
    ['a glass singing bowl', 'bell'],
    ['an old man mumbling prayers', 'voice'],
    // What is played on an instrument is that instrument.
    ["a kids' counting rhyme on a glockenspiel", 'bell'],
    // What is wanted is that there is less of it.
    ['take the mud out', 'colour'],
    ['remove the hum', 'colour'],
    ['make it less boxy', 'colour'],
    ['a recording with too much rumble', 'colour'],
    // What may be wrong with a sound can be wanted for itself.
    ['a click for the metronome', 'interface'],
    // What tells something is that, whatever sounds it.
    ['a confirm chime', 'interface'],
    ['an alarm bell', 'interface'],
    // How a thing is played is not what plays it.
    ['electric guitar arpeggio', 'plucked'],
    ['ukulele strum', 'plucked'],
    ['piano arpeggio', 'keys'],
    ['a flute blown hard', 'wind'],
    ['handpan tapped', 'bell'],
    ['piano strings scraped', 'keys'],
    ['vinyl noise bed', 'colour'],
    // The echo of a place is the place.
    ['bathroom echo', 'space'],
    ['the echo of a canyon', 'space'],
    // What the bank has not, beside its like.
    ['a donkey', 'creatures'],
    ['jackhammer', 'machines'],
    ['snoring', 'creatures'],
    ['chalk on a blackboard', 'objects'],
    ['an earthquake', 'impacts'],
    ['undo', 'interface'],
    ['quest complete', 'interface'],
    ['a dying fluorescent tube', 'machines'],
    ['a scream', 'creatures'],
    ['a baby crying', 'creatures'],
    ['an air horn', 'machines'],
    ['an enemy gets hit', 'people'],
    // A thing that has two names, or a name that two things have.
    ['telephone', 'interface'],
    ['toast', 'objects'],
    ['the metro', 'machines'],
    ['a glass bottle', 'water'],
    ['someone blowing across a bottle', 'colour'],
    // What a word stands for first comes before what it can stand for too.
    ['bright arpeggio pluck for a retro synth track', 'plucked'],
    // In many languages how a thing is comes after it.
    ['guitar electric', 'plucked'],
    ['bass slap', 'bass'],
    // What nobody had asked for yet.
    ['castanets', 'bell'],
    ['a rain stick', 'drums'],
    ['berimbau', 'plucked'],
    ['guitar with a slide', 'plucked'],
    ['a soft flute stop', 'organ'],
    ['con sordino', 'strings'],
    ['a short friendly sting for the start of the show', 'interface'],
    ['ambience: library, quiet', 'places'],
    ['bakery', 'places'],
    ['canary', 'creatures'],
    ['a panther', 'creatures'],
    ['a waiter drops a tray', 'objects'],
    ['speed up the drums', 'colour'],
    ['transient shaper', 'colour'],
    ['a wooden crate', 'objects'],
    ['a power cut', 'interface'],
    ['not enough money', 'interface'],
    ['something squeaky', 'objects'],
    ['a fifth above', 'colour'],
    ['you have a new friend request', 'interface'],
    ['metallic percussion that rings', 'bell'],
    ['the shield blocks a blow', 'impacts'],
    ['heavy curtains pulled open', 'people'],
  ])('%s: %s', (text, family) => {
    expect(familiesOf(text).slice(0, 3)).toContain(family)
  })

  it.each([
    ['I need a sound that could be used when a menu opens', 'interface'],
    ['could you perhaps find us a suitable piano for this?', 'keys'],
    ['we are going to have to wait for the last train', 'machines'],
    ['run the drums through a tape machine', 'colour'],
    ['drums recorded in a stairwell', 'drums'],
  ])('may be asked for in a whole sentence: %s', (text, family) => {
    const { hits, unused } = searchCatalogue(bank, { text })
    expect(hits[0].entry.family).toBe(family)
    expect(unused).toEqual([])
  })

  it.each([
    ['for the battle I need low brass', 'wind'],
    ['in a forest, a low flute', 'wind'],
    ['when the door opens, a soft chime', 'bell'],
    ['next door, someone plays the piano', 'keys'],
    ['on the beach at night a fire crackles', 'fire'],
    ['for a piano, an echo', 'echo'],
    ['the train has gone and the rain stops. I need warm strings', 'strings'],
    ['she tears up the letter, then something small on a piano', 'keys'],
    ['courtroom, gavel comes down', 'objects'],
    ['cathedral, choir singing', 'voice'],
    // What a spring makes of a sound is no place.
    ['spring reverb, surf', 'space'],
    // What is for a thing or in it is no less of it.
    ['a robot with a small motor', 'machines'],
    ['something for a door that opens', 'objects'],
    ['in a haunted house at night', 'places'],
    ['for the battle a big drum', 'drums'],
    ['it was too dark to see, then a wolf howls', 'creatures'],
  ])('is asked for, wherever it is said where and for what: %s', (text, family) => {
    expect(familiesOf(text)[0]).toBe(family)
  })

  it.each([
    ['something warm under the voice', 'voice'],
    ['something low and dark beneath the strings', 'strings'],
    ['something bright on top of the piano', 'keys'],
    ['a sparkling layer above my guitar', 'plucked'],
    ['something slow and gentle to go with the drums', 'drums'],
    ['a soft bed under the talking', 'people places voice'],
    ['something dark between the bass and the voice', 'bass voice'],
  ])('is none of what it is to go with: %s', (text, families) => {
    const { hits } = searchCatalogue(bank, { text })
    expect(hits[0].score).toBeGreaterThan(0.6)
    const first = hits.slice(0, 4).map(({ entry }) => entry)
    expect(first.map(({ kind }) => kind)).toEqual(Array(4).fill('sound'))
    // One of those may be as fit as any other.
    const such = first.filter(({ family }) => families.split(' ').includes(family))
    expect(such.length).toBeLessThan(2)
  })

  it('is none of that either, where a word beside it is one that nothing has', () => {
    const first = familiesOf('something warm and fluffy under the voice').slice(0, 3)
    expect(first).not.toContain('voice')
  })

  it('is what something is done to, though that is said to be under it', () => {
    expect(familiesOf('a bow drawn over the strings')[0]).toBe('strings')
    expect(familiesOf('fingers sliding over the strings')[0]).toBe('strings')
    // A bass is asked for here, and there is none yet.
    expect(familiesOf('something warm under a bass')[0]).toBe('bass')
  })

  it.each([
    ['a plane flies overhead', 'machines'],
    ['the train leaves', 'machines'],
    ['one cricket sings', 'creatures'],
    ['the ship sinks', 'objects'],
    ['the engine dies', 'machines'],
    ['an arrow flies', 'impacts'],
    ['the fire dies down', 'fire'],
    ['the sword hits the shield', 'impacts'],
    ['someone drops a plate', 'objects'],
    ['a man throws a coin', 'interface'],
    ['a monk strikes a bell', 'bell'],
    ['a soldier fires his gun', 'transitions'],
    ['a kid playing a toy piano', 'keys'],
    ['a kid kicks a can', 'objects'],
    ['a child bangs on a pot', 'objects'],
    ['a soldier opens the gate', 'objects'],
    ['a man dropping coins', 'objects'],
    ['kids throwing stones', 'impacts'],
    // As a story tells it.
    ['a man threw a coin', 'interface'],
    ['a monk struck a bell', 'bell'],
    ['a soldier opened the gate', 'objects'],
    ['one cricket sang', 'creatures'],
    ['a window broke upstairs', 'objects'],
    ['a book thrown on a desk', 'objects'],
    ['a plate thrown at a wall', 'objects'],
    ['a ball kicked against a wall', 'objects'],
    ['a can crushed in a hand', 'objects'],
    ['a monk strikes an old bell', 'bell'],
    ['someone claps slowly', 'people'],
    ['a skeleton falls apart', 'people'],
    ['a witch stirs a cauldron', 'water'],
    // What somebody plays is none of it.
    ['deep voices holding one note', 'voice'],
    // And what only looks like it is none.
    ['dry leaves in a garden', 'weather'],
    ['a swarm of flies', 'creatures'],
    ['a choir sings', 'voice'],
  ])('is who does it, and else what it is done to: %s', (text, family) => {
    expect(familiesOf(text)[0]).toBe(family)
  })

  it('is told of in the same way, whether it happens or is happening, or is for when it does', () => {
    const rain = found('rain hits the tent')
    expect(rain.slice(0, 3).join()).toMatch(/rain|patter/i)
    expect(found('rain is hitting the tent')).toEqual(rain)
    expect(found('a sound for when rain is hitting the tent')).toEqual(rain)
    expect(found('a man is hitting a pipe')).toEqual(found('a man hits a pipe'))
    // What it is made of is no more than that.
    expect(familiesOf('the drum is wood')[0]).toBe('drums')
  })

  it.each([
    ['in the kitchen a kettle whistles', 'machines'],
    ['in the rain a car passes', 'machines'],
  ])('is what is heard there, where the place is told before it: %s', (text, family) => {
    expect(familiesOf(text)[0]).toBe(family)
  })

  it('is a sound, where it is called a noise', () => {
    for (const such of [
      'a clicking',
      'a scraping',
      'a creaking',
      'a whooshing',
      'a bubbling',
      'a crackling',
    ])
      expect(found(`${such} noise`)[0], such).toBe(found(`${such} sound`)[0])
    for (const of of ['when you delete something', 'for a button', 'of a door'])
      expect(found(`a short noise ${of}`), of).toEqual(found(`a short sound ${of}`))
    for (const text of [
      'soft noise for sleeping',
      'noise that comes and goes like breathing',
      'noise under a pad',
      'tape noise',
      'a steady noise',
      'a loud noise',
    ])
      expect(found(text)[0], text).toMatch(/noise|hiss/)
  })

  it.each([
    ['the level is complete', 'interface'],
    ['the recording has stopped', 'interface'],
    ['the connection was lost', 'interface'],
    ['the upload has failed', 'interface'],
    ['card declined', 'interface'],
    ['a crowd gasps', 'places'],
  ])('is what is told, in however many words: %s', (text, family) => {
    expect(familiesOf(text)[0]).toBe(family)
  })

  it.each([
    ['the roar of a stadium when a goal is scored', 'places'],
    ['the hum of a fridge while someone types', 'machines'],
    ['the crackle of a fire as the door opens', 'fire'],
    ['the crackle of a fire, a dog', 'fire'],
  ])('is what a noise is of, and not what happens then: %s', (text, family) => {
    expect(familiesOf(text)[0]).toBe(family)
  })

  it.each([
    'fuzz lead',
    'tape chords',
    'dub stab',
    'delay arp',
    'cathedral chords',
    'rain chords',
    'chiptune lead',
    '8 bit melody',
  ])('is what notes are played as, whatever stands before it: %s', (text) => {
    expect(['pad', 'keys', 'plucked', 'wind']).toContain(familiesOf(text)[0])
  })

  it.each([
    // What is felt is as often said as a thing as it is as how one is.
    ...['hope', 'joy', 'pure joy', 'love', 'peace', 'fear', 'anger', 'rage', 'longing', 'grief'],
    ...['sorrow', 'pride', 'triumph', 'courage', 'wonder', 'panic', 'anxiety', 'heartbreak'],
    ...['danger', 'freedom', 'boredom', 'elegance', 'excitement', 'confusion', 'royal', 'fragile'],
    'hope after a long winter',
    'something that makes your skin crawl',
    'like being hugged',
    'as if someone is watching',
    'majestic',
    'angry',
  ])('is a sound for what is felt: %s', (text) => {
    const { hits, unused } = searchCatalogue(bank, { text })
    expect(unused).toEqual([])
    expect(hits.slice(0, 3).map(({ entry }) => entry.kind)).toEqual(['sound', 'sound', 'sound'])
  })

  it('is one thing or the other, and either is it', () => {
    const { hits } = searchCatalogue(bank, { text: 'a flute or a clarinet', limit: 4 })
    const names = hits.map(({ entry }) => entry.name).join()
    expect(names).toMatch(/flute/i)
    expect(names).toMatch(/clarinet/i)
    expect(hits.map(({ meets }) => meets)).toEqual([1, 1, 1, 1])
  })

  it('is one of those that are made to be heard once, where it is called a sound effect', () => {
    const { hits } = searchCatalogue(bank, { text: 'a sound effect for a ghost' })
    expect(new Set(hits.map(({ entry }) => entry.kind))).toEqual(new Set(['recipe']))
  })

  it('is empty as a sound is, and no empty room, where no place is named', () => {
    for (const text of ['cold and empty', 'bleak', 'desolate']) {
      const { hits, unused } = searchCatalogue(bank, { text })
      expect(unused, text).toEqual([])
      expect(hits[0].entry.kind, text).toBe('sound')
    }
    expect(found('an empty room').join()).toMatch(/room/)
  })

  it('is what notes are to be like, where that is an instrument', () => {
    expect(familiesOf('chords like an old church organ').slice(0, 3)).toEqual([
      'organ',
      'organ',
      'organ',
    ])
    expect(familiesOf('a stab like a string quartet')[0]).toBe('strings')
    expect(familiesOf('a pad like a choir')[0]).toBe('pad')
  })

  it('is what does not happen, where that is a sound as well', () => {
    expect(found('the engine will not start')[0]).toBe('engine-start')
  })

  it('is no longer doubted where the words beside it say what was meant', () => {
    for (const text of ['hevy drums', 'a stell guitar']) {
      const { hits, unused } = searchCatalogue(bank, { text })
      expect(unused, text).toEqual([])
      expect(hits[0].meets, text).toBeGreaterThan(0.8)
    }
    expect(familiesOf('hevy drumms wiht distorsion')[0]).toBe('drums')
  })

  it('is as old as a decade, and no number', () => {
    const { hits, unused } = searchCatalogue(bank, { text: 'a synth pad from the eighties' })
    expect(unused).toEqual([])
    for (const { entry } of hits) expect(`${entry.id} ${entry.preset}`).not.toMatch(/eight/i)
    expect(found('1980s drums')).toEqual(found('80s drums'))
  })

  it.each([
    ['dog barking street', 'creatures'],
    ['fridge hum kitchen', 'machines'],
    ['nurse whispering hospital', 'voice'],
    ['harp falling down stairs', 'plucked'],
    ['birds forest', 'creatures'],
    ['clock bedroom', 'machines'],
    ['train ambience', 'machines'],
    ['old projector starts up', 'machines'],
    ['robot chirp', 'machines'],
    ['fire building in the hearth', 'fire'],
    ['an arrow tower fires', 'impacts'],
    ['a laser shot', 'interface'],
    ['piano chords', 'keys'],
    ['big detuned chords', 'pad'],
    // What is played is asked for, whatever stands before it, and so is a reverb.
    ['tape wobbling piano', 'keys'],
    ['vocal plate', 'space'],
    ['reverb swell', 'space'],
    ['room ambience', 'space'],
    ['knife stab', 'impacts'],
    ['stone church', 'space'],
    ['gunshot reverb', 'space'],
    ['forest birds', 'creatures'],
    ['glockenspiel sparkle', 'bell'],
    ['star twinkle', 'transitions'],
    ['leaves blowing across a square', 'weather'],
    ['a mandolin tremolo', 'plucked'],
    ["rock 'n' roll drums", 'drums'],
    ['a slow clap', 'people'],
    ['gate slam', 'objects'],
    ['bat hitting a ball', 'objects'],
    ['drum room', 'space'],
    ['a battery powered drill', 'machines'],
    ['hissing snake', 'creatures'],
  ])('is what sounds, where only names stand one after another: %s', (text, family) => {
    expect(familiesOf(text)[0]).toBe(family)
  })
})
