// What people say of how a thing is, and the words the bank has for it. Beside
// an instrument such a word is a wish among others: a warm piano is a piano
// first. By itself, or of something that is to be changed, it asks for what
// makes a thing so.
//
// A row is written as those of the things are (`synonyms.ts`). After a bar
// stand the words that say what the figures of such a thing would be, of those
// that the library's table has (`characterOf`): what is gloomy measures dark.
// In brackets stands the family of effects that makes a thing like that.

export const CHARACTERS = `
  warm, cosy, cosier, round, rounded, woolly, rich = warm, mellow, round, felt, wool, ember | warm
  soft, gentle, tender, tenderness, delicate, fragile, vulnerable, mild, light touch, polite, kind, kindly, friendly, reassuring, pleasant, pleasing = soft, gentle, felt, velvet, quiet, feather | soft
  comfort, comforting, comfortable, safe, safety, secure, hugged, cuddle, embrace, coming home, at home = warm, soft, felt, round, close, velvet, wool | warm soft
  elegant, elegance, graceful, grace, refined, sophisticated, luxurious, luxury, classy, chic = smooth, velvet, silk, round, viol, chamber, nylon, soft | soft
  mellow, smooth, silky = mellow, smooth, silk, soft, round, velvet | mellow
  dark, gloomy, moody, murky, muddy, dim, shadowy, black, brooding = dark, shadow, dusk, murky, low, night, dim | dark
  bright, brilliant, shiny, sunny, crisp, sparkling, sparkly, glittering, brighter = bright, glass, silver, clear, crisp, glint, glitter, shimmer | bright
  deep, deeper, bassy = deep, low, sub, bass, floor | dark
  low, lower, lowest, low pitched = low, deep, sub, bass | low
  high, higher, high pitched, squeaky, shrill, piercing = high, treble, upper, piccolo, whistle | high
  loud = loud, hard, full, driven, open | loud
  quiet, faint, barely there, hardly there, barely audible, hardly audible, hushed, background = quiet, faint, soft, still, hush, whisper | quiet
  unobtrusive, unnoticed, barely notice, hardly notice, only notice, dont notice, subtle = still, faint, hint, hush, slow, soft, quiet, gentle | quiet slow
  big, huge, massive, enormous, giant, epic, grand, gigantic, colossal, monumental, vast = big, vast, great, giant, wide, full, deep, heavy, cathedral, large | huge
  small, tiny, little, miniature, mini, wee = small, tiny, little, close, quiet, soft, light | small short
  bed, to lay under, lay under, to sit under, sits under, to put under, under the dialogue, under the dialog, under the narration, under a voiceover = bed, still, quiet, soft, steady, hushed
  heavy, weighty, thick, fat, phat, meaty, beefy, chunky, heavier = heavy, thick, deep, weight, fat, low, hard, great | heavy
  light, thin, weak, feathery, weightless = light, thin, feather, air, small | light
  wide, stereo, spacious, roomy, wide open = wide, spread, open, hall (colour)
  close, near, nearby, intimate, up front, upfront, close up, up close, in my ear, in your ear, close mic, close micd, close miked, close miking, right next to me = close, near, intimate | dry
  far away, far, far off, distant, miles off, miles away, in the distance, streets away, a long way off, a long way away, remote, in the background = distant, far, distance, faint, away, across | quiet dull (space)
  long, lasting, lingering, legato, sustained, sustaining, held, holding, stretch, stretched = long, held, slow, sustain, still | long
  endless, infinite, never ending, forever, for ever, that never stops = endless, infinite, held, long, freeze | long (colour space)
  short, brief, quick, snappy, staccato, abrupt, sudden = short, quick, tight, dry, snap | short
  slow, slowly, lazy, sluggish, creeping, unhurried, tired, weary, exhausted, bored, boredom = slow, long, drift | slow long
  fast, rapid, hectic, frantic, speedy, energetic, energy, high energy, lively, vigorous, excited, exciting, excitement, thrilling = fast, quick, flutter
  driving, urgent, urgency, hurry, hurried, rush, rushing, impatient, relentless, chase, chasing, racing, propulsive, running = sequence, pulse, rolling, driving, running, gallop, fast, quick ~ driven ! slow, soft, quiet
  running down, winding down, slowing, slowing down, coming to a stop = winding down, running down, slowing, slowed ~ worn (colour)
  soft attack, slow attack, no attack, gentle attack, fades in, fading in, creeps in, swelling = swell, slow, bloom, rising, opening, from nothing | slow
  hit, hits, one hit, struck = hit, struck, hard, short | hard
  roll, rolls, rolled = roll, rolled, tremolo
  trill, trills, trilling = trill, flutter, tremolo, vibrato
  tremolo, tremolando, quivering = tremolo, tremolando, quivering, shivering
  stab, stabs, chop, chopped = stab, stabs, chopped, short | short
  chord, chords, chordal = chord, chords
  swell, swells, volume swell = swell, slow, bloom | slow
  lead, leads, solo line = lead, solo, singing
  loop, loops, looped, loopable, seamless = loop, loops
  arp, arpeggio, arpeggios, arpeggiated, ostinato = arpeggio, cascade, sequence
  strum, strummed, strumming = strum
  hard attack, sharp attack, percussive attack, punchy, snap, attack, sharp, crack, cracking = hard, struck, knock, sharp, tight, attack, pluck | hard
  mono, monophonic, narrow, narrower = mono, narrow, to the middle (colour)
  glide, glides, gliding, portamento, slides from note to note = gliding, glide, sliding, slide
  long tail, ringing, rings on, resonant, long decay, long release, rings out = ring, ringing, resonant, long, let ring | ringing
  short tail, dry, dead, no tail, no reverb, tight, damp, dampen, damped = dry, short, damped, muted, tight | dry
  wet, dripping wet, drenched = wet, wash, hall | wet
  clean, pure, clear, plain, simple, undistorted, pristine, clinical, minimal, minimalist, modern, contemporary, polished = clean, pure, plain, clear, bare | clean
  dirty, grimy, gritty, crunchy, crunch, grit, dirt, distorted, rough, raw, coarse, rusty, filthy, nasty, ugly, dirtier = driven, grit, gritty, crunch, rough, fuzz, torn, crushed, growl, bite, coarse | dirty (colour)
  lo fi, lofi, low fi, low quality, low fidelity = low bit, low bitrate, lo fi, dusty, worn, sampler, cassette, vintage digital, eight bit | old (colour)
  old, old fashioned, vintage, retro, antique, ancient, aged, worn, worn out, battered, faded, broken, damaged, degrade, degraded = old, worn, shellac, cassette, tape, dusty, record, parlour, vintage | old (colour)
  nostalgic, nostalgia, memory, memories, remembered, flashback = old, worn, tape, dusty, record, shellac, parlour, faded, far, music box, home | old
  seventies, eighties, sixties, fifties, nineties, 70s, 80s, 60s, 50s, 90s, 1970s, 1980s, 1960s, 1950s, 1990s = old, tape, ensemble, chorus, stage, shellac
  muffled, dull, muted, boxy, covered, under a blanket, under a pillow = muffled, muted, covered, blanket, dull, wool, dark, cloth, behind, thick | muffled (colour)
  wobbly, wonky, woozy, queasy, dizzy, unstable, wavering, seasick, drunk, drunken, warped, shaky, wobble, wobbling = wobble, seasick, waver, warped, warp, vibrato, drifting, flutter, worn (colour)
  out of tune, detuned, off key, slightly out of tune, not in tune, untuned, loose, never tuned, not been tuned, nobody has tuned, needs tuning = out of tune, detuned, loose, worn, wavering, almost in tune (colour)
  reverse, reversed, in reverse, backwards, backward, played backwards = reversed, backwards, rewind, turned (colour)
  pulsing, pulsating, throbbing, beating, rhythmic = pulse, throb, beating
  moving, evolving, shifting, changing, restless, alive, morphing, undulating = moving, turning, drift, restless, slow bloom, tide
  still, static, steady, constant, motionless, unchanging = still, held, steady, plain
  breathy, airy, wheezy, windy, wheezing = breath, air, airy, breathy, wind, whisper | airy
  metallic, steely, tinny, brassy = metal, steel, iron, bronze, tin, plate | bright
  woody, earthy, organic, natural = wood, wooden, bare, skin, earth
  glassy, crystalline, icy, cold, frosty, chilly, wintry, winter, frozen = glass, ice, frost, crystal, winter, cold | glassy
  nasal, honky, whiny, pinched = duduk, reed, muted, veiled, thin, narrow
  open up, opens up, opening up = open, opening, bloom, wide, air | bright
  hollow, empty, nearly empty, abandoned, deserted = hollow, empty, bare
  female, feminine, girl = high voices, soprano, treble, high | high
  male, masculine, manly = low, baritone, deep | low
  noisy, grainy, scratchy, crackly, dusty, crackling = dusty, crackle, noise, grain, scratch, shellac, record | noisy (colour)
  raspy, growly, growl, buzzy, growling, barking, bark, bite = growl, buzz, rasp, raspy, bark, barking, bite, driven | gritty
  fuller, lush, layered, many, several, massed = ensemble, wide, section, choir, full, layers
  busy, bustling, crowded = crowd, many, full
  solo, alone, single, lone, one player, unaccompanied, on its own = solo, alone, single, one, lone
  sad, bleak, desolate, desolation, melancholy, melancholic, melancholia, mournful, mourning, funeral, sorrow, sorrowful, tragic, tragedy, lonely, grief, loss, heartbroken, heartbreak, wistful, longing, yearning, homesick, farewell, regret, despair, hopeless, miserable, misery, depressed, depressing, tearful, bitter, bittersweet, somber, blue = solo, lone, minor, dusk, lament, dark, far, slow, alone, evening | soft slow
  happy, whimsical, mischievous, youthful, cheerful, glad, merry, joy, joyful, joyous, delight, delightful, playful, fun, cute, quirky, bouncy, silly, funny, humour, humorous, comedy, comical, goofy, ridiculous, childlike, childish, childhood, for children, for kids, childrens app, childrens game, childrens show, kids app, kids game, kids show, innocent, innocence, jolly, upbeat, full of life = toy, bright, small, sugar, bounce, skip, major, light | bright short
  romantic, romance, sentimental, love, in love, love song, love scene, loving, passion, passionate, desire, affection, sweet, swoony, seductive, sensual, sexy, sultry = velvet, warm, slow, solo, ballad, vibrato, nylon, felt | warm soft
  holy, sacred, divine, solemn, reverent, devout, serious = cathedral, chapel, nave, monks, pipes, slow, organ
  weird, awkward, strange, odd, bizarre, surreal, absurd, trippy, psychedelic, uncanny, unusual, unreal, confused, confusing, confusion = warped, backwards, reversed, bent, detuned, phased, turned, wobble
  nervous, anxious, anxiety, jittery, stress, stressed, stressful = nervous, tremolando, quivering, shivering, restless, jittery, flutter
  scary, creepy, skin crawl, eerie, spooky, haunting, horror, sinister, ominous, menacing, unsettling, paranoid, paranoia, uneasy, worried, worrying, worries, uncomfortable, disturbing, fear, afraid, frightened, frightening, terror, terrified, terrifying, horrifying, panic, dread, tense, danger, dangerous, threat, threatening, evil, wicked = dark, ghost, cave, low, haunted, shadow, cluster, throat, deep, hollow | dark slow
  dreamy, dream, dreaming, dream sequence, ethereal, floating, floaty, otherworldly, ambient, hypnotic, spiritual, hazy, misty = dream, haze, mist, halo, cloud, shimmer, drift, bloom, slow, air | soft wet
  calm, zen, peace, peaceful, relaxed, relaxing, relaxation, soothing, sleepy, eyes closed, close my eyes, close your eyes, restful, serene, serenity, tranquil, meditative, contemplative, reflective, quiet mind, asleep = calm, still, slow, soft, asleep, gentle, quiet | soft quiet
  aggressive, angry, anger, rage, raging, fury, harsh, violent, violence, hate, hatred, frustrated, frustration, brutal, hard, fierce, furious, savage, intense, power, powerful, strong, strength, vicious, annoying, irritating, grating = hard, driven, growl, torn, heavy, pushed, hit, scream | hard loud
  sneaky, stealthy, cautious, mysterious, mystery, someone is watching, somebody is watching, being watched, suspicious, detective, spy, crime, murder, noir, secret, secretive, curious, curiosity = soft, short, muted, quiet, pizzicato, dark | quiet
  euphoric, euphoria, uplifting, inspiring, hope, hopeful, optimistic, optimism, ecstatic, ecstasy, bliss, blissful, joy, joyful, freedom, liberty, relief, exhilarating = rising, rise, dawn, sunrise, first light, major, light, open, bright, wide | bright
  heroic, hero, triumph, triumphant, majestic, majesty, royal, regal, glory, glorious, noble, pride, proud, courage, brave, bravery, victorious, bold, confident, determined, adventure, adventurous = fanfare, brass, great, tower, horns, full organ, pipes, choir, hall | loud bright
  sci fi, futuristic, space age, digital, electronic, robotic, synthetic = digital, pulse, sine, signal, computer, laser, fm, spaceship
  magical, enchanted, enchanting, fairytale, fantasy, mystical, wonder, wondrous, awe, marvellous = magic, sparkle, glitter, celesta, shimmer, crystal, harp, glint
  jazz, jazzy, smoky, swing, bebop = brushed, brushes, upright, vibes, ballad, muted trumpet, subtone
  medieval, renaissance, baroque, courtly, ancient music = viol, shawm, recorder, psaltery, harp, chapel, gut, quill
  asian, japanese, chinese, oriental, eastern = koto, guzheng, shakuhachi, bamboo, silk
  arabic, middle eastern, middle east, persian, turkish = duduk, caravan, far, gut, hammered, skin
  indian, hindustani = tanpura, jawari, raga
  african = thumb piano, kalimba, skin, talking drum, gourd
  ethnic, exotic, world music, world instrument = koto, zither, tanpura, duduk, shakuhachi, bamboo, kalimba, thumb piano, talking drum, handpan
  tribal, shamanic, ritual, primitive = skin, hide, talking drum, hand, frame, throat
  celtic, irish, scottish = harp, fiddle, recorder, shawm, pipes
  lounge, elevator music, hold music, on hold, easy listening, cocktail, bossa nova = vibes, nylon, brushed, tines, soft
  latin, cuban, brazilian, tropical = conga, nylon, shaker, marimba
  western, cowboy, desert, spaghetti = twang, baritone, whistle, spring, slide
  christmas, xmas, festive, snowy = sleigh bells, celesta, handbells, ice, frost, choir
  industrial = driven, metal, iron, crushed, hard, machine
  synthwave, vaporwave, retrowave, synth pop = saw, pulse, gated, sequence, chorus
  techno, house, club, dance, edm, trance, disco = club, saw, acid, pulse, floor
  cheap, cheesy, tacky, trashy = toy, tin, small, low bit, transistor, radio
  chaotic, messy, random = scattered, random, torn, restless, glitch
  hip hop, trip hop, boom bap, chillhop, trap, rap = dusty, low bit, club, sub, record
  french, parisian = accordion, musette
  folk, rustic, rural = fiddle, steel, wood, pump organ, parlour, gut
  blues, bluesy, gritty blues = slide, resonator, breakup, growl
  funky, funk, groovy, soul, soulful = tight, dry, slapped, wah, tines, muted | short
  rock, rock and roll, rock n roll, rocknroll, rockabilly, punk, grunge = driven, hard, amp, combo, breakup, growl | hard
  cinematic, dramatic, filmic, film score, film music, movie score, movie trailer, trailer = hall, deep, wide, low, swell, big | huge
  morning, early morning, early, wake up, waking up = morning, dawn, sunrise, first light, garden
  night time, night, midnight, late, late night, nocturnal, after dark = night, dark, dusk, late, crickets | dark
  summer, summery = summer, garden, crickets, warm
  expressive, emotional, moving melody, singing tone = vibrato, singing, solo, swell
  ambience, atmosphere, atmos, soundscape, background noise = ambience, atmosphere, outdoors
  falling, descending, going down, dropping = fall, falling, descent, down, sinking
  rising, climbing, ascending, going up, growing = rise, rising, climb, ascent, swell, up
`

/**
 * Words that hold a request together and say nothing of a sound, beside those
 * the library has (`meaningOf`). Some lead to what is wanted all the same:
 * `sentence.ts` and `changes.ts` say which. A row that has one of them as it is
 * written is read.
 */
export const NOTHING: ReadonlySet<string> = new Set(
  [
    // What stands for a thing or for somebody.
    'sounds, things, thing, stuff, something, anything, everything, nothing, it, itself, whatever',
    'someone, somebody, anyone, anybody, everyone, everybody, nobody, whoever, he, she, her, hers',
    'his, him, himself, herself, they, them, their, theirs, themselves, we, us, our, ours, myself',
    'your, yours, yourself, mine, who, whom, whose, other, others, another, each, both, either, none',
    'whats, thats, theres, its, im, id, ill, ive, youd, youll, youre, youve, hed, shes, hes, theyre',
    'theyve, weve, dont, doesnt, didnt, isnt, arent, wasnt, hasnt, havent, wont, cant, couldnt',
    'shouldnt, wouldnt, mustnt',
    // What joins the parts of a sentence.
    'what, when, where, why, how, while, until, till, before, after, since, because, then, than, now',
    'no, nor, not, never, although, though, unless, whether, whereas, wherever, whenever, therefore',
    'thereby, thus, hence, however, instead, otherwise, else, except, besides, moreover, meanwhile',
    'indeed, anyway, regardless, despite, according, regarding, namely, etc, eg, ie, per, via, plus',
    'up, down, out, off, over, under, onto, upon, back, away, around, across, along, against, between',
    'among, during, within, without, inside, behind, beside, beneath, below, above, beyond, past',
    'through, throughout, toward, towards, together, apart, here, somewhere, anywhere, everywhere',
    'underneath, alongside, on top of, go with, goes with',
    'come out, comes out, came out, come across, comes across, came across, turns out, turned out',
    'end up, ends up, ended up',
    // What is asked for by what it does to a sound.
    'tool that, tool to, tool for, processor, processors',
    'nowhere, elsewhere, forward, ahead, aside, ago, again, yet, once, twice, already, soon, later',
    // What there is to be none of comes after it, and what only sounds as if it did.
    'neither, non, sans, minus, excluding, avoid, avoids, avoiding, free of, free from, devoid of, w o',
    'none of, rather than, instead of, as opposed to',
    'nothing but, none other than, not only, not just, not unlike, no more than, no less than, no doubt',
    'without a doubt, no worries, no nonsense, no frills, barely a, barely an, barely hear, hardly hear',
    // How much, how often and how surely.
    'anything but, other than, in the background of, all, every, few, several, bit, little bit, full of, drowned in, drowning in, swimming in, piece, half, enough, almost, nearly, slightly, hardly',
    'barely, merely, rather, somewhat, pretty, fairly, relatively, really, truly, actually, basically',
    'simply, just, even, extremely, completely, totally, entirely, fully, absolutely, exactly',
    'especially, particularly, mainly, mostly, largely, generally, overall, typically, usually',
    'normally, frequently, often, sometimes, occasionally, seldom, always, ever, currently, recently',
    'lately, previously, finally, eventually, immediately, directly, properly, necessarily, easily',
    'possibly, probably, perhaps, maybe, potentially, hopefully, certainly, definitely, obviously',
    'similarly, somehow, less, far too, too much, too many, further, couple, dozen, hundred, thousand',
    'first, last, next, two, three, four, five, six, seven, eight, nine, ten',
    // What is done in any sentence.
    'do, does, did, done, doing, be, am, is, are, been, being, was, were, has, had, having, will',
    'shall, may, might, must, can, could, would, should, ought, able, go, goes, going, gone, went',
    'come, comes, coming, came, put, puts, putting, get, gets, getting, got, give, gives, given, gave',
    'giving, let, lets, take, takes, taken, taking, took, bring, brings, bringing, brought, keep',
    'keeps, kept, leave, left, leaving, make, makes, making, made, turn, turns, turning, run, runs',
    'ran, send, sends, sending, push, move, place, pull, pulls, pulled, pulling, say, says, said, saying, tell, tells, told, call, calls, calling',
    'meet, meets, met, telling, hear, hears, heard, hearing, listen, see, sees, seen, seeing, watching, feel, feels, feeling',
    'notice, know, knows, known, think, thinks, thinking of, believe, remember, understand, mean',
    'means, meant, seem, seems, seemed, appear, appears, become, becomes, remain, remains, happen',
    'happens, happened, happening, begin, begins, began, show, shows, shown, showing, want, wants',
    'wanted, need, needs, needed, require, requires, required, expect, try, tries, tried, trying, ask',
    'asks, asked, asking, help, helps, helped, look, looks, looked, looking, find, finds, finding',
    'choose, prefer, suggest, recommend, consider, use, uses, used, using, useful, work, works',
    'working, serve, serves, play, plays, played, playing, write, writes, written, wrote, writing',
    'create, creates, created, creating, add, adds, added, adding, include, includes, including',
    'provide, provides, allow, allows, offer, offers, continue, continues, follow, follows, following',
    'leading, matched, reach, reaches, stand, stands, sit, sits, stay, stays, spend, buy, carry, carries',
    'remove, removes, removed, removing, reduce, reduces, reduced, reducing, rid, to match, matching',
    'lack, lacks, lacking, lacked, missing, fix, fixes, fixing, repair',
    'fit, fits, fitting, suit, suits, suited, recorded, based, called',
    // What can be said of anything.
    'beautiful, lovely, gorgeous, wonderful, amazing, awesome, fantastic, excellent, cool, interesting',
    'nice, great, good, best, better, bad, right, perfect, ideal, suitable, appropriate, proper, real',
    'awful, horrible, terrible, annoying, irritating, unpleasant, unwanted',
    'actual, specific, particular, certain, different, similar, same, such, own, general, generic',
    'typical, standard, normal, regular, common, usual, possible, additional, extra, whole, entire, human',
    'complete, top, bottom, middle, side, part, time, times, way, ways, style, styled, ish, esque',
    'sort, kind of, sort of, type of, noise of, noises of, example, examples, selection, choice',
    'hello, hi, hey, thanks, thank, please, yes, ok, okay, yeah, oh, well',
    // What a sound is for, and what it is called where it does not matter which.
    'scene, scenes, moment, song, songs, track, music, musical, tune, mix, section, level, riff',
    'riffs, lick, licks, melody, melodies, melodic, motif, groove, hook, phrase, note, notes, vibe',
    'mood, timbre, theme, film, films, movie, movies, video, videos, app, apps, website, podcast',
    'clip, clips, recording, recordings, sounding, intro, outro, verse, project, instrument, instruments, preset',
    'the chorus, first chorus, second chorus, last chorus, final chorus, every chorus, each chorus',
    'presets, patch, version, versions, variation, variations, variant, variants, seconds, minutes',
    'minute, bars, effect, effects, plugin, plugins, fx',
  ].flatMap((line) => line.split(', ')),
)
