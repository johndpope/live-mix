// Words of a request that say the same as others do in a name. One maker writes "pizz"
// where another writes "plucked", and a street is as often called after its traffic. The
// table is for searching alone: what a sound is labelled as is told by ./words.ts, where a
// word has to name a family by itself.
//
// Two things are kept apart. What says the same in other words counts a little less than
// the word itself. What is only near to it, as a storm is to rain, counts for more than
// nothing, and never for the thing. One of a kind goes for the whole of it, and not the other
// way round. And some words exclude each other: what is called a solo is no section.
//
// A word that most names have in another meaning stands in no row: four bars are no café, and
// a key of F minor is no way to make a sound.

import { type SoundGroup } from './types'
import { characterOf, type Figure, stem } from './words'

/**
 * How something is played, which says more of a sound than how that feels. In each row stand
 * words that say the same, and after the bar words for what is near to that.
 */
const WAYS: readonly string[] = [
  'pluck, plucked, plucky, pizzicato, pizz | picked, picking, fingerpicked',
  'bowed, arco, bow, bowing | sustained, legato',
  'muted, mute, mtd, con sordino, sordino, sord | palm, damped, dampened, choked, stopped, harmon, cup',
  'short, staccato, stac, stacc, staccatissimo | stab, marcato, spiccato, spic, detache',
  'long, sustained, sustain, sus, sust, held, legato, tenuto | swell, ringing',
  'strum, strummed, strumming | rhythm, chord',
  'picked, picking, fingerpicked, fingerpicking, fingerstyle, finger style | plucked, arpeggio, arp, pluck',
  'brush, brushes, brushed, brushing | swish, stirred',
  'slide, sliding, glissando, gliss, glide, gliding, portamento, slur | fall, falling, fall off, doit, scoop, bend, run, rip, smear',
  'fall, falling, fall off, falloff | slide, gliss, glissando, drop, doit',
  'bend, bent, bending | slide, pitch',
  'tremolo, trem, tremelo, tremolando | trill, shake',
  'trill, trilled, trilling | tremolo, shake',
  'harmonics, harmonic, flageolet | overtone',
  'swell, swelling, crescendo, cresc, cre | rise, rising, build, fade in, sforzando',
  'slap, slapped, slapping | pop, popped, thumb',
  'flam, flams | drag, ruff, double',
  'arpeggio, arp, arpeggiated, arpeggios, arpeggiator | sequence, seq, picking, picked, broken',
  'vibrato, vib | tremolo, wobble',
]

/** All other words, in rows of the same form. */
const ROWS: readonly string[] = [
  ...WAYS,
  // --- What is played ---
  'roll, rolling, rolled | drag, build, ruff',
  'distorted, distortion, dist, overdriven, overdrive, fuzz, fuzzy, crunch, crunchy | dirty, gritty, grungy, saturated, driven, drive, heavy, amp',
  'lick, riff, noodle | phrase, line, melody, run, hook, solo',
  'melody, melodic, tune, theme, motif | lead, topline, phrase, riff, line, hook',
  'chord, chd, chrd | stab, harmony, progression, voicing',
  'stab | hit, staccato, stac, stacc, marcato, accent',
  'progression, changes | chord, harmony',
  'rhythm, rhythmic, comping | groove, strum, chord, skank',
  // --- Instruments with two names ---
  'violin, fiddle',
  'kalimba, mbira, thumb piano',
  'pan flute, panflute, pan pipe, pan pipes, panpipe, panpipes',
  'didgeridoo, didjeridu, didge',
  'recorder, blockflute, block flute',
  'english horn, cor anglais',
  // --- The room it is in ---
  'room, roomy, reverb, reverbed, reverberant, verb, rvb, wet, hall, chamber | live, plate, echo, church, cathedral, spacious, space, overhead, distant, far, delay, large, big',
  'dry, dead, direct | close, tight, short',
  'close | dry, near, direct',
  'echo, echoes, echoing, delay, delayed | dub, reverb, wet, repeat',
  'distant, far, far away, faraway | room, hall, reverb, wet, background',
  // --- What it is made with ---
  'analog, analogue | warm, vintage, retro',
  'digital | glassy, clean, cold',
  'electronic, synthetic, electro, machine, programmed | synth, digital, analog, 808, 909',
  'acoustic, unplugged, natural, organic, real | live, wood, wooden, studio, nylon, steel string',
  'electric, elec, egtr | amp, amped, electro',
  'clean, cln, undistorted | dry, direct, di',
  'grand, concert grand | concert',
  'upright, upright bass, contrabass, double bass, string bass, acoustic bass | acoustic, parlour, parlor',
  'live, real, drummer, played | acoustic, room, studio, organic',
  'drum machine, tr | machine, electronic, analog',
  'sample, sampled, chopped | vinyl',
  'detuned, detune, unison, chorus, chorused | wide, supersaw',
  'filter, filtered, lowpass, low pass, lowpassed | sweep, muffled, resonance, resonant, wah',
  'wah, wah wah | filter, funk, funky',
  'wobble, wobbly, wub, wubs | growl, wavy',
  'evolving, evolve, morphing, morph, moving | movement, motion, shifting, changing',
  'saw, sawtooth, supersaw | square, pulse',
  'square, pulse | saw, chiptune',
  // --- What it is made of ---
  'wood, wooden, woody, bamboo, log | woodblock, wood block, clave, stick, block, plank, timber, twig, branch, cajon, xylophone, marimba, tick',
  'woodblock, wood block, temple block | clave, claves, block, wood, stick',
  'metal, metallic, tin, iron, steel | anvil, chain, pipe, can, cowbell, agogo, bell, clang, brake, industrial, gong, triangle',
  'glass, glassy, crystal | bottle, jar, shatter, ice, window, clink',
  'bottle | glass, jar, can, cork',
  'paper, page, newspaper, cardboard | book, rustle, tear, crumple',
  'stone, stones, pebble, brick, concrete, gravel | rock, sand, ground',
  'plastic, vinyl bag, bag | tube, bucket',
  'skin, hide | hand drum, frame drum, tom',
  // --- What it is like ---
  'dusty, dust, lofi, vintage, old, worn, dirty, crunchy, grainy | vinyl, tape, retro, gritty, warm, cassette, nostalgic, raw',
  'lofi, lo fi, dusty, tape, cassette | vinyl, vintage, old, warm, crackle, chill, nostalgic',
  'dark, gloomy, sinister, ominous, brooding, moody | deep, low, sad, horror, eerie, night, black, evil, noir',
  'horror, scary, creepy, eerie, spooky, haunted, haunting, suspense, terror | dark, tension, ghost, ghostly, monster, sinister, fear, thriller',
  'happy, joyful, cheerful, sunny, uplifting, fun, playful | bright, summer, funny',
  'sad, melancholy, melancholic, emotional, moody, lonely | dark, sentimental, nostalgic, blue, tears',
  'nostalgic, nostalgia, retro, vintage, old | lofi, 80s, 70s, 90s, memories',
  'soft, gentle, delicate, light, quiet, tender | calm, warm, mellow, brushed, smooth, felt',
  'felt, felted | soft, muted, intimate, una corda',
  'loud | hard, strong, forte, big',
  'small, little, tiny, mini | light',
  'hard, aggressive, heavy, brutal, angry | loud, distorted, punchy, strong, harsh, driving',
  'big, huge, massive, large, fat, phat, thick | heavy, deep, wide, epic, boomy',
  'tight, punchy, crisp | short, dry, clean, hard',
  'deep, subby | low, dark, sub, heavy, bottom',
  'low, lower | deep, sub, bottom, big',
  'high, higher | small, bright, top',
  'bright, brilliant, shiny, sparkling, crisp | high, airy, clean, glassy',
  'warm, mellow, round, lush, smooth | analog, soft, deep, vintage, rich, silky, creamy',
  'airy | soft, light, open',
  'cinematic, filmic, trailer, epic, soundtrack | orchestral, film, movie, dramatic, tension, score, braam',
  'dreamy, ethereal, floating, celestial, heavenly, angelic | ambient, soft, lush, space, spacey, hazy, shimmer',
  'space, spacey, spacy, cosmic, galactic, scifi, sci fi | alien, ufo, laser, futuristic, robot',
  'weird, strange, odd, experimental, abstract | glitch, random, alien',
  'magic, magical, fairy, sparkle, shimmer, twinkle | chime, bell, glitter, dreamy',
  // --- The kind of music ---
  'swing, swung, swinging, shuffle, shuffled | jazz, triplet, laid back, bounce, bouncy',
  'jungle, dnb, drum and bass | breakbeat, amen',
  'hip hop, hiphop, boom bap, boombap | rap, lofi, trap, dusty',
  'trap | drill, 808, hip hop, rap',
  'drill | trap, 808, hip hop',
  'house, deep house, tech house | club, disco, garage, techno',
  'techno, tech | club, industrial, warehouse, house, acid',
  'acid | 303, squelch, squelchy',
  'garage, two step, 2 step | house, shuffle, bassline',
  'funk, funky, jazzfunk | disco, soul, groovy, boogie, wah',
  'disco, boogie | funk, house',
  'jazz, jazzy, bebop | swing, lounge, blues, brush, soul',
  'soul, soulful, rnb | gospel, funk, neo',
  'blues, bluesy | jazz, rock, slide',
  'latin | brazilian, conga, bongo, tropical, reggaeton, timbale',
  'bossa, bossa nova | brazilian',
  'rumba, rhumba | cuban',
  'reggae | dub, dancehall, ska, skank, skanky, jamaican, roots',
  'dub | reggae, echo, delay',
  'dancehall | reggae, reggaeton',
  'ska | reggae, skank, skanky',
  'african, afro | ethnic, world, djembe, conga',
  'ethnic, world | tribal, african, egyptian',
  'oriental, eastern | egyptian',
  'rock | live, distorted, heavy, indie',
  'orchestral, orchestra, symphonic, classical | cinematic, ensemble, strings, tutti',
  'chiptune, chip, 8 bit, 8bit, arcade, video game | game, retro, blip, bleep, pixel, square',
  // --- What a loop has in it ---
  'break, breakbeat, breaks, amen, drum break | funk, fill, live',
  'fill, fills | roll, break, transition',
  'top, tops, topper, no kick, kickless, kickfree | hat, hats, shaker, percussion',
  'intro, opening | outro, build',
  'outro, ending, end | intro, tail, final',
  'ghost, ghosted | soft, quiet',
  'bounce, bouncy | swing, groove, funky',
  // --- Places ---
  'street, city, urban, traffic, town, downtown, road, highway, motorway, sidewalk | crowd, people, car, park, station, market, square, bus, subway, tram',
  'traffic, road, highway, motorway, street | city, car, bus, truck, urban',
  'crowd, people, audience, walla, chatter, babble, murmur, mingle, public, spectators | voices, market, cafe, restaurant, pub, party, street, city, applause, cheering, station, airport, stadium, mall, kids',
  'market, marketplace, bazaar, fair, shop, mall, supermarket | crowd, people, street, city, chatter',
  'cafe, coffee shop, coffeehouse, restaurant, pub, diner, canteen | crowd, people, chatter, market, dishes, cutlery',
  'field recording, field, ambience, ambiance, atmos, atmosphere, atmo, location, outdoor, outdoors, outside | room tone, background, soundscape, nature, foley, environment',
  'station, platform, terminal | train, railway, subway, airport, announcement, crowd',
  'school, playground, kindergarten, classroom | kids, children, playing',
  'office, typing, keyboard typing | printer, phone, paper',
  'kitchen, dishes, cutlery, pots and pans, cooking | frying, sink, glass, spoon, knife, cup',
  'park, garden | birds, nature, playground, street',
  'factory, machinery, mechanical, industrial | machine, motor, engine, generator, metal, tool, drill',
  'church, cathedral | bell, bells, organ, choir, hall, pipe, chapel',
  'night, evening, nighttime | owl, quiet',
  // --- Weather and nature ---
  'rain, raining, rainy, rainfall, rainstorm, drizzle, downpour, raindrops | storm, thunder, weather, drip, dripping, shower',
  'storm, thunderstorm, stormy, thunder, lightning | rain, wind, weather, hurricane',
  'wind, windy, breeze, gust, gale | storm, air, howling, blowing, leaves',
  'ocean, sea, waves, surf, beach, shore, seaside, seashore, coast, tide | water, harbour, gull, seagull, boat, island',
  'water | rain, ocean, sea, lake, pond, liquid, sink, bath, pool',
  'stream, river, creek, brook | waterfall, lake',
  'waterfall, fountain | stream, river',
  'drip, dripping, droplets | leak, sink, tap',
  'splash, splashing | wave, pool',
  'bubbles, bubbling | boiling, underwater',
  'bird, birds, chirp, tweet, songbird | gull, seagull, owl, crow, dove, forest, nature, garden, morning, dawn',
  'forest, woodland, rainforest, trees | nature, leaves, bird, birds, insect, wind, jungle, park, countryside',
  'nature | forest, trees, bird, birds, insect, wind, rain, river, countryside',
  'leaves, leaf | trees, forest, wind, rustle, grass',
  'insect, insects, cricket, crickets, cicada, bugs, grasshopper, bee, bees | nature, summer, buzz, forest',
  'fire, campfire, bonfire, flames, burning, fireplace | crackle, crackling, wood, burn',
  'snow, ice, frozen | cold, winter, crunch',
  'dog, dogs, bark, barking, puppy, woof | wolf, animal, growl, howl',
  'cat, meow, kitten, purr | animal',
  'animal, animals | farm, zoo, monster, creature',
  'farm, zoo | animal, cow, horse, sheep, goat, rooster, chicken, pig, duck, lion',
  'horse, hooves, gallop, neigh | animal, farm',
  // --- Doings and things ---
  'footstep, footsteps, steps, step, walking, walk, feet, foot, shoes, boots | running, stairs, gravel, floor, snow, heels, leaves',
  'door, doors, gate, doorway | knock, knocking, slam, creak, lock, latch, handle, squeak, hinge, cupboard, drawer',
  'slam, slammed, slamming, shut, shutting, bang | close, closing, impact, hit, thud',
  'close, closing, closed, shut, shutting | slam, open',
  'knock, knocking, tap, tapping | door, hit, wood, tick',
  'creak, creaking, squeak, squeaking, squeaky | door, wood, floor, chair, hinge',
  'train, trains, railway, railroad, rail, subway, metro, tram, locomotive | station, passing, platform',
  'car, cars, vehicle, automobile, truck, motorcycle, motorbike, bus, van | engine, motor, traffic, road, street, horn, passing, driving',
  'engine, motor | car, machine, truck, motorcycle, generator, vehicle, rev',
  'plane, airplane, aircraft, jet, helicopter, flight | airport, engine, flyby, fly by, propeller',
  'boat, ship, ferry, harbour, harbor | sea, water, ocean, horn, sailing',
  'phone, telephone, ringtone, cellphone, mobile, dial, dialing | ring, ringing, call, beep, busy',
  'ring, ringing, ringtone | bell, phone, telephone, alarm',
  'clock, tick, ticking, tick tock, timer | watch, metronome, alarm, mechanism',
  'jingle, jingling, keychain, key jingle | keys, coin, coins, bell, chain',
  'coin, coins, money, cash | jingle, change, drop, register',
  'break, breaking, smash, smashing, shatter, shattering, broken, crack | crash, debris, glass, crush',
  'crash, crashing, collision | smash, debris, accident, explosion',
  'typing, typewriter, keyboard typing | keyboard, office, click, computer',
  'click, clicks, clicking | tick, tap, button, switch, snap, pop, ui',
  'button, switch, ui, interface, menu | click, beep, select, toggle, notification',
  'notification, message, popup | alert, chime, ding, beep, bell, ui, ping, phone',
  'camera, shutter | click, photo',
  'tool, tools | metal, construction, workshop, machine',
  'zipper, zip | cloth, fabric, bag',
  'cloth, fabric, clothes, clothing | rustle, zipper, leather',
  'rustle, rustling, crumple, crumpling | paper, leaves, cloth, bag, grass',
  'applause, ovation, cheer, cheering, cheers, clapping crowd | crowd, audience, people, stadium, concert, whistle',
  'children, kids, child, kid, baby, toddler | playground, school, playing, young, girl, boy',
  'basketball, ball, football, soccer, tennis | sport, bounce, stadium',
  // --- Effects ---
  'explosion, explode, exploding, blast, bomb, detonation | boom, impact, thunder, cannon, firework, gun, debris, bang',
  'impact, boom, slam, thud, thump, bang | hit, explosion, stinger, crash, drop, smash, blast, braam',
  'gun, gunshot, gun shot, pistol, rifle, shotgun, machine gun, weapon | bang, reload, bullet, ricochet, explosion, shoot',
  'firework, fireworks, firecracker | explosion, bang, whistle',
  'riser, uplifter, rise, rising, build up, buildup, build, upsweep, sweep up, ascending, up lifter | swell, tension, reverse, sweep, lift, transition, climb',
  'downlifter, downer, faller, falling, downsweep, sweep down, descending, down lifter | fall, drop, sweep, down, dive, transition',
  'whoosh, woosh, swoosh, swish, pass by, passby, fly by, flyby | sweep, transition, wind, noise, swipe, passing, air',
  'sweep, sweeper, sweeping | whoosh, riser, noise, transition, filter',
  'transition, transitions | sweep, whoosh, riser, fill, impact, reverse, downlifter',
  'reverse, reversed, backwards, backward, rev, rvs, rvrs | swell, riser, suck',
  'stinger, sting | hit, impact, stab, accent',
  'laser, zap, zapping, blaster, zp, pew | scifi, sci fi, space, shoot, ray, beam',
  'robot, robotic, android, vocoder, talkbox, cyborg | machine, digital, glitch, electronic, alien, computer',
  'alien, ufo, spaceship, extraterrestrial | scifi, sci fi, space, robot, monster, creature',
  'glitch, glitchy, glitched, stutter, stuttering, bitcrush, bitcrushed, bit crushed, error, malfunction | digital, broken, noise, static, skip, buzz, robot, scratch, data, computer, fft, random',
  'siren, sirens, police, ambulance | alarm, warning, emergency, horn',
  'alarm, alert, warning, buzzer | siren, beep, clock, bell, emergency',
  'beep, bleep, blip, ping | tone, signal, notification, ui, computer, sonar, chirp',
  'computer, data | digital, beep, glitch, robot, ui, keyboard',
  'monster, creature, beast, zombie, demon, dragon | growl, roar, horror, alien, scream, evil',
  'growl, growling, roar, roaring, snarl | monster, creature, dog, lion, bass',
  'cartoon, comic, comedy, funny, boing | silly, spring, slide whistle, toy',
  'game, video game, arcade, gaming | coin, power up, level, jump, blip, retro, chiptune, win',
  'win, winning, success, victory, power up, level up | bonus, coin, game, fanfare, reward',
  'noise, noisy | static, hiss, hum, buzz, white, pink',
  'static, hiss, hissing, interference | hum, buzz, crackle, radio, tape',
  'hum, humming, buzz, buzzing, drone | electric, noise, mains hum, power, static, engine',
  'vinyl, crackle, crackling, crackles, record player, record noise, needle, turntable, gramophone, surface | dusty, dust, lofi, pops, pop, tape, old, scratch, noise',
  'tape, cassette, reel, vhs, hiss | lofi, vinyl, flutter, warble, wow, stop',
  'scratch, scratches, scratching, skratch, turntable | vinyl, dj',
  'radio, broadcast, transistor, shortwave, walkie talkie, transmission | static, noise, phone, tuning, interference, announcer, tv, news',
  'television, tv, news | radio, announcer, static',
  // --- Voices ---
  'aah, ah, ahh, aahs, aa, aaah, hah, ha | ooh, oh, vowel, eh, yeah, open',
  'ooh, oh, ohh, oo, ooo, oohs, whoa, woah | aah, ah, vowel, uh, hum, woo',
  'vowel, vowels, aah, ooh, eeh, ah, oh | formant, choir, sung, long',
  'shout, shouts, shouting, shouted, yell, yelling, holler, scream | hah, huh, uh, woo, wow, chant, call, crowd, go, whoa, ha',
  'scream, screams, screaming, shriek, screech, yell | shout, horror, growl, cry',
  'grunt, grunts, uh, uhh, huh, ugh | shout, hah, breath, ha, voice',
  'chop, chops, chopped, choppy, cut, cuts, cut up, sliced, slice | phrase, stutter, stab, snippet, ad lib, adlib, bit',
  'hook, hooks, topline, top line, phrase, phrases, line, lines, chorus, lyric, lyrics | verse, acapella, run, riff, melody, lead, refrain, singing, words',
  'verse | hook, chorus, phrase, line, lyrics, acapella, rap',
  'phrase, phrases, line, lines, sentence, words, saying | hook, lick, riff, melody, spoken, verse, run',
  'acapella, a capella, vocal stem, pella | lead, verse, chorus, hook, vocal, topline, singing',
  'spoken, speech, speaking, talk, talking, dialogue, dialog, narration, narrator, words, word, says, saying, conversation, announcer, announcement, monologue, poem, poetry, interview | voice over, phrase, whisper, radio, count, counting, rap, news, quote, preacher',
  'whisper, whispers, whispered, whispering, hushed | breath, breathy, spoken, soft, quiet',
  'breath, breaths, breathing, breathe, inhale, exhale, gasp, sigh, panting | breathy, airy, whisper, air, sniff, hah',
  'hum, humming, hummed, mmm, mm, hmm | ooh, mouth, closed',
  'harmony, harmonies, harmonized, backing, backup, bgv, bvs, stacked, layered | choir, group, gang, background, aah, ooh, ensemble',
  'gang, group, team, chant, chanting, chants | shout, choir, crowd, stadium, tribal, unison, people',
  'ad lib, adlib, adlibs, ad libs | hook, shout, phrase, yeah, hey, run, riff, chop',
  'count, counting, count in, countdown, countin, numbers | spoken, one two, stick',
  'rap, rapper, rapping, mc, emcee | verse, spoken, acapella, hip hop, shout, flow',
  'sing, singing, singer, sung, sings | vocal, phrase, melody, long, hook, verse',
  'laugh, laughing, laughter, giggle, giggling, chuckle, haha | kids, funny, evil, crowd, ha',
  'cry, crying, sob, sobbing, weeping | baby, sad, scream',
  'cough, coughing, sneeze, sneezing | throat, sick',
  'kiss, kissing, smack | mouth, lips',
  'female, woman, women, girl, girls, lady, diva, fem, soprano | alto, she, her, mezzo',
  'male, man, men, boy, boys, guy, tenor, baritone | he, his, masculine',
  'choir, choral, chorale | voices, ensemble, gospel, church, angelic, aah, ooh, group, gregorian',
  'gospel, church choir | choir, soul, preacher',
  'gregorian, monk, monks, chant | choir, church, medieval',
  'vocoder, robot, robotic, talkbox, talk box | processed, digital, formant, synth, effect',
  'formant, vowel | vocoder, talkbox, filter',
  'beatbox, beat box, beatboxing | mouth, vocal percussion',
  'opera, operatic, soprano | classical, tenor, aria, choir',
  'mouth, lips, tongue | beatbox, click, pop, whistle, kiss',
  'whistle, whistling | flute, bird, referee, lips',
]

const MACHINES = '808, 909, 606, 707, 727, 505'
const DANCES = 'salsa, samba, bossa, bossa nova, cuban, charanga, rumba, rhumba, mambo, cumbia'
const PLACES = 'oriental, eastern, arabic, indian, asian'
const CALLS = 'hey, yo, yeah, oi, ay, ayy, woo, wow, huh'

/**
 * Words for all of a kind, behind the bar words for one of that each, and behind another what is
 * near to each of those. A samba is latin, so whoever asks for something latin is told of it. But
 * a salsa is no samba, and what is called latin is not said to be one: these are only near to it.
 */
const KINDS: readonly string[] = [
  `drum machine, tr | ${MACHINES} | ${MACHINES}`,
  `latin | ${DANCES} | ${DANCES}`,
  'african, afro | afrobeat, tribal',
  `ethnic, world | ${PLACES}, african, afro | ${PLACES}`,
  'rock | punk, grunge | punk, grunge',
  'water | stream, river, creek, brook, waterfall, fountain, drip, dripping, droplets, splash, splashing, bubbles, bubbling, pouring, underwater',
  'weather | rain, storm, thunder, thunderstorm, wind, snow, hail',
  'animal, animals | dog, cat, cow, horse, bird, birds, sheep, goat, rooster, chicken, pig, duck, lion, wolf, frog',
  'tool, tools | hammer, saw blade, drill, wrench',
  `shout, yell | ${CALLS} | ${CALLS}, ad lib, adlib, uh, whoa, hah, oh, ha, what`,
]

/**
 * What some words say where a drum is asked for, in the place of what they say otherwise: an
 * ambient snare is one that was recorded in a room, and what builds up is the roll of one.
 */
const OF_DRUMS: readonly string[] = [
  'build, build up, buildup, roll, rolling, rolled | drag, ruff, crescendo',
  'room, roomy, reverb, reverbed, verb, wet, hall, ambient, ambience | live, overhead, distant',
  'ambient, ambience, room, wet | reverb, hall',
  'cajon, cajun | box',
  'closed, close | tight, short, pedal',
  'open, op, opened | long, half, loose, sizzle',
  'long, open, ringing, sustained | tail, boomy',
  'short, tight, closed | dry, stop, punchy, crisp',
  'low, lo, floor | deep, big, large, sub',
  'high, hi | small, rack, bright',
  'rim, rimshot, side stick, sidestick, cross stick, crossstick, rimclick | stick, click, edge',
  'snap, snaps, finger snap, fingersnap, finger, fingers | clap, click',
  'body | tail, low, room',
]

/** Words for many who play at once, and for one alone. */
const MANY =
  'section, sect, sct, sec, ensemble, ens, orchestra, orchestral, orch, tutti, group, quartet, quintet, sextet, octet, trio, band, unison, stacked'
const ONE = 'solo, soloist, single, alone'

/** What excludes another: each side with all that says the same. */
const AGAINST: readonly (readonly [one: string, other: string])[] = [
  [MANY, ONE],
  [
    'short, staccato, stac, stacc, staccatissimo, spiccato, marcato, stab',
    'long, sustained, sustain, sus, sust, held, legato, tenuto',
  ],
  ['room, roomy, reverb, reverbed, verb, wet, hall', 'dry, close, dead, direct'],
  ['pluck, plucked, pizzicato, pizz', 'bowed, arco, legato, sustained'],
  ['clean', 'distorted, distortion, overdriven, overdrive, fuzz, crunch, dirty'],
  ['female, woman, girl, lady, soprano', 'male, man, boy, guy, tenor, baritone'],
  ['acoustic, unplugged', 'electric, electronic, synthetic, programmed'],
  ['swing, swung, shuffle', 'straight'],
  ['muted, mute, con sordino, sordino', 'open'],
  ['spoken, speech, talking', 'singing, sung, sing'],
]

// --- Reading the table ----------------------------------------------------------------------

const wordsIn = (text: string): string[] =>
  text
    .split(',')
    .map((word) => word.trim())
    .filter((word) => word !== '')

/** A word or a phrase as two of them are compared. */
const stemmed = (phrase: string): string => phrase.split(' ').map(stem).join(' ')

/** What goes with a word, as it is written in the table. */
export interface Same {
  /** What says the same in other words. */
  readonly same: readonly string[]
  /** What is only near to it. */
  readonly near: readonly string[]
}

const NONE: Same = { same: [], near: [] }

/** Each word of the rows with what goes with it, by its stem. Of two words with one stem the first stands for both. */
function tableOf(
  rows: readonly string[],
  kinds: readonly string[] = [],
): ReadonlyMap<string, Same> {
  const all = new Map<string, Record<'same' | 'near', Map<string, string>>>()
  const add = (words: readonly string[], how: 'same' | 'near', others: readonly string[]): void => {
    for (const word of words.map(stemmed)) {
      const known = all.get(word) ?? { same: new Map(), near: new Map() }
      all.set(word, known)
      for (const other of others) if (stemmed(other) !== word) known[how].set(stemmed(other), other)
    }
  }
  for (const row of rows) {
    const [words, near = []] = row.split('|').map(wordsIn)
    add(words, 'same', words)
    add(words, 'near', near)
  }
  for (const row of kinds) {
    const [whole, ones, near = []] = row.split('|').map(wordsIn)
    add(whole, 'same', [...whole, ...ones])
    add(ones, 'near', [...whole, ...near])
  }
  return new Map(
    [...all].map(([word, { same, near }]) => {
      const others = [...near].filter(([other]) => !same.has(other))
      return [word, { same: [...same.values()], near: others.map(([, other]) => other) }]
    }),
  )
}

const TABLE = tableOf(ROWS, KINDS)
const DRUM_TABLE = new Map([...TABLE, ...tableOf(OF_DRUMS)])
const LISTED = new Set([
  ...[...ROWS, ...OF_DRUMS].flatMap((row) => wordsIn(row.split('|')[0])),
  ...KINDS.flatMap((row) => row.split('|').slice(0, 2).flatMap(wordsIn)),
])

/** Whether the table has a word as it is written, and not only another form of it. */
export const isListed = (word: string): boolean => LISTED.has(word)

/**
 * What goes with a word of a request, without the word itself. `beside` is the group of what
 * is asked for: some words say another thing of a drum.
 */
export const sameAs = (word: string, beside?: SoundGroup): Same =>
  (beside === 'drums' ? DRUM_TABLE : TABLE).get(stemmed(word)) ?? NONE

const OPPOSED: ReadonlyMap<string, ReadonlySet<string>> = (() => {
  const all = new Map<string, Set<string>>()
  for (const pair of AGAINST) {
    const [one, other] = pair.map((words) => wordsIn(words).map(stemmed))
    for (const [from, to] of [
      [one, other],
      [other, one],
    ]) {
      for (const word of from) all.set(word, new Set([...(all.get(word) ?? []), ...to]))
    }
  }
  return all
})()

const NOTHING: ReadonlySet<string> = new Set()
/** The stems of the words that say the opposite of a word: what is called solo is no section. */
export const againstOf = (word: string): ReadonlySet<string> =>
  OPPOSED.get(stemmed(word)) ?? NOTHING

const [ALL_MANY, ALL_ONE] = [MANY, ONE].map((words) => new Set(wordsIn(words).map(stemmed)))

/** Whether a word says how many play: "section" for many, "solo" for one. */
export const playersIn = (word: string): 'many' | 'one' | undefined =>
  ALL_MANY.has(stemmed(word)) ? 'many' : ALL_ONE.has(stemmed(word)) ? 'one' : undefined
/** The stems of all words that say so. */
export const PLAYERS: Readonly<Record<'many' | 'one', ReadonlySet<string>>> = {
  many: ALL_MANY,
  one: ALL_ONE,
}

const ALL_WAYS = new Set(WAYS.flatMap((row) => wordsIn(row.split('|')[0]).map(stemmed)))
/** Whether a word says how something is played: "plucked", "con sordino". */
export const isWayOfPlaying = (word: string): boolean => ALL_WAYS.has(stemmed(word))

/**
 * What a word means in figures, where that is told by how it is played or where, and not by how
 * it feels: a closed hat is soon over, and a note with a bow is slow to start.
 */
const FIGURES_OF: readonly (readonly [figure: Figure, way: 1 | -1, words: string])[] = [
  ['tail', 1, 'room, reverb, verb, rvb, hall, chamber, open'],
  ['tail', -1, 'closed, close, dead, pizzicato, pizz, pluck, plucked, stab, staccato, stac, stacc'],
  ['length', -1, 'staccato, stac, stacc'],
  ['length', 1, 'sustain, sus, sust, held, legato, tenuto'],
  ['attack', 1, 'bowed, arco, swell, crescendo'],
  ['attack', -1, 'pizzicato, pizz, pluck, plucked, slap'],
]
const FIGURED: ReadonlyMap<string, readonly (readonly [Figure, 1 | -1])[]> = (() => {
  const all = new Map<string, (readonly [Figure, 1 | -1])[]>()
  for (const [figure, way, words] of FIGURES_OF) {
    for (const word of new Set(wordsIn(words).map(stemmed))) {
      all.set(word, [...(all.get(word) ?? []), [figure, way]])
    }
  }
  return all
})()

/**
 * What a word means in what was measured: one for how a sound feels, or else one for a way of
 * playing or for a room. Empty where nothing is measured of it.
 */
export function figuresOf(word: string): readonly (readonly [figure: Figure, way: 1 | -1])[] {
  const character = characterOf(word)
  return character.length > 0 ? character : (FIGURED.get(stemmed(word)) ?? [])
}
