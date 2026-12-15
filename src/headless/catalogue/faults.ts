// What people say is wrong with a sound, and what the bank has that mends it.
// Whoever says that a voice is muddy has the voice, and asks for what takes the
// mud out of it.
//
// A row is written as those of the things are (`synonyms.ts`), with what mends
// it behind the `=`. `?` before a row says that it can as well be wanted: it is
// wrong where a sound is said to be too much so, and where it is somebody's own.
// "No" before a word is what a sound has none of, or not enough. Which sentences
// say such a thing is told in `complaints.ts`.

export const FAULTS = {
  colour: `
    muddy, mud, muddiness, boomy, boominess, boxy, boxiness, cardboard, honky, nasal, tubby, congested, muddled, bloated, rumbly, in a box, mids, low mids = mud cut, mud, firm low, rumble cut, high pass, subsonic, firm bass, tamer
    ? bass, bassy, bass heavy, heavy, weight, thick, woolly, low end, low, lows, deep, bottom, bottom end, warm, warmth, no light, no thin = mud cut, high pass, rumble cut, firm low, subsonic, firm bass
    thin, tinny, weedy, skinny, feeble, lightweight, no body, no weight, no depth, no deep, no bass, no low end, no bottom end, no bottom, no lows, no fat, no thick, no full, no big, no heavy, no meaty, no beefy = iron weight, low warmth, warm body, tape weight, thickener, reel warmth, large body, sub octave
    ? light, cold, icy, brittle, no warm, no warmth = warm glue, reel warmth, low warmth, iron weight, warm body, large body, thickener, ensemble
    harsh, harshness, shrill, piercing, brittle, grating, spiky, screechy, scratchy, squeaky, painful, resonant, resonances, hurts, hurts my ears, my ears, killing me, hard on the ears = harsh sample, ringing eased, tamer, evening shade, low pass, de ess, shaded
    ? bright, sharp, trebly, treble, highs, high end, top, top end, edgy, hard, no dark, no dull, no mellow = evening shade, low pass, shaded, harsh sample, tamer ~ dark
    sibilant, sibilance, esses, ess, s sound, sharp s, hissing s = de ess
    dull, lifeless, unclear, no air, no presence, no treble, no top, no top end, no high end, no highs, no mids, no bright, no sparkle, no clarity, no clear, no definition, no detail, no sheen, no shine, no crisp, no sharp = presence peak, open top, clarity, harmonic edge, air only, sheen, console presence, sparkle, bright
    ? dark, muffled, covered, dim = presence peak, open top, clarity, harmonic edge, air only, sparkle, bright
    flat, narrow, small, tiny, mono, stuck in the middle, one dimensional, no width, no wide = widener, spread, wide, air and width, closer and wider, stereo detune
    ? wide, width, stereo, no narrow, no mono = narrow, mono, to the middle
    boring, lifeless, static, stiff, rigid, monotonous, bland, stale, flat, no life, no movement, no motion, no move, no lively, no alive, no interesting = currents, chorus, phaser, tremolo, rotary, drift, auto filter
    ? still, steady, mechanical, robotic, plain, simple = currents, chorus, phaser, tremolo, rotary, drift, auto filter
    no character, no grit, no dirt, no edge, no bite, no rough, no mean, no nasty, no hard, no aggressive = parallel grit, hot valve, tube preamp, warm glue, quarter inch, old valve combo, bite
    ? clean, polite, tame, clinical, sterile, perfect, polished, digital, modern, cold = warm glue, quarter inch, tube preamp, hot valve, parallel grit, reel warmth, first hint, old valve combo
    fake, cheap, plastic, artificial, unnatural, unreal = quarter inch, reel warmth, warm glue, late vibrato, one room, drift (space)
    ? synthetic, electronic = reel warmth, warm glue, quarter inch, one room, late vibrato, ensemble (space)
    uneven, unsteady, inconsistent, jumpy, peaky, peaks, all over the place, jumps up and down, goes up and down, jumps out, sticks out, no calm, no relaxed = compressor, evened, slow fader, level, fet limiter
    ? loud, volume, level, no quiet, no down = sit back, pull back, compressor, tucked under, lower ceiling, limiter
    ? quiet, soft, low in the mix = raise the quiet, quiet end, lift, full level, compressor, limiter, louder
    no loud, no volume, no up = full level, limiter, compressor, clip and catch, parallel lift, louder
    weak, limp, flabby, loose, tired, no tight, no strong, no powerful, no hard attack, no sharp attack, no fast attack, no punch, no impact, no attack, no energy, no power, no kick, no snap, no drive = squash, compressor, strikes forward, attacks forward, drum bus, parallel lift, fet limiter
    no soft, no gentle, no smooth, no round, no rounded, no silky = evening shade, softened attacks, swells soften, ringing eased, tamer, low pass, soft hammers, gentle glue
    ? hard, aggressive, abrupt, percussive, punchy, clicky, attack, no slow attack, no soft attack = softened attacks, soft pick, slow attack, soft hammers ~ no attack (space)
    buried, bury, cover, swallowed, swallowed up, drowned, drowned out, drowns, lost, lost in the mix, gets lost, disappears, swallows everything, covers everything, covers up, cannot hear, cant hear, hard to hear, masked, hidden, gets covered, cluttered, crowded, messy, fight, fighting, fight each other, fighting each other, clash, in the way, get in the way, in each others way, eating all the space, takes up the space, takes up all the space, takes up too much space, taking up too much space, too much going on = ducker, clear the stack, console presence, clarity, forward, voice bed, under voice
    ? hide = ducker, clear the stack, console presence, clarity, forward, voice bed, under voice
    out of tune, off key, out of key, off pitch, pitchy, wrong notes, sour = snap to key, scale filter, tuned double
    ? wet, washy, echoey, no dry, echo, reverb, reverberation, room, roomy, ambience, hall = de reverb, close mic, closer (space)
    ? far, far away, away, distant, distance, back, behind, no close, no near, no intimate, no forward, no front, no up front = closer, close mic, forward, de reverb (space)
    noisy, noise, background noise, hissy, hiss = de noise, noisy room, gate
    no clean = mud cut, clear the stack, de noise, gate, clarity, de click
    ? room noise, traffic noise, wind noise, computer noise, air conditioning = de noise, noisy room, gate, rumble cut
    ? hum, mains hum, ground hum, electric hum, electrical hum, buzz = de hum
    ? click, pops, crackle, mouth noise, mouth clicks, lip smacks = de click
    ? plosive, pop, p sound, breath pops, thump = de plosive
    ? rumble, handling noise = rumble cut, high pass rumble, subsonic
    ? breath, breathing, breath in, breath out = gate
    ? ringing, whistle, whine, squeal, feedback, beep = ringing eased, tamer, de hum, gate
    ? long, endless, no short, no short tail = gate, de reverb, short
    ? high, high pitched, no low, no low pitched = octave down, pitch shifter
    ? low pitched, no high, no high pitched = octave up, pitch shifter
    ? fast, quick, no slow = half speed
  `,
  space: `
    dry, naked, bare, dead, no wet, no space, no reverb, no ambience, no atmosphere, no hall, no tail = hall, plate, short ambience, small room, chamber, room (echo)
    no room = room, small room, short ambience, chamber, hall (echo)
    ? empty, sparse = hall, plate, chamber, room, ambience (echo)
    ? close, near, up front, forward, in your face, no far, no far away, no distant, no back, no behind, no away, no background = a few steps back, across the room, back of the hall, distance, room
    ? big, huge, large, long, endless, no small = small room, tight room, close chamber, small booth, short
    ? short, no long, no long tail = long, hall, plate (echo)
    no huge, no massive, no enormous, no giant, no epic = vast, large hall, cathedral, nave, hall
  `,
}
