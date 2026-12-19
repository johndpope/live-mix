// What everything that ships with the package measures, a line for each thing:
// its id, and under a device its presets. `facts.ts` says what a line holds.
//
// Written by `scripts/measure-bank.mjs`, which measures again what it is asked to.

export const MEASURED = {
  sound: `
felt-piano|-12 280 0 0 4 24 108
 Felt|-12 280 0 0 4 24 108
 Bare|-13 530 .01 .015 4 24 102
 Intimate|-12 250 0 0 3.9 24 108
 Hall|-13 290 .005 .015 4 24 108
 Lean|-12 270 0 0 4 24 108
 Pedal down|-14 320 .005 .62 4.6 24 90
 Half pedal|-15 360 .01 .17 4.2 24 96
 Still strings|-15 360 .025 0 4 24 108
 Glass upright|-15 590 .01 .075 4.1 24 102
 Old upright|-15 410 0 .015 4 24 108
 Driven grand|-14 500 0 .065 4.1 24 108
 Worn mono|-15 320 0 .015 4 24 108
 Close and creaky|-16 240 0 0 3.6 24 108
 Soft thud|-15 240 0 0 3.3 24 108
 Next room|-16 320 .14 .16 4.2 24 108
 Blurred wash|-16 230 .07 0 4 24 66
acid-bass|-29 260 0 0 2.1 24 102
 Acid line|-29 260 0 0 2.1 24 102
 Hollow square line|-27 170 0 0 3.4 24 108
 Rubber slides|-27 190 0 0 3.7 24 84
 Resonant scream|-26 670 0 0 2.2 24 108
 Soft dark line|-28 97 0 0 2.6 24 66
 Slow closing tone|-24 210 0 .025 4 24 90
 Short pluck|-27 250 0 0 .58 24 102
 Held sub tone|-22 78 0 .025 4 24 54
 Dub weight|-26 80 0 0 1.5 24 60
 Driven growl|-26 150 0 0 2.8 24 84
 Wet squelch|-28 250 0 0 1.6 24 108
 Long glide drone|-23 230 0 .02 4 24 78
 Deep slow sweep|-24 150 0 .02 4 24 78
 Bright open saw|-28 240 0 0 2.7 24 108
 Muted thump|-31 92 0 0 .6 24 72
 Quiet pulse|-28 120 0 0 .83 24 72
acoustic-guitar|-32 810 0 0 1.9 24 108
 Steel fingerstyle|-32 810 0 0 1.9 24 108
 Nylon dusk|-34 520 0 0 1.6 24 108
 Twelve string|-32 1000 0 0 1.9 24 108
 Let ring|-31 780 0 0 3.9 24 108
 Muted pattern|-39 1000 0 0 .29 24 108
 Soft thumb|-35 530 0 0 1.7 24 108
 Bare string|-32 930 0 0 2.6 24 108
 Bridge harp|-32 1900 0 0 2.4 24 108
 Lazy strum|-32 710 0 0 2.9 24 108
 Nylon bridge|-34 1200 0 0 .61 24 108
 Twelve drift|-32 630 0 0 3.7 24 108
 Dark wood|-32 540 0 0 3.7 24 108
 Glass pick|-30 1700 0 0 3.8 24 108
 Nylon lullaby|-32 590 0 0 3 24 108
 Nylon pizzicato|-34 860 0 0 .17 24 108
 Twelve chime|-32 2800 0 0 .98 24 108
afterglow|-25 430 0 3.3 7.3 24 108
 Felt afterglow|-25 430 0 3.3 7.3 24 108
 Bell halo|-32 960 0 5.2 9.2 24 108
 Glass breath|-25 430 1.3 4.5 8.5 24 108
 Pluck and haze|-25 530 0 2 6 24 108
 Only the glow|-28 440 1.3 3.9 7.9 24 108
 Only the strike|-27 430 0 0 3.2 24 108
 Slow bloom|-30 390 .02 8 12 24 108
 Long fade|-25 410 .005 8 12 24 108
 Dark felt|-25 390 0 4.3 8.3 24 108
 Bright chimes|-28 1100 0 1.6 5.6 24 108
 Shimmer keys|-26 650 .005 3.1 7.1 24 108
 Still glass|-25 430 .005 3.3 7.3 24 108
 Restless light|-26 480 1.5 5.8 9.8 24 108
 Harp into air|-27 510 0 6.3 10 24 108
 Quick swell|-26 450 .21 .98 5 24 108
 Low tide bell|-32 700 0 8 12 24 108
atmosphere|-31 750 1.6 2.4 6.4 24 108
 Hill wind|-31 750 1.6 2.4 6.4 24 108
 Whistling gap|-32 330 1.3 2.1 6.1 24 108
 Rain on the window|-39 3600 1.2 3.2 7.2 24 108
 Distant downpour|-38 1600 1.8 5.2 9.2 24 108
 Slow shore|-29 640 2.7 3.2 7.2 24 108
 Hearth|-35 300 1.2 2.6 6.6 24 108
 Old record|-42 510 .2 .29 4.3 24 108
 Mains hum|-25 260 .38 1.3 5.3 24 78
 Rain on tin|-31 1800 .76 3.9 7.9 24 108
 Breakers|-34 1300 1.4 3.8 7.8 24 108
 Sea in a shell|-37 250 1.6 4.3 8.3 24 108
 Glowing coals|-37 180 1.6 5.7 9.7 24 108
 Bonfire|-33 780 .54 2 6 24 108
 Dusty crackle|-37 1500 .42 .9 4.9 24 108
 Pure tone|-36 260 1.1 6 10 24 102
 Hollow drone|-35 140 1.4 5.3 9.3 24 108
aurora|-22 650 .73 1.9 5.9 24 108
 Slow brass|-29 690 .58 1.8 5.8 24 108
 Soft horns|-29 590 .66 2.6 6.6 24 108
 Wide strings|-23 1100 .47 2.6 6.6 24 108
 Night choir|-21 1100 .86 3.3 7.3 24 108
 Metal dawn|-22 710 .73 3.7 7.7 24 108
 Slow bloom|-27 660 2.1 5.3 9.3 24 78
 Short brass|-28 590 .01 .33 4.3 24 108
 Still pipes|-28 560 .03 .98 5 24 108
 Loose reeds|-20 1000 .15 .98 5 24 108
 Muted trumpet|-25 3000 .04 .87 4.9 24 108
 Silver strings|-20 2700 1 3.9 7.9 24 108
 Slow phasing|-23 710 1.2 5.6 9.6 24 108
 Chime strings|-21 1100 .2 5.1 9.1 24 108
 Melting metal|-23 1000 2 6.5 10 24 108
 Opening vowel|-23 600 1.1 3.5 7.5 24 84
 Deep swell|-24 310 1.6 7.6 12 24 96
bent-blade|-28 910 .34 .62 4.6 24 108
 Two bends|-28 910 .34 .62 4.6 24 108
 Steel soprano|-29 640 .54 3.3 7.3 24 108
 Twin ghosts|-46 920 .93 2.7 6.7 24 108
 Mallet moons|-28 960 .15 1.9 5.9 24 108
 Sliding bass|-30 99 .015 .25 4.2 24 108
 Clang keys|-27 1000 0 0 1.6 24 108
 Still line drone|-36 220 1.8 7.7 12 24 108
 Fifth choir|-24 550 .71 .82 4.8 24 66
 Thumb plucks|-26 400 0 0 2 24 108
 Breath on steel|-37 1500 .67 .49 4.5 24 108
 Wavering bells|-26 1800 0 2.2 6.2 24 102
 Opening from one|-39 540 1.1 .73 4.7 24 108
 Rosin and rust|-30 980 .45 .56 4.6 24 108
 Crowded curve|-43 780 .74 .87 4.9 24 108
 Deep thumb|-26 380 .04 .7 4.7 48 108
 Shivering steel|-56 950 1.2 5.6 9.6 24 108
binaural|-21 140 .52 2 6 42 78
 Six a second|-21 140 .52 2 6 42 78
 Slow turn|-21 130 .86 3.3 7.3 42 78
 Three a second|-22 140 .28 1.3 5.3 42 78
 Four in the air|-25 140 .51 2 6 42 78
 Ten in the air|-24 130 .18 2 6 42 78
 Rough sixteen|-24 150 .12 .96 5 24 108
 Forty in the air|-22 130 .35 1.3 5.3 24 108
 Forty crossed|-24 140 .52 2 6 24 108
 Ten down to six|-21 170 .54 2 6 42 78
 Twelve to four|-23 130 1.1 4 8 42 78
 Eight to sixteen|-24 150 .6 2 6 42 78
 Rising to three|-21 160 .78 2 6 42 78
 Pink bed, six|-20 490 .6 2 6 42 78
 Brown bed, slow|-21 140 1.1 3.9 7.9 24 108
 White bed, ten|-23 850 .49 1.9 5.9 42 78
 Bars seven apart|-22 150 0 2.7 6.7 42 78
 Detuned rank|-26 170 .055 .22 4.2 42 78
 Two strings|-26 150 .01 6 10 42 78
 Near unison|-25 130 1.5 6.7 11 42 78
 Bare pair|-19 130 .34 1.3 5.3 42 78
 Two a second|-22 140 .23 1 5 42 78
 Eight a second|-27 140 .21 1.5 5.5 42 78
 Slow cross|-25 150 .91 2.6 6.6 42 78
 Dark bed, three|-19 200 1.3 5.3 9.3 24 108
bowed-string|-18 410 .76 1.2 5.2 24 108
 Sustained swell|-18 410 .76 1.2 5.2 24 108
 Cello drone|-23 140 .26 1 5 30 108
 Glass bow|-21 420 1.3 3.6 7.6 24 108
 Octave feedback|-20 620 1.2 3 7 24 108
 Felt guitar|-30 580 0 0 2.5 24 108
 Volume swell|-32 870 .19 1.2 5.2 24 102
 Wire harp|-26 2000 0 1.4 5.4 24 102
 Damped pluck|-24 320 0 0 .82 24 90
 Beating strings|-26 820 0 5 9 24 108
 Still tone|-22 350 1.4 3.3 7.3 30 108
 Quick sustain|-19 430 .04 .19 4.2 24 108
 Slow beating swell|-22 390 1.8 8 12 36 108
 Twelfth glow|-20 500 .98 1.7 5.7 24 108
 Raspy bow|-18 840 .2 1.5 5.5 30 108
 Soft flautando|-20 390 1.3 1.5 5.5 24 108
 Detuned section|-20 400 .78 2.4 6.4 36 108
breath-pacer|-30 620 0 .68 4.7 24 108
 Five five|-30 620 0 .68 4.7 24 108
 Five and a half|-28 310 2 1 5 24 108
 Six six|-26 1200 2.6 1.4 5.4 24 108
 Four six|-27 410 0 1.4 5.4 24 108
 Three one four two|-27 830 1.7 .63 4.6 24 108
 Fours all round|-26 320 0 .4 4.4 24 108
 In 4 hold 7 out 8|-27 1100 2.3 1.9 5.9 24 108
 Five slowing to ten|-28 920 0 .46 4.5 24 108
 Long slow down|-28 320 1.3 .75 4.7 24 108
 Marks alone|-24 220 0 0 3.4 24 108
 Air alone|-26 1100 2.5 .2 4.2 24 108
 Tone alone|-26 360 2.3 1.5 5.5 24 108
 Still colour|-31 450 2 1.5 5.5 24 108
 Only colour moves|-29 810 .14 .62 4.6 24 108
 Quick swell|-27 340 .54 .42 4.4 24 108
 Two two struck|-32 310 0 .22 4.2 24 108
 Long tide|-23 1400 2.5 2.6 6.6 24 108
 Marks over a tone|-32 230 0 .67 4.7 24 108
 Tone that stays|-26 340 .92 .59 4.6 24 108
 Cut at key up|-28 660 2.2 .035 4 24 108
 Air that lingers|-24 1100 1.1 2.7 6.7 24 108
 Swell then rest|-29 430 1.1 0 4 24 108
 Held at the top|-27 380 0 .64 4.6 24 108
bronze-vowels|-32 760 .01 7.3 11 24 108
 Temple syllable|-31 610 .015 8 12 24 108
 Felt keys|-33 540 .01 .27 4.3 24 108
 Plucked yes|-29 1700 0 .29 4.3 24 108
 Glass lullaby|-29 610 .12 8 12 24 108
 Bass gong vowel|-29 410 .015 7.2 11 66 108
 Sung bronze|-32 990 .26 3 7 24 108
 Answering bells|-32 1500 .01 5.9 9.9 24 108
 Breath chime|-33 1100 .72 7.8 12 24 108
 Long amen|-46 990 .36 4.5 8.5
 Dry wood word|-35 760 0 0 1.9 24 108
 Giant's hum|-38 440 0 8 12 42 108
 Children's round|-33 1000 .025 .51 4.5 24 108
 Shaken bell|-35 930 .01 1.3 5.3 24 108
 Hushing tide|-35 2600 .81 2.5 6.5 24 108
 Talking metal|-37 990 .01 4.1 8.1 24 108
 Unspoken bell|-36 1200 .01 3 7 24 108
chamber-strings|-22 860 .51 .8 4.8 24 108
 Chamber section|-22 860 .51 .8 4.8 24 108
 Muted swell|-26 640 1.9 2.1 6.1 24 108
 Whisper bows|-23 1100 1 1.3 5.3 24 108
 Warm section|-22 1000 .93 .73 4.7 24 108
 Slow dark bows|-24 770 1.8 1.7 5.7 24 108
 Still halo|-24 620 1.9 2.4 6.4 24 108
 Close solo|-22 1000 .13 .33 4.3 24 108
 Glass bridge|-22 1700 1 2.2 6.2 24 108
 Quiet duet|-25 580 .17 .38 4.4 24 108
 Ragged unison|-23 740 1.2 1 5 24 108
 Short bows|-21 1400 .045 .13 4.1 24 108
 Six slow bows|-27 740 2.2 5.7 9.7 24 108
 Thin veil|-25 950 1.5 3.3 7.3 24 102
 Wide vibrato|-23 670 .59 1 5 24 108
 Wandering solo|-23 720 1 2 6 24 108
 Viol consort|-23 910 .27 .6 4.6 24 108
choir|-22 860 .51 1.8 5.8 24 108
 Airport ah|-22 860 .51 1.8 5.8 24 108
 Low monks|-23 480 .7 2.5 6.5 24 108
 Boys ooh|-23 470 .35 1.3 5.3 24 108
 Breath|-19 1300 1.1 3.3 7.3 24 108
 Slow vowels|-24 730 1.1 4.7 8.7 24 108
 Glass ee|-23 710 .71 3.2 7.2 24 108
 Soloist|-21 950 .05 .39 4.4 24 108
 Humming|-23 420 .44 2 6 24 84
 Altos eh|-22 680 .41 1.1 5.1 24 108
 Basses ah|-23 640 .2 .84 4.8 24 108
 Tenors oh|-22 570 .22 .59 4.6 24 108
 Slow waver|-23 530 .48 2.3 6.3 24 108
 Distant choir|-25 620 1.5 8 12 24 108
 Short ah|-22 810 .065 .13 4.1 24 108
 Breathy ee|-22 1400 .41 1.5 5.5 24 108
 Drifting trebles|-22 640 .42 2.7 6.7 24 108
chord-clock|-26 270 .14 1.2 5.2 24 108
 Quickening chord|-26 270 .14 1.2 5.2 24 108
 Pattering pad|-26 290 1 4.1 8.1 24 108
 Wooden five to four|-28 120 2.3 1.5 5.5 24 108
 Breath engine|-29 200 1.5 .8 4.8 24 108
 Bass that counts|-28 90 .015 .17 4.2 24 108
 Bells agreeing|-32 1500 .98 7.5 12 24 108
 Octave stair keys|-24 1100 .02 .59 4.6 24 108
 Grain drone|-23 600 1.2 4.5 8.5 24 108
 Winding down choir|-25 1400 2 7.9 12 24 108
 Sevens on the loom|-23 1400 .95 3.4 7.4 24 108
 Solitary pulse|-30 85 0 8 12 24 78
 Bowed tide|-26 1400 .65 3.2 7.2 42 108
 Tremolo hymn|-25 480 .22 1.1 5.1 24 108
 Glass breathing|-31 210 .72 8 12 24 108
 Elevens drifting|-28 800 0 4.9 8.9 24 54
 Deep knocking|-31 66 .03 2 6 24 108
chord-harp|-25 560 0 .17 4.2 24 108
 Evening strum|-25 560 0 .17 4.2 24 108
 Slow cascade|-23 710 0 .95 5 24 108
 Single chimes|-33 960 0 0 2.6 24 108
 Pad and sparkle|-20 400 .02 .19 4.2 24 108
 Toy harp|-25 780 0 0 .82 24 108
 Brushed chord|-27 400 0 .17 4.2 24 108
 Falling harp|-26 1000 .12 .12 4.1 24 108
 One octave ripple|-26 490 0 0 1.2 24 108
 Soft organ chord|-23 400 0 .2 4.2 24 108
 Scattered glints|-25 1600 0 0 1.2 24 60
 Muffled slow strum|-25 400 .01 .96 5 24 108
 Long glass chimes|-28 1400 0 1.2 5.2 24 108
 String rain|-24 2000 0 0 .35 24 108
 Slow falling pad|-23 400 .01 .2 4.2 24 108
 Dark long wash|-26 430 0 1.4 5.4 24 108
 Small music box|-26 750 0 0 .54 24 108
clarinet|-26 430 .075 .21 4.2 24 108
 Warm clarinet|-26 430 .075 .21 4.2 24 108
 Bass clarinet|-30 85 .21 .53 4.5 24 108
 Subtone tenor|-24 490 .12 .46 4.5 24 108
 From nothing|-30 400 1.2 2 6 30 108
 Hollow section|-26 410 .16 .39 4.4 24 108
 Duduk|-25 400 .13 .36 4.4 24 108
 Bright soprano|-24 680 .05 .18 4.2 24 108
 Growling tenor|-27 600 .06 .16 4.2 24 108
 Reed hum|-26 370 .24 .97 5 30 108
 Reed whisper|-26 440 .4 1.7 5.7 24 108
 Open clarinet|-25 780 .045 .13 4.1 24 108
 Tenor swell|-33 520 2.7 2.8 6.8 30 108
 Ballad alto|-25 480 .095 .59 4.6 24 108
 Flutter tongue|-26 400 .2 .9 4.9 24 108
 Wide vibrato reed|-25 390 .34 1.3 5.3 30 108
 Slow fade reed|-26 480 .06 3.2 7.2 24 108
climbing-gong|-28 690 0 2.8 6.8 24 108
 Climbing fifths|-28 690 0 2.8 6.8 24 108
 Dawn gong pad|-21 1300 0 4.3 8.3 24 108
 Soft plate keys|-26 350 .005 1.1 5.1 24 108
 Bowed metal|-36 650 .17 2.4 6.4 24 108
 Fifths temple|-29 1100 0 5.8 9.8 24 108
 Choked mallet|-30 620 0 .11 4.1 24 108
 Silver glass|-28 2900 0 2.5 6.5 24 108
 Sub earth|-27 75 .015 3.6 7.6 24 108
 Brushed air|-29 1600 .08 2.7 6.7 24 108
 Rolling wall|-31 2900 .67 3.1 7.1 24 108
 Velvet bells|-30 790 0 2.4 6.4 24 108
 Breathing bronze|-36 590 .43 3.8 7.8 24 108
 Falling gong|-27 1700 0 2.3 6.3 24 108
 Slow lamp|-29 1300 0 5 9 24 108
 Counted strokes|-32 1900 0 .25 4.3 24 108
 Wind on tin|-28 1700 .12 1.7 5.7 24 102
clock-room|-35 770 0 1.3 5.3 24 108
 Long wall|-34 640 .015 6.6 11 36 108
 Two parties|-35 2200 0 .82 4.8 24 108
 Parlour keys|-33 990 0 0 2.6 24 90
 Tube bells|-35 2300 0 .065 4.1 24 108
 Rubbed drone|-33 500 2.4 7.4 11 24 108
 Cup plucks|-31 2400 0 0 2.4 24 108
 Coil bass|-35 82 .02 .19 4.2 24 108
 Splayed arpeggio|-32 820 0 0 3.9 24 108
 Tick texture|-35 2200 .26 .01 4 24 108
 Breathing voices|-29 970 3.5 .62 4.6 36 108
 Passed along|-32 1300 .015 1.2 5.2 24 90
 Raw iron|-30 1200 0 4.4 8.4 24 108
 Wound once|-36 1500 0 .025 4 24 108
 Felt roll|-35 860 0 4.8 8.8 24 108
 Glass morning|-43 2900 1.2 5.8 9.8 24 108
 Night hall|-39 860 3.3 8 12 24 108
closed-eyes|-23 580 .18 3.9 7.9 24 84
 Opposite light|-23 580 .18 3.9 7.9 24 84
 Amber then blue|-22 500 .45 8 12 24 108
 Struck after-bells|-26 600 0 8 12 24 108
 Vowel ghost|-26 990 .53 5.9 9.9 24 108
 Tiring bass|-31 680 0 .84 4.8 24 108
 Blinking pulse|-23 650 .055 5.2 9.2 24 108
 Bowl drone|-27 120 2.8 8 12 24 108
 Breath after|-25 1300 .13 5.2 9.2 24 108
 Keys that leave|-28 300 0 2.1 6.1 24 108
 Remembered texture|-30 560 2.5 8 12 24 108
 Pluck and shade|-25 630 0 1 5 24 108
 Torn curtain|-23 1300 .11 3.2 7.2 24 108
 Choir looking down|-24 710 .82 7.7 12 24 108
 Glass flutter|-21 2600 0 5.1 9.1 24 108
 Slow eclipse|-23 1100 2.9 8 12 24 108
 Wooden shadow|-25 400 0 0 2.3 24 108
club-kit|-29 660 0 0 .22
 Four on the floor|-29 690 0 0 .22
 Tight and dry|-29 820 0 0 .13
 Driven floor|-29 870 0 0 .3
 Long and open|-30 600 0 0 .4
 High and snappy|-28 1400 0 0 .15
 Deep and round|-31 230 0 0 .3
 Late night|-31 190 0 0 .48
 Low and heavy|-32 200 0 0 .41
 Warm and soft|-30 200 0 0 .21
 Dusty box|-29 520 0 0 .2
 Worn tape|-30 380 0 0 .31
 Gritty and driven|-28 880 0 0 .16
 Small dusty kit|-28 800 0 0 .095
 Bright and crisp|-28 2200 0 0 .18
 Peak time|-27 2300 0 0 .24
 Glass tops|-28 2800 0 0 .1
coloured-noise|-28 2900 .81 2.5 6.5 24 108
 White|-23 10000 .68 2.6 6.6 24 108
 Pink|-27 3000 .94 2.6 6.6 24 108
 Brown|-32 170 1 2.4 6.4 24 108
 Pale pink|-24 6900 .35 2.6 6.6 24 108
 Dark pink|-31 680 1.4 2.4 6.4 24 108
 Brown, low only|-33 87 1 2.4 6.4 24 108
 Pink, top off|-30 700 .94 2.5 6.5 24 108
 White, high only|-23 11000 .35 2.7 6.7 24 108
 Pink, mid band|-28 1100 .87 2.5 6.5 24 108
 Pink, centred|-28 2200 .81 2.5 6.5 24 108
 Pink, 4 s swells|-28 2700 .2 2.6 6.6 24 108
 Brown, 2 s swells|-33 370 .14 2.4 6.4 24 108
 White, 3 s swells|-25 9200 .1 2.3 6.3 24 108
 Brown, 5 s swells|-34 180 .48 2.4 6.4 24 108
 Pink, long swells|-30 620 .41 2 6 24 108
 Pink with pitch|-26 2000 .095 .9 4.9 24 108
 White with pitch|-23 8200 .74 2.6 6.6 24 108
 Brown with pitch|-28 290 .07 1.2 5.2 24 108
 Pitch and swells|-30 360 .09 2.5 6.5 24 108
 Pitch, top off|-29 240 .96 4.1 8.1 24 108
 Pink, quick|-26 4600 .015 .25 4.3 24 108
 Pink, slow rise|-32 2700 1.4 6.8 11 24 108
 Brown, slow rise|-34 160 1.4 5.4 9.4 24 108
 Hiss, slow rise|-28 10000 1.2 4.1 8.1 24 108
common-air|-25 840 .085 .59 4.6 24 108
 Breath tide|-25 840 .085 .59 4.6 24 108
 Mountain mouth|-28 380 .055 .2 4.2 24 108
 Last breath|-29 690 .01 .93 4.9 24 108
 Circular drone|-23 760 .36 .66 4.7 24 102
 Paper lullaby|-27 1100 .12 .73 4.7 24 108
 Reed bass|-28 560 .015 .18 4.2 24 102
 Chiff keys|-30 400 0 .11 4.1 24 108
 Locked fifths|-26 1200 .26 1.3 5.3 24 108
 Steel bells|-37 3000 0 0 2.8 24 108
 Five sleepers|-28 590 .39 .5 4.5 24 108
 Short of breath|-24 850 0 .13 4.1 24 108
 Wire swell|-27 1200 2.4 1.2 5.2 24 108
 Row of bottles|-26 390 .015 .51 4.5 24 108
 Wedding pipes|-23 1300 .005 .095 4.1 24 108
 Morning reeds|-25 1700 .065 .43 4.4 24 108
 Plucked tongues|-31 390 .005 0 1.5 24 108
deep-roots|-24 96 1.2 1.9 5.9 24 108
 Rooted pad|-21 270 1.1 2.1 6.1 24 108
 Glass canopy|-29 320 0 1.7 5.7 24 108
 Pizzicato seeds|-29 130 0 .32 4.3 24 108
 One-finger bass|-23 110 .065 .21 4.2 24 108
 Chalk bells|-22 1300 .17 1.5 5.5 24 108
 Peat drone|-31 58 4 8 12 24 108
 Falling gravel|-21 930 .34 3.8 7.8 24 54
 Breath elders|-27 240 2.1 8 12 24 108
 Root pulse|-27 160 .78 1.2 5.2 24 108
 Late foundation|-23 330 .32 5.8 9.8 24 108
 Ghost organ|-19 1400 .01 .37 4.4 24 108
 Parents vanish|-25 150 1.8 2.4 6.4 24 108
 True differences|-26 270 1.9 2.3 6.3 24 108
 Sand under glass|-29 910 0 1.6 5.6 24 108
 Odd undergrowth|-26 200 .78 1.4 5.4 24 108
 Stone choir|-21 1500 2 3 7 24 108
drone|-26 140 1.1 3.9 7.9 24 108
 Open fifths|-26 140 1.1 3.9 7.9 24 108
 Tanpura|-28 300 .56 5 9 24 102
 Major light|-27 140 1.6 6.8 11 24 108
 Minor dusk|-30 110 1.6 8 12 24 90
 Deep octaves|-29 83 1.5 7.8 12 24 90
 Fog cluster|-29 120 2 8 12 24 96
 Latched unison|-26 89 2.2 8 12 24 108
 Still organ|-19 880 .09 .79 4.8 24 108
 Tuned wind|-26 130 .85 4.5 8.5 24 108
 Low hum|-29 70 1.4 6.6 11 24 72
 Saw swarm|-27 230 .55 2.5 6.5 24 108
 Octave shimmer|-26 210 1.1 5.1 9.1 24 108
 Minor glass|-25 180 .27 3.2 7.2 24 108
 Standing wave|-29 130 1.5 6 10 24 102
 Suspended second|-27 100 1.4 6.6 11 24 108
 Held major|-28 130 3.2 8 12 24 102
droplets|-31 410 0 2.3 6.3 24 108
 Glass rain|-31 410 0 2.3 6.3 24 108
 Slow drip|-29 280 0 5.7 9.7 24 108
 Wood pulse|-30 480 0 .69 4.7 24 108
 Metal shower|-28 820 0 2.4 6.4 24 108
 Water drops|-31 370 0 1 5 24 108
 Felt patter|-30 380 0 .92 4.9 24 108
 Bell drizzle|-29 1000 0 8 12 24 108
 Glass pulse|-28 610 0 .3 4.3 24 108
 Flurries|-31 720 0 3.3 7.3 24 108
 Deep pool|-28 260 0 4.9 8.9 24 108
 Wood ticks|-32 820 0 2 6 24 102
 Felt pulse|-29 260 .005 1.1 5.1 24 108
 High glitter|-30 730 0 2.8 6.8 24 108
 Tin roof|-29 550 0 2.1 6.1 24 108
 Long chimes|-27 690 0 8 12 24 108
 Bubble stream|-33 470 0 .62 4.6 24 108
drum-kit|-26 190 0 0 .32
 Felt kit|-28 180 0 0 .38
 Deep and slow|-28 120 0 0 .66
 Small and tight|-29 420 0 0 .14
 Paper kit|-28 280 0 0 .14
 Brushed|-28 140 0 0 .45
 Dark room|-28 63 0 0 1.6
 Bright ticks|-30 1100 0 0 .08
 Long toms|-28 180 0 0 .88
 Dusty|-27 150 0 0 .26
 Low and far|-32 69 0 0 .76
 Airy and long|-28 430 0 0 .88
 Toy box|-28 690 0 0 .09
 Pushed hard|-27 500 0 0 .23
 Muffled|-28 130 0 0 .44
 Paper thuds|-28 130 0 0 .44
 Heavy steps|-30 70 0 0 2.7
dry-brush|-32 550 .08 2.2 6.2 24 108
 Wet level pad|-25 570 .08 2.2 6.2 24 108
 Reed pen keys|-35 930 0 0 2.2 24 108
 Rice paper dots|-36 260 0 0 3.4 24 108
 Broad edge bass|-34 75 .085 .32 4.3 24 108
 Seals on stone|-41 590 0 3.4 7.4 24 108
 Redipped drone|-30 120 1.1 8 12 24 108
 Dry field|-28 2300 .74 8 12 24 108
 Trembling voices|-27 460 .8 3.5 7.5 24 108
 Feather sweeps|-33 1000 .05 6.2 10 24 108
 Stone marks|-41 520 0 3.1 7.1 24 108
 Hooks on silk|-36 460 1.3 6.4 10 24 108
 Stroked strings|-24 1200 .12 2.6 6.6 24 108
 Rain of dabs|-32 310 .69 5 9 24 108
 Ink soaking in|-33 220 .11 8 12 36 108
 Caught hairs|-33 860 .055 1.8 5.8 30 108
 Glass rim line|-33 750 1.1 5.9 9.9 24 108
dusk|-22 700 .26 1.6 5.6 24 108
 Soft strings|-22 700 .26 1.6 5.6 24 108
 Wide pulse|-20 820 .77 2.3 6.3 24 108
 Sub floor|-25 77 .1 1.9 5.9 24 108
 Singing filter|-16 1700 .29 3 7 36 108
 Slow bloom|-22 680 .92 5.2 9.2 24 108
 Shimmer organ|-18 470 .005 .5 4.5 24 108
 Dimming strings|-19 510 .8 3.9 7.9 24 108
 Soft clarinets|-24 420 .39 2.2 6.2 54 108
 Thin shimmer|-19 1100 .35 3.2 7.2 30 108
 Thin voices|-20 810 .64 3.1 7.1 36 108
 Long pulse swell|-20 670 1.4 8 12 24 108
 Overtone climb|-17 2100 1.3 7.9 12 48 108
 Octave below|-20 200 1.1 4.2 8.2 30 108
 Warm keys|-22 730 0 1 5 24 108
 Round sine|-18 390 .1 1.3 5.3 24 108
 Stopped pipe|-18 940 .04 .74 4.7 24 108
ember|-18 820 0 .13 4.1 24 108
 Warm pad|-20 460 .64 2.6 6.6 24 108
 Slow strings|-21 700 1.1 2.5 6.5 24 108
 Glass pad|-21 770 .35 3.5 7.5 24 108
 Dark drone|-27 67 1.8 5.3 9.3 24 78
 Airy pad|-20 810 .66 3 7 24 108
 Init|-18 820 0 .13 4.1 24 108
 Warm Bass|-29 84 0 .1 4.1 24 102
 Super Saw|-27 800 .71 .19 4.2 24 108
 Glass Pluck|-39 530 0 0 .23 24 108
 Sync Lead|-27 1200 0 .17 4.2 24 108
 Hollow Pad|-23 570 .57 .96 5 24 108
 Acid Line|-22 660 0 .055 4.1 24 102
 Sub Sine|-21 49 0 .07 4.1 24 108
 Wobble|-26 440 0 .13 4.1 24 108
 Noise Sweep|-22 1500 .1 .85 4.9 24 108
 Bell|-35 950 0 0 1 24 108
 Brass|-30 650 .01 .15 4.1 24 108
feedback|-28 570 .25 1.1 5.1 24 108
 Singing string|-28 570 .25 1.1 5.1 24 108
 Plucked and gone|-34 490 0 0 1.7 24 108
 Slow bloom|-30 570 1.7 2.2 6.2 24 108
 Out of the hum|-29 390 .52 1.9 5.9 54 108
 Howl|-26 1200 .08 1.4 5.4 24 108
 Torn edge|-27 530 .23 1.7 5.7 24 108
 Pure twelfth|-28 1000 .45 1.1 5.1 24 84
 High whistle|-24 2200 .65 1.1 5.1 24 108
 Fighting chord|-28 650 .17 1.3 5.3 24 108
 Drifting air|-29 1000 .86 2.7 6.7 24 108
 Dark sustain|-29 340 .25 1.2 5.2 24 108
 Glass bow|-28 1400 1.1 2.1 6.1 24 90
 Edge of hold|-31 360 0 1.2 5.2 24 108
 Open amp|-24 730 .25 1.2 5.2 24 108
 Long sink|-29 570 .44 6.1 10 24 108
 Reed tone|-25 390 .055 .25 4.2 24 108
flame-organ|-24 610 .35 .96 5 24 108
 Warm flame pad|-24 610 .35 .96 5 24 108
 Candle flute|-25 370 .36 .36 4.4 24 108
 Coal bass|-29 83 .01 .025 4 24 108
 Beating pair|-24 320 .17 1 5 24 108
 Octave lifter|-23 650 .68 1.8 5.8 24 108
 Roaring drone|-21 1300 .065 2.7 6.7 24 60
 Glass tap keys|-33 530 0 0 2.2 24 108
 Dying embers|-28 290 .045 .32 4.3 24 108
 Furnace choir|-26 290 .89 1.9 5.9 24 90
 Blue bell|-31 1600 0 1.4 5.4 24 108
 Locked horns|-23 930 .02 .19 4.2 24 96
 High harmonic|-24 750 .69 2.1 6.1 24 108
 Slow weather|-28 180 1.7 4.3 8.3 24 90
 Spirit pluck|-32 1500 0 0 1.8 24 96
 Hollow reed|-27 370 .055 .16 4.2 24 108
 Guttering candles|-25 640 .47 1.4 5.4 24 108
flock|-21 420 .33 2 6 24 108
 Evening flock|-21 420 .33 2 6 24 108
 One whistle|-24 370 .01 .32 4.3 24 108
 Clean unison|-21 370 .095 1 5 24 108
 Wide smear|-22 370 .71 4.1 8.1 24 108
 Dawn calls|-22 370 .27 2.3 6.3 24 108
 Reed choir|-20 640 .12 1.5 5.5 24 108
 Slow arrival|-24 360 .92 6.8 11 30 108
 Falling in|-21 380 .65 2.1 6.1 24 108
 Swift blips|-20 370 .015 .1 4.1 30 108
 Octave cloud|-21 380 .42 2.1 6.1 24 108
 Nervous swarm|-20 410 .14 .82 4.8 24 108
 Low murmur|-22 480 .88 4.8 8.8 24 108
 Hollow pair|-18 410 .035 .52 4.5 24 108
 Scattering|-21 410 .055 5.6 9.6 24 108
 Sparse calls|-23 380 1.4 2.8 6.8 24 108
 Glass swarm|-21 320 .14 2.5 6.5 24 108
flute|-25 430 .03 .27 4.3 24 108
 Concert flute|-25 430 .03 .27 4.3 24 108
 Shakuhachi|-22 1600 .01 .42 4.4 24 108
 Pan pipes|-25 520 .01 .33 4.3 24 108
 Breath pad|-21 940 .76 1.7 5.7 24 108
 Low flute drone|-24 150 .34 2.7 6.7 24 108
 Canyon flute|-24 390 .025 .54 4.5 24 108
 Soft wind lead|-25 450 .065 .58 4.6 24 108
 Soft recorder|-25 380 .07 .14 4.1 24 108
 Hollow pipes pad|-17 1600 .51 2 6 24 108
 Bamboo vibrato|-25 500 .25 1.4 5.4 24 108
 Bent from below|-20 2600 .04 .66 4.7 24 108
 Hard blown flute|-23 540 .015 .17 4.2 24 108
 Whisper pipes|-22 1600 .18 .93 4.9 24 108
 Alto flute|-24 440 .06 .71 4.7 24 108
 Slow wood swell|-29 400 1.1 5.2 9.2 30 108
 Straight tone|-25 440 .16 1 5 24 108
fm-bass|-26 120 0 0 .92 24 108
 Round knock|-26 120 0 0 .92 24 108
 Wooden knock|-25 130 0 0 .48 24 108
 Rubber bass|-25 110 0 0 .62 24 108
 Low growl|-20 180 0 .17 4.2 24 108
 Sub click|-26 94 0 0 1 24 108
 Slow dark fall|-22 93 0 1.3 5.3 24 108
 Glass pluck|-22 620 0 0 1.2 24 108
 Held hum|-21 68 0 1.7 5.7 24 108
 Soft sine|-20 73 0 .4 4.4 24 108
 Short thump|-26 89 0 0 .32 24 108
 Hollow pulse|-23 120 0 0 2.1 24 108
 Buzz bass|-24 180 0 0 1.4 24 108
 Deep weight|-23 54 0 0 4 24 108
 Low bell|-21 1000 0 0 4 24 108
 Slow slide drone|-18 120 0 3.3 7.3 24 108
 Long tail knock|-22 74 0 .43 4.4 24 108
fm-glass|-27 850 0 .22 4.2 24 108
 Glass bell|-27 850 0 .22 4.2 24 108
 Crystal pad|-14 440 .63 2.9 6.9 24 108
 Vibes|-27 710 0 0 3.7 24 108
 Ice chimes|-30 780 0 0 2.9 24 108
 Temple bowl|-24 650 .005 3.7 7.7 24 108
 Tine keys|-25 380 0 0 3.9 24 108
 Slow glass|-36 650 .83 5.3 9.3 24 108
 Toy keys|-28 470 0 0 1.3 24 108
 Glass organ|-18 750 .015 .4 4.4 24 108
 Dark gong|-26 610 0 4.8 8.8 24 108
 Bowed metal|-27 650 .14 3.9 7.9 24 108
 Chime bars|-30 790 0 1.3 5.3 24 108
 Glass ping|-30 720 0 0 .6 24 108
 Warm glass pad|-18 450 .09 3.3 7.3 24 108
 Sine chimes|-27 610 0 4.9 8.9 24 108
 Rubbed glass|-27 700 .14 2.4 6.4 24 108
glitch-kit|-29 1300 0 0 .015
 Clean clicks|-29 1300 0 0 .015
 Soft faults|-28 870 0 0 .015
 Hard cuts|-28 1800 0 0 .015
 Old console|-27 2400 0 0 .015
 Surface noise|-28 1200 0 0 .02
 Small signals|-29 2300 0 0 .015
 Broken stream|-29 1500 0 0 .015
 Dull ticks|-30 670 0 0 .015
 Scattered|-28 1200 0 0 .015
 Low bitrate kit|-28 1000 0 0 .015
 Octave down|-29 810 0 0 .02
 High pips|-26 3800 0 0 .015
 Long bursts|-27 1500 0 0 .02
 Tight centre|-30 1700 0 0 .015
 Coarse and low|-29 850 0 0 .015
 Bright dust|-26 2800 0 0 .015
graft|-24 380 .09 .76 4.8 24 108
 Blown string|-24 380 .09 .76 4.8 24 108
 Bowed string|-25 560 .075 .34 4.3 24 108
 Struck string|-32 680 0 0 3 24 108
 Plucked string|-32 590 0 0 2.4 24 108
 Blown pipe|-24 370 .06 .17 4.2 24 108
 Bowed pipe|-26 390 .14 .49 4.5 30 108
 Struck pipe|-32 500 0 0 .81 24 108
 Plucked pipe|-30 400 0 0 1.5 24 108
 Blown bar|-24 380 .035 .13 4.1 24 108
 Bowed bar|-25 380 .23 3 7 30 108
 Struck bar|-29 530 0 0 2.6 24 108
 Struck wood bar|-32 400 0 0 .98 24 108
 Plucked bar|-30 340 0 0 1.7 24 108
 Blown bowl|-26 380 .21 1.7 5.7 24 108
 Bowed bowl|-27 380 .86 4.4 8.4 30 108
 Struck bowl|-27 490 0 1.7 5.7 24 108
grain-synth|-16 970 .27 1.2 5.2 24 108
 Cloud|-16 970 .27 1.2 5.2 24 108
 Frozen moment|-11 1200 .61 2.2 6.2 24 108
 Slow stretch|-20 520 .025 .42 4.4 24 108
 Shimmer|-13 960 .64 3.2 7.2 24 108
 Backwards wash|-14 1000 1.4 3.2 7.2 24 108
 Stutter|-13 1100 .72 .11 4.1 24 102
 Octave halo|-15 1600 1 2.3 6.3 30 108
 Deep fog|-18 320 1.5 6.1 10 24 78
 Smeared cloud|-15 870 .39 1.9 5.9 24 108
 Scattered drops|-17 1100 .02 .92 4.9 24 108
 Fast rewind|-17 890 .4 .69 4.7 24 108
 Broken pulse|-18 640 .01 .31 4.3 24 108
 Dark freeze|-18 320 1.2 3.7 7.7 54 108
 Play through|-16 990 .085 .46 4.5 24 108
 Flutter|-18 1300 .26 1.7 5.7 24 108
 Slow grain swell|-18 910 1.2 7.2 11 24 102
guitar|-31 670 0 0 2.5 24 108
 Glass neck|-31 670 0 0 2.5 24 108
 Volume swell|-32 540 .58 .06 4.1 24 108
 Slow strum|-29 520 0 .01 4 24 108
 Dark baritone|-23 1400 0 0 2.1 24 102
 Muted pattern|-30 1200 0 0 .24 24 108
 Twelve string|-32 830 0 0 3.2 24 108
 Bridge twang|-27 1700 0 0 .9 24 108
 Slow warm swell|-28 460 1.3 .08 4.1 24 102
 Thumb and neck|-31 360 0 0 1.7 24 96
 Warm breakup|-30 630 0 0 1.4 24 108
 Harp roll|-30 610 0 .03 4 24 108
 Hidden pick|-29 670 .2 .045 4 24 108
 Dark stops|-30 440 0 0 .49 24 96
 Clean bell|-28 1900 0 0 2.3 30 108
 Thick growl|-28 920 0 .04 4 24 102
 Dry rolled chord|-30 580 0 0 .76 24 108
hand-horn|-28 620 .025 .21 4.2 36 108
 Hand on the C crook|-28 620 .025 .28 4.3 36 108
 Crook in F|-26 840 .02 .74 4.7 48 108
 Open tube only|-25 830 .015 .13 4.1 36 108
 All in the hand|-29 590 .03 .57 4.6 24 108
 One colour|-26 540 .09 .41 4.4 30 108
 Half a hand|-28 560 .055 1.1 5.1 30 108
 Wide lips|-26 630 .045 .2 4.2 24 108
 Ladder of a tenth|-25 680 .05 .64 4.6 36 108
 Quick lip slurs|-22 880 .01 .11 4.1 42 108
 Slow climb at dusk|-25 430 .22 1.7 5.7 30 108
 Two horns apart|-28 600 .035 .63 4.6 30 108
 Far horn|-26 420 .04 1.6 5.6 24 78
 Across the water|-29 620 .01 .16 4.2 24 108
 Hunting call|-24 1100 .01 .075 4.1 36 108
 Rough start|-28 760 .01 .18 4.2 24 108
 Hand tremble|-27 630 .085 .45 4.5 24 108
 Slow hand wave|-29 580 .2 1.2 5.2 30 108
 Basso crook|-26 1100 .045 .34 4.3 48 108
 Alto crook|-28 450 .015 .11 4.1 36 108
 Air in the tube|-27 580 .12 .79 4.8 36 108
 Round hum|-27 420 .075 .67 4.7 30 108
 Blown to brass|-29 910 .13 .41 4.4 30 108
 Long swell|-32 620 .52 3.4 7.4 30 108
 Dark corner|-28 420 .19 1.8 5.8 30 108
handpan|-31 590 0 0 2.3 24 108
 Soft hands|-31 590 0 0 2.3 24 108
 Low ding|-29 570 0 0 3.9 24 108
 Halo|-29 580 0 .65 4.6 24 108
 Tongue drum|-29 560 0 .57 4.6 24 108
 Rain taps|-33 770 0 0 .77 24 108
 Knuckles|-30 770 0 0 1.8 24 108
 Bright tongue|-30 600 0 0 3 24 108
 Slit drum|-30 410 0 0 .49 24 108
 Pure tongue|-28 570 0 2.7 6.7 24 108
 Tank drum|-30 530 0 0 3.7 24 108
 Edge overtones|-30 880 0 0 3.1 24 108
 Centre tone|-30 570 0 0 3.3 24 108
 Palm mute|-30 550 0 0 1.3 24 108
 Slow shimmer|-29 620 0 2.6 6.6 24 108
 Bright bloom|-30 680 0 0 3.3 24 108
 Clean steel|-30 600 0 0 1.3 24 108
harp|-29 400 0 0 1.7 24 108
 Concert harp|-29 400 0 0 1.7 24 108
 Glissando|-29 440 0 0 1.7 24 108
 Near the soundboard|-36 730 0 0 .74 24 108
 Long glass ring|-26 350 0 1.3 5.3 24 108
 Muted harp|-29 420 0 0 1.7 24 108
 Koto|-34 1800 0 0 1.1 24 108
 Rising koto|-33 1600 0 0 1.5 24 108
 Guzheng cascade|-34 1300 0 0 2.4 24 108
 Soft silk|-32 920 0 0 2.1 24 108
 Guzheng|-30 1200 0 0 3 24 108
 Dark hollow harp|-32 320 0 0 2.7 24 108
 Short dry pluck|-33 600 0 0 .4 24 108
 Steel shimmer|-29 2200 0 3.4 7.4 24 108
 Whole tone press|-29 1000 0 0 3.9 24 108
 Slow rolled chord|-32 360 0 0 3.5 24 108
 Rings while held|-31 430 0 .085 4.1 24 108
horns|-32 420 1.1 2.6 6.6 30 108
 Horn swell|-32 420 1.1 2.6 6.6 30 108
 Parallel fifths|-27 920 .095 .74 4.7 24 108
 Flugel breath|-28 590 .1 .96 5 24 108
 Low brass choir|-24 420 2.7 3.4 7.4 24 108
 Muted distance|-25 1900 .03 .59 4.6 30 108
 Brass band|-28 880 .41 1.3 5.3 24 108
 Solo horn|-28 410 .08 .79 4.8 24 108
 Parallel fourths|-31 390 .35 1.4 5.4 30 108
 Muted brass swell|-27 1800 .69 2 6 36 108
 Flugel choir|-22 530 .93 1.8 5.8 24 108
 Soft tuba|-28 420 .16 1.3 5.3 24 108
 Horn of air|-29 670 .58 1.7 5.7 24 108
 Glacial horns|-35 400 1.7 5.4 9.4 24 108
 Ballad trumpet|-28 660 .04 .66 4.7 24 108
 Open fifths pad|-23 540 .96 3.1 7.1 24 108
 Trombone|-28 580 .02 .33 4.3 24 108
ice|-31 1300 0 2 6 24 108
 Frozen lake|-31 1300 0 2 6 24 108
 Near ping|-34 1100 0 0 3.1 24 108
 Far crack|-26 1400 .05 1 5 24 108
 Thin ice|-30 2700 0 1.1 5.1 24 108
 Thick ice|-30 600 .005 3.1 7.1 24 108
 Lake at night|-28 1200 .01 4.8 8.8 24 108
 Ice bells|-31 1100 0 1.3 5.3 24 108
 Brittle snap|-32 2100 0 0 .73 24 108
 Far shores|-29 1200 .005 .38 4.4 24 108
 Slow thaw|-27 740 .01 8 12 24 108
 Zing|-26 3000 .025 0 3.1 24 108
 Deep floe|-30 580 0 4 8 24 108
 Plate tones|-33 1600 0 0 3.4 24 108
 Restless ice|-31 1500 0 2.8 6.8 24 108
 Clear ping|-33 1200 0 0 2.4 24 108
 Distant field|-26 1300 .01 3 7 24 108
isochronic|-22 130 .11 .95 5 42 108
 Ten a second|-22 130 .11 .95 5 42 108
 Six a second|-24 150 .21 .91 4.9 42 108
 Four soft|-22 130 .52 1.9 5.9 42 108
 Three a second|-24 150 .1 .82 4.8 42 108
 Slow swell|-23 140 .03 2.6 6.6 42 108
 One in two seconds|-23 130 .1 .75 4.8 42 108
 Sixty six a minute|-25 160 .015 0 3.9 42 108
 Slowing from one|-24 140 .15 1.4 5.4 42 108
 Fourteen a second|-23 130 .085 .47 4.5 24 108
 Eighteen light|-23 140 .52 2 6 42 108
 Forty smooth|-22 130 .18 1.3 5.3 24 108
 Forty clicks|-27 140 .015 .38 4.4 24 108
 Forty in noise|-26 140 .6 2 6 24 108
 Left then right|-22 140 .1 .99 5 42 108
 Ten to six|-23 140 .93 1.8 5.8 24 108
 Twelve to four|-25 160 .18 2.3 6.3 24 108
 Eleven to two|-23 130 .94 3.1 7.1 42 108
 Eight to sixteen|-23 150 .14 .93 4.9 42 108
 Noise at ten|-25 140 .1 .46 4.5 24 108
 Two a second|-22 140 .02 .78 4.8 42 108
 Eight short|-26 150 0 .27 4.3 24 108
 Five and air|-24 140 .27 .91 4.9 42 108
 One blip a second|-25 140 0 .11 4.1 42 108
 Warm for low keys|-23 170 .35 2.6 6.6 42 108
ladder-bass|-36 170 0 0 .41 24 108
 Sequence bass|-36 170 0 0 .41 24 108
 Pedal drone|-23 91 0 .5 4.5 24 108
 Soft sub|-25 40 0 .5 4.5 24 84
 Singing lead|-29 260 0 .53 4.5 24 108
 Slow opener|-33 200 0 .01 4 24 108
 Rubber pluck|-37 560 0 0 .58 24 108
 Felt bass|-32 64 0 0 1.4 24 108
 Slow pluck|-30 450 0 0 1.6 24 108
 Hollow fall|-34 94 0 .03 4 24 66
 Low reed|-29 96 0 .53 4.5 24 108
 Pure pedal|-30 79 0 .53 4.5 24 60
 Slow breathing|-31 140 0 .49 4.5 24 108
 Thick unison|-30 150 0 .48 4.5 24 108
 Warm growl|-32 75 0 .51 4.5 24 108
 Whistling drone|-27 790 0 .52 4.5 24 108
 Gliding lead|-31 180 0 .41 4.4 24 108
magnet-piano|-22 370 .56 .99 5 24 108
 Glass swell|-22 370 .56 .99 5 24 108
 Felt and magnets|-23 430 0 1.4 5.4 24 108
 High whistle|-21 3000 .6 .79 4.8 24 108
 Bowed glass|-20 510 .14 .5 4.5 24 108
 Slow tide|-28 590 1.4 3.2 7.2 24 108
 Overtone choir|-16 1300 1.2 1.9 5.9 24 108
 Soft hammer|-24 330 0 .66 4.7 24 102
 Dark wood|-21 380 .05 .96 5 24 84
 Twelfth organ|-15 940 .08 .25 4.3 24 108
 Octave halo|-23 740 1.4 2.5 6.5 24 108
 Quick reed|-20 460 .03 .15 4.2 24 108
 Wide shimmer|-24 440 .94 2 6 24 108
 Ringing room|-25 410 2.6 3.9 7.9 24 108
 Low magnets|-24 660 1.3 2.5 6.5 24 102
 Ripple|-20 1100 .1 1.3 5.3 24 108
 Still sine|-21 380 .29 1 5 24 108
mallets|-32 540 0 0 .41 24 108
 Soft marimba|-32 540 0 0 .41 24 108
 Rolled marimba|-32 550 0 .27 4.3 24 108
 Motor vibes|-28 560 0 0 3.2 24 108
 Still vibes|-27 570 0 .22 4.2 24 108
 Rolled vibes|-30 570 0 2.1 6.1 24 108
 Glockenspiel|-30 1200 0 0 3.6 24 108
 Celesta|-28 570 0 0 1.6 24 108
 Dry xylophone|-38 700 0 0 .18 24 108
 Warm xylophone|-31 540 0 0 .98 24 108
 Xylophone roll|-30 570 0 .44 4.4 24 108
 Resonator bells|-29 640 0 1.9 5.9 24 108
 Glockenspiel roll|-30 620 0 .66 4.7 24 108
 Open celesta|-29 560 0 .46 4.5 24 108
 Tremolo celesta|-31 560 0 0 1.8 24 108
 Slow pulse vibes|-28 560 0 6.1 10 24 108
 Humming marimba|-31 550 0 0 1.4 24 108
modal-bells|-28 650 0 2.3 6.3 24 108
 Singing bowl|-28 650 0 2.3 6.3 24 108
 Rubbed bowl|-29 650 .23 8 12 24 108
 Church bell|-25 980 0 8 12 24 108
 Vibraphone|-29 560 0 .03 4 24 108
 Music box|-34 820 0 0 1.8 24 108
 Kalimba|-30 570 0 0 1.6 24 108
 Glass harp|-31 610 .42 4.2 8.2 24 108
 Gong|-33 600 0 8 12 24 108
 Tapped glass|-32 790 0 0 3.1 24 108
 Shivering glass|-29 650 0 2.6 6.6 24 108
 Distant bell|-29 420 0 8 12 24 108
 Bowed bell|-30 330 .3 8 12 30 108
 Dark bowl|-28 560 0 8 12 24 108
 Rubbed gong|-29 650 .39 8 12 24 108
 Wood bars|-32 710 0 0 .76 24 108
 Wind chimes|-30 2300 0 .91 4.9 24 108
night-drum|-37 620 .29 .48 4.5 24 108
 Fingertip pad|-37 620 .29 .48 4.5 24 108
 Speaking bass|-36 170 0 0 2.3 24 108
 Rubbed moan|-60 1200 1.2 .69 4.7 24 108
 Hummed voice|-27 520 .85 1.7 5.7 24 108
 Kettle bells|-32 1600 0 .53 4.5 24 108
 Dry hand keys|-33 1300 0 0 .4 24 108
 Paired skins|-34 580 .23 1.8 5.8 24 108
 Bare thunder|-27 210 .24 4.4 8.4 24 108
 Thread drone|-33 110 .63 2.5 6.5 24 108
 Plucked skin|-30 1900 0 0 1.5 24 108
 Brushed night|-41 1100 .75 .88 4.9 24 108
 Talking drum|-30 520 0 .63 4.6 24 108
 Slow palm|-31 610 0 3.3 7.3 24 108
 Singing rim|-64 870 1.6 5.9 9.9 24 108
 Rain on hide|-31 1300 0 .025 4 24 108
 Frame of sticks|-33 1700 .89 1.2 5.2 24 108
organ|-20 500 .045 .25 4.3 24 96
 Harmonium|-20 500 .045 .25 4.3 24 96
 Chapel flutes|-22 380 .03 .41 4.4 24 108
 Celeste drone|-27 89 1.1 2.5 6.5 24 108
 Full organ|-17 780 .02 .52 4.5 24 108
 Pump organ|-20 590 .085 .33 4.3 24 108
 Tremulant flute|-22 390 .035 .32 4.3 24 108
 Distant pipes|-23 390 1.1 4.3 8.3 24 102
 Hollow quint|-21 620 .07 .66 4.7 24 108
 Beating flutes|-21 370 .65 1.2 5.2 24 108
 Vox humana|-21 470 .05 .6 4.6 24 102
 Accordion|-20 730 .015 .08 4.1 24 108
 Shruti box|-21 410 .56 1.5 5.5 24 108
 Deep pedal|-22 250 .24 1.9 5.9 24 96
 Windy flute|-22 370 .29 1.4 5.4 24 108
 Through the wall|-22 270 .12 .99 5 24 78
 Slow bright bloom|-24 830 1.9 6.3 10 24 108
outdoors|-35 520 1.3 1.3 5.3 24 108
 Dawn chorus|-30 3100 .89 3.5 7.5 24 108
 One blackbird|-24 2900 .36 0 1.8 24 108
 Summer night|-30 4800 .85 2.7 6.7 24 108
 Evening field|-30 4500 2.4 3.6 7.6 24 108
 Pond at dusk|-36 1100 .99 2.2 6.2 24 108
 Spring pond|-35 1000 1 4.1 8.1 24 108
 Small stream|-29 2100 .67 2.6 6.6 24 108
 Fast water|-29 1600 1.2 3.2 7.2 24 108
 Far storm|-33 100 1 3.6 7.6 24 108
 Storm overhead|-35 470 .04 2.4 6.4 24 108
 Porch chimes|-35 760 .04 2.3 6.3 24 108
 Chimes in a breeze|-29 960 .04 1.2 5.2 24 108
 Far woodland|-27 2700 .86 5.1 9.1 24 108
 Lone cricket|-26 4400 .44 1.1 5.1 24 108
 Trickle|-28 3000 .64 1.9 5.9 24 108
 Chime cloud|-43 820 1.2 8 12 24 108
overtone|-23 550 .05 .77 4.8 24 108
 Throat song|-23 550 .05 .77 4.8 24 108
 Still whistle|-22 2100 .17 1.7 5.7 24 108
 Low growl|-23 460 .055 .78 4.8 24 108
 Drone pipe|-22 370 .1 .79 4.8 24 72
 Jaw harp|-19 2100 0 .2 4.2 24 108
 Slow chant|-24 590 .51 2.7 6.7 24 108
 Breath pipe|-23 840 .24 1.3 5.3 24 108
 High whistle|-22 2100 .045 1.3 5.3 24 108
 Open vowels|-23 460 .16 1.3 5.3 24 108
 Reed drone|-25 810 .15 1.7 5.7 24 108
 Quick steps|-24 740 .01 .38 4.4 24 108
 Deep chant|-24 360 .28 2 6 24 108
 Air whistle|-22 2400 .29 1.6 5.6 24 108
 Wide chord|-24 540 .25 2.4 6.4 24 108
 Lip buzz|-22 270 .015 .33 4.3 24 108
 Glass harmonic|-24 1200 .41 3.3 7.3 24 108
pedal-steel|-24 1100 .32 .29 4.3 24 102
 Slow steel|-24 1100 .32 .29 4.3 24 102
 Still glass|-27 1100 1.2 .34 4.3 24 102
 Long slides|-25 1200 .46 .31 4.3 24 102
 Lap slide|-29 1000 0 .095 4.1 24 108
 Singing lead|-25 1200 .69 .32 4.3 24 102
 Picked bell|-26 2400 0 0 2.8 24 108
 Short twang|-24 1500 0 0 1.6 24 108
 Round thumb|-26 790 0 .23 4.2 24 108
 Long swell|-24 1500 1.5 .33 4.3 24 102
 Dark swell|-26 850 .62 .34 4.3 24 102
 Short bloom|-26 810 .17 0 1.7 24 102
 Dying slide|-29 700 0 0 2.9 24 108
 Fading swell|-27 1000 .35 0 3.9 24 102
 Soft bends|-28 700 .15 .08 4.1 24 102
 Wide shake|-23 1600 .17 .25 4.3 24 102
 Swelling slide|-28 860 .8 .15 4.2 24 102
prepared-piano|-30 420 0 .015 4 24 108
 Small orchestra|-30 420 0 .015 4 24 108
 Plain piano|-29 410 0 .035 4 24 108
 Bolt gongs|-31 660 0 0 3.6 24 108
 Light bolts|-30 440 0 0 2.9 24 108
 Rattling bolts|-30 580 0 0 3.8 24 108
 Rubber thunks|-32 440 0 0 .25 24 108
 Soft rubber|-33 410 0 0 .57 24 108
 Felt mute|-32 370 0 0 .87 24 108
 Felt whisper|-30 350 0 0 1.7 24 108
 Paper buzz|-29 650 0 0 1.7 24 108
 Paper sizzle|-29 1700 0 0 1.5 24 108
 Wood blocks|-32 750 0 0 .21 24 108
 Temple gongs|-32 700 0 .62 4.6 24 108
 Tin chimes|-34 880 0 0 .86 24 108
 Loose unisons|-32 490 0 0 3.9 24 108
 Dark orchestra|-29 350 0 .54 4.5 24 108
returning-wave|-27 870 .02 1.2 5.2 24 108
 Dissolving pad|-27 870 .02 1.2 5.2 24 108
 Glass keys|-30 1800 0 .5 4.5 24 108
 Breathing organ|-28 570 .08 .59 4.6 24 108
 Ring bells|-38 2000 0 2.7 6.7 24 108
 Tunnel bass|-38 65 .01 .3 4.3 24 108
 Frozen twelfth|-25 950 .44 3.2 7.2 24 108
 Plucked flicker|-35 1700 0 .26 4.3 24 108
 Twin throw choir|-27 920 .29 2 6 24 108
 Minute drone|-32 150 .98 7 11 24 108
 Shared shimmer|-29 1400 .01 0 3.9 24 108
 Wind in the wall|-28 1700 .24 2.1 6.1 24 108
 Hollow pipes|-34 970 .005 .29 4.3 24 108
 Going out|-34 2200 .005 1.8 5.8 24 108
 Octave asleep|-25 730 .69 4.7 8.7 24 96
 High keys first|-30 1400 .005 .22 4.2 24 108
 Thrown from afar|-28 800 .055 .92 4.9 24 108
rewind|-31 500 1.4 0 2.3 24 108
 Turned piano|-32 510 1.4 0 2.3 24 108
 Stops dead|-29 580 .77 0 .82 24 108
 Slow bloom|-35 450 3.4 2 6 24 108
 Bell arrival|-35 950 2.4 1.4 5.4 24 108
 Pluck back|-32 420 .57 0 .63 24 108
 Bowl gather|-36 470 4.9 8 12 24 108
 Let go|-32 450 4 .96 5 24 108
 Held bowl|-36 480 4 7.6 12 24 108
 Snap shut|-32 660 .18 0 .22 24 108
 Worn reel|-32 370 1.9 0 2.8 24 108
 Ghost room|-33 480 2.8 0 3.4 24 108
 Late surge|-31 540 2.5 0 3.2 24 108
 Beating bells|-35 1100 4 .84 4.8 24 108
 Soft return|-32 350 1.1 0 2.7 24 108
 Mirror note|-34 440 .93 .46 4.5 24 108
 Wide drift|-30 370 4 .4 4.4 24 108
ridge-lines|-24 1200 .12 .88 4.9 24 108
 Slow train|-21 1800 .66 2.9 6.9 24 108
 Bowed cliffs|-24 1200 .12 .88 4.9 24 108
 Cliff lead|-23 1800 .65 .16 4.2 24 108
 Dune bass|-28 230 0 .28 4.3 24 108
 Tower pluck|-28 2600 0 0 1.5 24 108
 Pine strings|-23 1500 1.1 .69 4.7 24 108
 Fifth voices|-23 960 .43 1.7 5.7 24 108
 Still organ|-23 880 .005 .25 4.3 24 108
 Haze drone|-28 190 2.1 6.8 11 24 108
 Winter bells|-28 4400 0 0 2.8 24 108
 Felt keys|-27 580 0 .17 4.2 24 108
 Reed evening|-23 920 .035 .17 4.2 24 108
 High pass train|-20 3200 .65 4.1 8.1 24 108
 Climbing swells|-22 1900 .68 1.5 5.5 24 108
 Wind on stone|-21 3400 .76 3.1 7.1 24 108
 Needle flutter|-20 2500 .01 .28 4.3 24 108
ringing-order|-25 680 .015 1.5 5.5 24 102
 Evening peal|-25 680 .015 1.5 5.5 24 102
 Melted row|-26 430 1.1 3.6 7.6 24 102
 Plain glass keys|-31 810 .02 .64 4.6 24 108
 Plucked canon|-32 290 .005 .98 5 24 108
 Covered bass|-30 160 .04 .42 4.4 24 108
 Half muffled bells|-37 920 .56 2.5 6.5 24 102
 Slow hum|-24 240 2.4 6.9 11 24 108
 Moving air|-25 1400 .41 1.6 5.6 24 108
 Reeds round a chord|-25 360 .76 1.7 5.7 24 108
 Answering sides|-37 670 0 1.2 5.2 24 108
 Quarter hour|-26 1100 2.2 3.8 7.8 24 108
 High treble|-22 2700 .11 2.1 6.1 24 60
 Dodging lights|-26 1700 .02 1.3 5.3 24 96
 Hollow loom|-34 1200 .02 1.4 5.4 24 108
 One after another|-26 220 .56 1.3 5.3 24 108
 Leather and stone|-28 980 0 2.5 6.5 24 108
rose-window|-24 680 0 1.9 5.9 24 108
 Slow cathedral|-28 360 1.5 5.2 9.2 30 108
 Hollow reed|-26 1300 .56 .24 4.2 24 108
 Three-petal flute|-27 380 .09 .44 4.4 24 108
 Glass plucks|-33 1500 0 0 1.6 24 108
 Chime wheel|-36 1400 0 .73 4.7 24 108
 Petal bass|-40 210 .005 .13 4.1 24 108
 Opening keys|-40 3100 0 .54 4.5 24 108
 Still drone|-34 550 2.3 8 12 36 108
 Whirling choir|-27 750 .88 1.4 5.4 24 108
 Dust lace|-27 3200 3.1 2.1 6.1 24 108
 Broken panes|-27 1400 1.5 1.4 5.4 24 108
 Passing light|-29 1100 .015 2.9 6.9 24 108
 Bronze gong|-34 1200 0 2.3 6.3 24 108
 Night organ|-27 370 .05 .38 4.4 24 108
 Frost on the rim|-29 4200 .005 3.2 7.2 24 108
 Stone knocks|-42 650 0 .06 4.1 24 108
sampler|-19 460 .02 .4 4.4 24 108
 Soft flute|-22 450 .02 .4 4.4 24 108
 Tape choir|-16 230 .26 1.9 5.9 30 108
 One shot|-21 420 .055 0 3 24 108
 Backwards|-21 440 .34 0 3 48 108
 There and back|-20 240 .6 3 7 30 108
 Worn tape|-19 450 .04 .98 5 24 108
 Attack only|-22 370 .055 0 .31 24 108
 Fluttering start|-20 510 .055 .46 4.5 24 108
 Frozen slice|-19 460 .42 3.3 7.3 24 108
 Breathing loop|-22 470 .1 1.2 5.2 24 108
 Rising swells|-21 440 .3 .54 4.5 48 108
 Backward drift|-20 340 .32 2.3 6.3 24 108
 High glass|-18 920 .055 1.7 5.7 24 108
 Low fifth pad|-16 300 .14 1.3 5.3 24 108
 Far away swell|-21 300 .7 4 8 24 78
 Deep slow drone|-28 33 1 5.9 9.9 30 108
setting-glass|-36 980 0 1.9 5.9 24 108
 Cooling by the door|-36 980 0 1.9 5.9 24 108
 Crystal dawn|-39 710 0 6.4 10 24 108
 Quenched keys|-32 580 0 .16 4.2 24 108
 Molten bass|-35 110 0 .45 4.5 24 108
 Salt drone|-33 420 .005 4.3 8.3 24 108
 Shattered bells|-34 1900 0 1.7 5.7 24 108
 Pouring texture|-35 700 .18 2.4 6.4 24 108
 Remelting swells|-30 1400 .27 1.3 5.3 24 108
 Sugar plucks|-36 650 0 .42 4.4 24 108
 Obsidian voices|-30 790 .21 1.8 5.8 24 108
 Frozen pad|-28 690 .22 5.8 9.8 24 108
 Bronze in the sand|-39 770 0 1.4 5.4 24 108
 Let go to ring|-38 890 4 7.6 12 30 108
 Cold top|-37 790 0 .88 4.9 24 108
 Waiting chimes|-29 1600 .3 2.8 6.8 36 108
 Grains on the floor|-38 3600 0 .55 4.6 24 108
shortwave|-25 300 .05 1.1 5.1 30 108
 Far whistle|-24 390 .05 1.1 5.1 30 108
 Clear carrier|-22 260 .005 .4 4.4 24 108
 Slow dial|-25 310 .26 2.4 6.4 24 108
 Night swell|-25 320 .64 4.3 8.3 30 108
 Beating pair|-25 260 .17 1.7 5.7 30 108
 Fast flutter|-24 290 .005 .5 4.5 36 108
 Two tone call|-24 420 .05 1.2 5.2 24 108
 Low answer|-24 230 .1 1.9 5.9 30 108
 High chatter|-24 730 .06 .54 4.5 30 108
 Time pips|-25 270 .005 .26 4.3 30 108
 Quick pips|-26 330 .015 .62 4.6 36 108
 Far voices|-20 810 .29 1.4 5.4 24 108
 Slow murmur|-26 400 .47 3.3 7.3 24 108
 Lost station|-26 510 .2 1.7 5.7 24 108
 Storm static|-24 850 .1 1.5 5.5 24 108
 Telephone line|-24 280 .035 .96 5 42 108
singing-sand|-29 710 .09 1.6 5.6 24 108
 Dune pad|-29 710 .09 1.6 5.6 24 108
 Bass slope|-35 130 .015 .24 4.2 24 108
 Squeaking keys|-36 1200 0 .06 4.1 24 108
 Glass beach bells|-34 1500 0 0 2.3 24 108
 Dissolving voices|-25 1400 .31 2.8 6.8 24 108
 Aftershocks|-37 310 .015 3.1 7.1 42 108
 Locked drone|-30 330 .44 4.3 8.3 24 108
 Cluster organ|-25 870 .015 .18 4.2 24 108
 Flint plucks|-36 1700 0 0 .68 24 108
 Far rain|-27 1400 .29 3.1 7.1 24 108
 Slips on the ridge|-38 1300 .01 .07 4.1 24 108
 Wet hollow|-27 280 .15 .45 4.5 42 108
 Whistling crest|-27 2300 .05 .71 4.7 24 108
 Night crossing|-27 500 .98 5.9 9.9 24 108
 Running pulse|-27 1300 .025 .33 4.3 24 108
 Glass drift|-24 2000 .38 8 12 24 108
slow-accord|-31 740 0 1.9 5.9 24 108
 Bell into chord|-31 740 0 1.9 5.9 24 108
 Bell becomes organ|-28 590 0 .71 4.7 24 108
 Scattered dawn|-57 680 3.2 4.5 8.5 48 108
 Half bent keys|-31 430 0 .1 4.1 24 108
 Squeezed bass|-38 51 .18 .3 4.3 24 108
 Never resting pad|-26 470 .68 3.8 7.8 54 66
 Stepped glass|-35 980 .015 2.4 6.4 24 108
 Halo of the bass|-34 99 1.5 4.6 8.6 24 108
 Quick pluck|-27 1200 0 0 1.5 24 108
 Swinging choir|-26 710 .37 .98 5 24 108
 Raw metal drone|-27 200 1 5.4 9.4 24 108
 In and out of metal|-52 670 1.5 2.5 6.5 42 108
 Tuned wind|-59 670 .91 2.6 6.6 60 108
 Cooling plate|-29 1700 .51 3.2 7.2 24 108
 Ticking tones|-32 610 0 .51 4.5 24 108
 Dark bars|-32 380 .24 2 6 36 108
spun-wire|-27 770 .01 3.6 7.6 24 108
 Spun wire|-27 770 .01 3.6 7.6 24 108
 Feather wheel|-29 490 .005 6.1 10 24 108
 Last turns|-31 740 .01 2.7 6.7 24 108
 Overtone ladder|-29 2100 .45 3.1 7.1 24 108
 Card in the wheel|-33 600 .005 1.4 5.4 24 108
 Skin bass|-36 230 0 .33 4.3 24 108
 Nail bells|-31 3300 0 1.5 5.5 24 108
 Air drone|-37 280 .1 7.9 12 24 108
 Geared arpeggio|-30 2200 .65 .49 4.5 24 108
 Woven voices|-30 490 .005 3.6 7.6 24 108
 Plain plucked keys|-34 750 .01 0 2.4 24 108
 Strummed fan|-29 1600 .12 1.3 5.3 24 108
 Rocking cradle|-32 810 0 4.7 8.7 24 108
 Heavy wheel|-31 290 .44 8 12 24 108
 Wire glass|-27 2800 .03 5 9 24 108
 Puffed reeds|-32 520 .02 .7 4.7 24 108
staircase|-21 560 .13 1.2 5.2 24 96
 Chord stairs|-21 560 .13 1.2 5.2 24 96
 Slow ascent|-21 590 .55 2.6 6.6 48 72
 Slow descent|-22 430 .54 2.5 6.5 42 66
 Still organ|-20 640 .015 .33 4.3 24 108
 Semitone climb|-21 590 .095 1.2 5.2 48 72
 Falling steps|-20 780 .09 1.2 5.2 42 60
 Chord descent|-21 410 .35 1.9 5.9 24 84
 Quick arpeggio|-20 990 .005 .53 4.5 24 108
 Glass spiral|-19 1900 .81 3.3 7.3 54 72
 Low tide|-24 170 1.2 4 8 24 108
 Reed stairs|-20 680 .035 .59 4.6 24 96
 Wide drift|-23 680 1.3 5.2 9.2 24 108
 Narrow beam|-21 550 .02 1.2 5.2 54 108
 Siren rise|-20 760 .14 1.2 5.2 54 78
 Sliding chord|-22 440 .7 2.4 6.4 24 96
 Hollow pad|-22 440 .86 3.3 7.3 24 96
standing-water|-25 860 .005 1.4 5.4 24 108
 Pool pad|-25 860 .005 1.4 5.4 24 108
 Late bass|-36 140 .01 .51 4.5 24 108
 Ripple keys|-30 1100 0 .36 4.4 24 108
 Stripe flute|-32 430 .18 .35 4.4 24 108
 Mercury bells|-34 3600 0 .47 4.5 24 108
 Oil drone|-34 160 3.1 6 10 24 108
 Eightfold shimmer|-23 2800 .56 3.2 7.2 24 108
 Quarrelling swells|-30 1000 1.1 2.6 6.6 24 108
 Pin pluck|-35 930 0 .06 4.1 24 108
 Throat of water|-24 1200 .025 .52 4.5 24 108
 Grey sea|-31 570 2.3 4.6 8.6 24 108
 Light on the floor|-25 1400 0 1.8 5.8 24 108
 Dripping cave|-33 590 0 .42 4.4 24 108
 Canal reeds|-24 820 .02 .45 4.5 24 108
 Alternate squares|-26 1200 .1 .67 4.7 24 108
 Boulder|-31 1200 0 1.7 5.7 24 108
still-point|-24 92 .37 1.6 5.6 30 108
 Half minute pass|-24 90 .56 2 6 30 108
 One minute pass|-24 88 .8 3.2 7.2 24 108
 Two minute pass|-26 96 1.4 8 12 24 108
 Pure crossing|-23 86 .17 2 6 24 108
 Warm crossing|-24 110 .55 2.5 6.5 24 108
 Slow split pass|-24 120 .8 3.9 7.9 24 108
 Near unison|-24 87 1.3 3.4 7.4 24 108
 Deep slow beat|-24 90 .61 2.4 6.4 24 108
 Faint slow beat|-25 100 1.5 1.7 5.7 24 108
 Soft bloom|-28 110 1.6 8 12 24 108
 Sine in one ear|-21 92 .35 2 6 24 108
 Split and pure|-19 84 .35 2 6 24 108
 Half split|-22 100 .18 2 6 24 108
 Full and split|-21 120 .35 2 6 24 108
 Quick sweep|-23 94 .075 .91 4.9 24 108
 Third each side|-23 87 .075 .54 4.5 24 108
 Fifth reach|-23 85 .38 2 6 24 108
 Octave reach|-24 81 .37 2 6 24 108
 Even match|-23 93 .23 3.6 7.6 24 108
 Slow swell|-26 90 1.7 6.2 10 30 108
 Long tail|-24 94 .015 8 12 24 108
 Full short tones|-23 120 .005 .19 4.2 24 108
 Short tones|-23 91 0 .1 4.1 24 108
string-bass|-29 170 0 0 2.8 24 102
 Warm fingers|-29 170 0 0 2.8 24 102
 Bright pick|-30 260 0 0 2.9 24 102
 Muted thud|-31 120 0 0 .22 24 90
 Singing fretless|-30 200 0 0 3.2 24 102
 Round upright|-31 99 0 0 .52 24 96
 Long wooden ring|-30 110 0 0 3.3 24 96
 Dark flat strings|-30 130 0 0 1 24 78
 Quiet deep fretless|-29 130 0 .74 4.7 24 90
 Pick with a rattle|-30 260 0 0 1.6 24 108
 Near the bridge|-31 270 0 0 .99 24 102
 Thumb at the neck|-30 130 0 .025 4 24 90
 Muted pick|-30 180 0 0 .59 24 102
 Let it ring|-28 150 0 1.1 5.1 24 96
 Growling fretless|-30 310 0 0 2 24 102
 Slapped upright|-31 140 0 0 1.1 24 108
 Dark soft upright|-30 82 0 0 1.1 24 72
string-machine|-23 650 .34 1.2 5.2 24 78
 Ensemble strings|-23 650 .34 1.2 5.2 24 78
 Slow strings|-25 490 1.3 3.9 7.9 24 102
 Glass|-21 980 .69 2.5 6.5 24 108
 Cellos|-25 330 .4 1.6 5.6 24 102
 Dry saws|-20 790 .005 .26 4.3 24 108
 Low fog|-25 210 .95 3.3 7.3 36 84
 Bright shimmer|-20 1100 .17 .92 4.9 24 108
 Plain organ|-22 600 0 .055 4.1 24 108
 Slow wide ensemble|-21 640 .58 2 6 24 108
 Hollow strings|-23 790 .24 1.4 5.4 24 108
 Violas|-23 470 .13 .55 4.5 24 102
 Three octaves|-20 810 .05 .78 4.8 24 108
 Long cello swell|-25 310 1.8 8 12 36 96
 Detuned strings|-22 650 .34 1.8 5.8 24 84
 Muted violins|-23 600 .59 1.3 5.3 24 96
 Bowed bass|-34 140 .035 .46 4.5 24 84
sub-bass|-17 76 0 .27 4.3 24 108
 Soft sub|-17 76 0 .27 4.3 24 108
 Pure sine|-17 74 .01 .4 4.4 24 108
 Long boom|-20 94 0 .29 4.3 24 108
 Short thump|-22 86 0 0 .48 24 108
 Small speaker hum|-17 110 .015 .33 4.3 24 108
 Slow swell|-18 77 1 3.3 7.3 24 108
 Gliding sub|-16 83 .04 1 5 24 108
 Driven pulse|-22 91 0 0 .95 24 108
 Deep dive|-19 150 0 .91 4.9 24 108
 Soft pulse|-22 79 .04 0 1.2 24 108
 Dark drone|-17 110 .61 5.3 9.3 24 108
 Pedal tone|-17 100 .005 .085 4.1 24 108
 Dub weight|-21 83 0 0 1.7 24 108
 Hard knock|-21 120 0 0 .51 24 108
 Falling sigh|-19 80 .3 0 3.9 24 108
 Hollow square|-16 89 0 .13 4.1 24 108
tanpura|-30 180 0 1.9 5.9 24 108
 Morning raga|-30 180 0 1.9 5.9 24 108
 Slow wall|-29 330 0 1.7 5.7 24 108
 Ma tuning|-30 180 0 1.7 5.7 24 108
 Closed jawari|-31 130 0 1.9 5.9 24 108
 Monochord|-29 130 0 1.9 5.9 24 108
 Evening Ni|-29 290 0 1.7 5.7 24 102
 Fast buzzing round|-28 210 0 1.8 5.8 24 108
 Low Ma gourd|-30 130 0 1.7 5.7 24 108
 Bright Ni shimmer|-28 290 0 1.7 5.7 24 102
 Plain plucked four|-27 400 0 1.7 5.7 24 108
 Slow wide beating|-29 250 0 1.8 5.8 24 108
 Mono gourd drone|-31 270 0 1.7 5.7 24 108
 Ma full bloom|-29 240 0 1.9 5.9 24 108
 Dark slow Ni|-29 160 0 1.8 5.8 24 102
 Quick dry round|-31 130 0 1.5 5.5 24 108
 Bare string buzz|-28 400 0 1.7 5.7 24 108
tape-orchestra|-20 1100 .055 .26 4.3 24 108
 Three violins|-20 960 .055 .085 4.1 24 108
 Slow strings|-21 970 .36 1.2 5.2 24 108
 Horn chorale|-28 440 .14 .46 4.5 24 108
 Half-speed horns|-29 230 .29 1.3 5.3 24 108
 Flutes on tape|-28 410 .05 .2 4.2 36 108
 Orchestra reeds|-20 820 .035 .23 4.2 24 108
 Tape choir|-21 860 .14 .59 4.6 24 108
 Worn choir|-22 860 .2 .92 4.9 24 108
 Cello bed|-22 320 .32 1.6 5.6 24 108
 Lost reel|-22 240 .085 .51 4.5 42 108
 Cello section|-22 570 .13 .86 4.9 24 108
 Slowed choir|-21 460 .56 2.6 6.6 24 108
 Still flutes|-27 410 .085 .8 4.8 30 108
 Strings run out|-22 770 .045 0 3 24 108
 Low reeds|-21 460 .2 1.9 5.9 24 108
 Sunken strings|-23 450 .77 4 8 24 96
thesis|-25 580 .32 2 6 24 108
 Thesis Default|-25 580 .32 2 6 24 108
 Glass Choir|-31 500 .67 3.9 7.9 24 108
 Drifting Minor|-24 510 .53 2.9 6.9 24 108
 Gravity Well|-14 880 .26 4.9 8.9 24 108
 Strummed Lydian|-21 510 .055 1.2 5.2 24 108
 Fixed Full Stack|-20 440 .35 2.4 6.4 24 108
 Pentatonic Breath|-26 500 .1 1.5 5.5 24 108
 Dark Phrygian|-20 480 .7 5.9 9.9 24 108
 Sparse Mirror|-26 560 .3 2.4 6.4 24 108
 Whole tone haze|-23 810 2 6.8 11 36 108
 Blues strum|-23 410 .05 .69 4.7 24 108
 Locrian shadow|-26 440 1.5 8 12 24 108
 Mixolydian glow|-23 640 .59 3.9 7.9 24 108
 Chromatic whistle|-29 410 .24 1.5 5.5 36 108
 Harmonic minor tide|-26 600 1.4 4.9 8.9 24 108
 Melodic minor lift|-25 690 2.3 5.9 9.9 24 108
tierce-bells|-34 800 0 2.2 6.2 24 108
 Tower in C major|-34 800 0 2.2 6.2 24 108
 Four to three|-33 780 0 8 12 24 108
 Neutral tower|-33 790 0 6.3 10 24 108
 Old tower|-34 610 0 8 12 24 108
 Hum a ninth below|-32 470 0 8 12 24 108
 New tower|-32 1100 0 5.6 9.6 24 108
 Cracked tower|-40 860 0 0 1.8 24 108
 Major bell|-34 820 0 .12 4.1 24 108
 Narrow third|-34 690 0 3.4 7.4 24 108
 Open fourth|-34 890 0 6.8 11 24 108
 Falling thirds|-33 630 0 8 12 24 108
 Carillon in D minor|-34 930 0 0 2.6 24 108
 Lydian carillon|-36 1100 0 .33 4.3 24 108
 Changing keys|-30 350 0 8 12 24 108
 Muffled peal|-36 370 0 0 1.7 24 108
 Handbells in C|-35 880 0 0 3.2 24 108
 Soft handbells|-35 600 0 2.4 6.4 24 108
 Rising handbells|-32 1200 0 1.8 5.8 24 108
 Mantel clock|-36 1100 0 0 2.2 24 108
 Hall clock|-33 860 0 8 12 24 108
 Tiny carillon|-33 1400 0 0 4 24 108
 Rubbed in C major|-37 580 .17 2.8 6.8 24 108
 Rubbed suspension|-37 590 .14 4 8 24 108
 Rubbed old rim|-37 800 .24 7 11 24 108
tine-piano|-21 330 0 .045 4 24 108
 Soft suitcase|-21 330 0 .045 4 24 108
 Bell tines|-24 590 0 .03 4 24 108
 Barking stage|-23 350 0 .03 4 24 108
 Dark felt|-20 320 0 .15 4.2 24 96
 Slow pan|-20 330 0 .25 4.3 24 108
 Tremolo|-21 330 0 .015 4 24 108
 Long sustain|-18 340 0 .67 4.7 24 108
 Glass bells|-25 610 0 0 2.2 24 108
 Short tines|-22 320 0 0 1.5 24 108
 Dampers off|-21 340 0 1.4 5.4 24 108
 Underwater keys|-20 330 0 1.4 5.4 24 84
 Glacial pan|-19 350 0 .73 4.7 24 108
 Deep throb|-22 340 .3 .26 4.3 24 96
 Fast shimmer|-21 330 0 0 3.5 24 108
 Reedy flutter|-20 360 0 .04 4 24 108
 Warm overdrive|-19 360 0 .095 4.1 24 102
 Clean and open|-20 340 0 .22 4.2 24 108
turned-time|-34 580 .01 1.6 5.6 36 108
 Turning bells|-34 580 .01 1.6 5.6 36 108
 Hovering glass pad|-27 1800 1.1 2.2 6.2 24 108
 Keys that turn|-34 860 .005 .89 4.9 24 108
 Short sand plucks|-36 1600 0 0 3.8 24 108
 Reed bass|-37 160 .025 .27 4.3 24 96
 Palindrome bells|-31 1500 .005 3 7 24 108
 Opposed drone|-36 170 .81 2.6 6.6 24 102
 Falling texture|-30 2000 .01 1.7 5.7 24 108
 Returning voices|-30 820 .18 1.6 5.6 24 102
 Neighbour pulses|-42 650 .015 .21 4.2 24 108
 Long glass|-37 2700 .005 7 11 24 108
 Both bulbs|-38 640 .01 1.9 5.9 24 108
 Drum of sand|-40 880 0 .52 4.5 24 108
 Hovering hum|-38 620 .38 2.6 6.6 24 108
 High tide of bells|-37 590 .14 5.3 9.3 24 108
 Dust on a skin|-38 900 .13 2.2 6.2 24 108
twin-bars|-32 720 0 0 3.8 24 108
 Four a second|-32 720 0 0 3.8 24 108
 Seven, paired|-32 880 0 0 2.5 24 108
 Slow metal bowl|-29 580 0 6.7 11 24 108
 Glass bowl|-29 580 0 8 12 24 108
 Wood flutter|-34 660 0 0 .78 24 108
 Six, one an ear|-31 580 0 .66 4.7 24 108
 Ten in the air|-33 590 0 0 2 24 108
 Slow sway|-29 580 0 3.1 7.1 24 108
 Two, soft wood|-33 580 0 0 2 24 108
 Three, short|-32 1100 0 0 1.1 24 108
 Eight, hard|-32 1300 0 0 1.5 24 108
 Flam of wood|-33 690 0 0 1.1 24 108
 Dark soft metal|-32 580 0 1.6 5.6 24 108
 Twelve, glass|-33 580 0 0 1.3 24 108
 Damped glass|-30 620 0 0 2.6 24 108
 One, long metal|-30 610 0 8 12 24 108
 Wood knock|-34 1000 0 0 .53 24 108
 Soft wood hum|-34 580 0 0 3.4 24 108
 Scattered metal|-30 630 0 .96 5 24 108
 Glass, middle|-32 580 0 1.1 5.1 24 108
 Bright glass|-31 650 0 .27 4.3 24 108
 Twenty, rough|-34 800 0 0 1.9 24 108
 Half a hertz|-29 990 0 3.5 7.5 24 108
 Ten, wood in air|-35 590 0 0 1.4 24 108
undervoice|-23 550 .1 1.6 5.6 42 108
 Slow door|-25 600 .53 2.4 6.4 24 108
 Cave chant|-26 350 .38 2.7 6.7 24 108
 Tuned drip|-25 510 .035 2 6 24 108
 Twelfth under|-25 330 .57 1.8 5.8 24 108
 Whisper floor|-22 480 .79 3.1 7.1 24 108
 Sub pedal|-26 85 .06 .5 4.5 24 72
 Creak piano|-30 880 0 0 2.1 24 90
 Bronze throat|-23 810 .035 .76 4.8 24 108
 Two monks|-24 480 .24 1.9 5.9 24 108
 Woodpecker pad|-23 960 .24 1.8 5.8 24 108
 Open sky|-24 820 .82 3.5 7.5 24 108
 Cat asleep|-26 490 .34 1.9 5.9 24 108
 Breathing together|-26 580 .81 2.7 6.7 24 108
 Throat bells|-31 1200 .045 0 2.9 24 108
 Reed calf|-28 1000 .025 .21 4.2 24 108
 Elephant dusk|-25 340 .94 2.6 6.6 24 108
unsung-voice|-23 700 .42 1.4 5.4 24 108
 Chapel four|-24 690 .41 2 6 24 108
 Glass descant|-24 960 0 3 7 24 108
 Plucked halo|-27 1000 .28 .76 4.8 24 96
 Bowed fog|-24 680 1.3 5.2 9.2 24 108
 Bell crown|-30 1500 .14 1.1 5.1 24 72
 Beating seconds|-23 1400 .74 .36 4.4 24 108
 Low partner|-25 490 .8 1.4 5.4 24 108
 Breath line|-26 1200 .58 .28 4.3 24 108
 Reed keys|-27 1300 .14 .09 4.1 24 108
 Dark drone|-25 180 .72 5.8 9.8 24 108
 Rippled water|-24 1400 .52 .77 4.8 24 78
 Only the unsung|-23 1800 1 1.7 5.7 24 96
 Struck meetings|-24 1300 .12 .46 4.5 24 96
 Falling thirds|-23 1200 .43 .8 4.8 24 108
 Sliding mouths|-22 1700 .66 1.4 5.4 24 108
 Tenth bass|-31 260 .005 .075 4.1 24 90
walking-voices|-23 670 .27 .94 4.9 42 108
 Settling crowd|-23 690 .28 1.1 5.1 24 108
 Surge hymn|-22 1700 .64 1.8 5.8 24 108
 Perfect pool|-24 600 .82 2.1 6.1 24 108
 Hummed vigil|-26 270 1.6 5.3 9.3 24 108
 Whistling field|-24 610 .26 1.1 5.1 24 108
 Leader alone|-27 1500 .19 1.2 5.2 24 108
 Bass floor|-26 190 .38 1.6 5.6 24 108
 Gathered keys|-31 1100 0 .13 4.1 24 108
 Slow glacier|-24 500 2.1 4.6 8.6 24 108
 Strings on foot|-23 680 .49 1.4 5.4 42 108
 Quarrel|-20 1900 .28 .81 4.8 24 108
 Murmured prayers|-22 970 .075 .54 4.5 24 108
 Bottle plucks|-30 820 .005 0 .81 24 108
 Reed suspensions|-23 1300 1.5 3.8 7.8 24 108
 Whispered night|-24 970 .48 2.1 6.1 24 108
 Marching bows|-25 1100 .035 .51 4.5 24 108
wavetable|-21 420 .53 2.2 6.2 24 108
 Glass morning|-21 420 .53 2.2 6.2 24 108
 Slow choir|-19 1600 .92 3.3 7.3 24 102
 Reed organ|-19 430 .055 .75 4.7 24 108
 Hollow drift|-23 570 1.1 3.9 7.9 24 108
 Spectral cloud|-21 1400 1.4 6.7 11 24 108
 Still sine|-18 300 1.1 2.7 6.7 24 102
 Glass bell keys|-22 1300 0 4 8 24 108
 Beating sines|-22 360 .24 3.9 7.9 24 108
 Humming choir|-21 790 .74 3.2 7.2 24 108
 Vowel flutter|-18 1800 .23 2 6 24 84
 Thick saws|-18 710 .27 2.7 6.7 24 108
 Low bed|-25 170 1.2 6.5 10 24 84
 Narrow pulse|-20 1100 .005 .53 4.5 24 108
 Long hollow wash|-21 620 1.6 8 12 24 108
 Ringing overtones|-20 1100 .94 4.2 8.2 24 90
 Frozen spectrum|-18 2300 .14 5.3 9.3 24 108
west-coast|-32 820 0 0 .75 24 108
 Wooden pluck|-32 820 0 0 .75 24 108
 Soft mallet|-32 520 0 0 .93 24 108
 Hollow bongo|-37 680 0 0 .12 24 102
 Folding drone|-25 480 1.4 2.1 6.1 24 108
 Glass bell|-28 2200 0 0 2.6 24 108
 Rain on wood|-39 930 0 0 .05 24 108
 Deep pulse|-27 460 0 .5 4.5 24 108
 Bright harp|-28 1400 0 0 1.5 24 108
 Slow bloom|-28 990 1.1 1.9 5.9 24 108
 Sine swell|-30 380 .6 3.2 7.2 24 108
 Folded reeds|-32 830 .035 .29 4.3 24 108
 Small chimes|-32 2000 0 0 1.2 24 108
 Thumb piano|-32 680 0 0 .43 24 108
 Long gong|-34 1700 0 0 3.5 24 108
 Hollow pipes|-33 440 .25 1.5 5.5 24 102
 Round bass|-36 94 0 0 1.3 24 108
wheel-and-dog|-27 540 .26 .37 4.4 24 108
 Turning wheel|-27 540 .26 .37 4.4 24 108
 Still wheel|-25 420 .62 1.1 5.1 24 108
 Three barks a turn|-26 720 .28 .37 4.4 24 108
 Even trembling|-24 390 .24 .38 4.4 24 108
 Slow heartbeat|-27 390 .59 .92 4.9 24 108
 Cotton whisper|-28 550 .42 .75 4.8 24 108
 Beating fifth|-25 620 .34 .56 4.6 24 108
 Two voices|-22 1100 .22 .38 4.4 24 108
 Octave below|-30 380 .21 .38 4.4 24 108
 Raw wheel|-25 980 .065 .12 4.1 24 108
 Four to the turn|-24 1100 .54 .37 4.4 24 108
 Limping dance|-24 1300 .14 .19 4.2 24 108
 Open fourth|-23 460 .49 .84 4.8 24 108
 Chapel octaves|-25 520 1.1 1.9 5.9 24 108
 Low fifths|-26 290 .26 .37 4.4 24 108
 Mad dog|-21 1700 .42 .37 4.4 24 108
 Long run down|-26 730 2.6 3.6 7.6 48 108
 Only the drones|-23 470 .26 .37 4.4 24 78
 Only the melody|-26 350 0 .38 4.4 24 108
 Wooden keys|-23 720 0 .085 4.1 24 108
 Fast flutter|-25 1200 .24 .37 4.4 24 108
 Ten seconds a turn|-28 460 1.3 2.8 6.8 24 108
 Bright reel|-28 1400 .13 .19 4.2 24 108
 Behind the wall|-26 250 .28 .37 4.4 24 108
wind-harp|-21 910 .005 1.4 5.4 24 108
 Wind harp|-21 910 .005 1.4 5.4 24 108
 Still air|-21 410 .02 1.4 5.4 24 108
 High gale|-21 2600 0 1.2 5.2 24 108
 Long lulls|-22 980 .08 1.4 5.4 24 108
 Plucked course|-29 390 0 1.2 5.2 24 108
 Glass whistle|-26 2000 .08 1.5 5.5 24 108
 Low hum|-22 380 .13 2.6 6.6 24 108
 Sea breeze|-20 1300 .015 1.1 5.1 24 108
 Shimmer course|-21 1300 0 1.3 5.3 24 108
 Slow swell|-22 760 .73 5 9 24 108
 Bare string|-23 600 0 1.5 5.5 24 108
 Fence wires|-20 880 .055 1.6 5.6 24 108
 Night wind|-20 1100 .02 2.5 6.5 24 108
 Soft pluck|-26 740 0 .63 4.6 24 108
 Overtone ladder|-20 1500 .035 1.4 5.4 24 108
 Storm front|-20 2000 0 1.3 5.3 24 108
wire-lantern|-31 630 0 .7 4.7 24 108
 Octahedron harp|-31 630 0 .7 4.7 24 108
 Cube bells|-34 910 0 5.6 9.6 24 108
 Turning pad|-24 910 1.2 2.4 6.4 24 108
 Ring koto|-33 870 0 .12 4.1 24 108
 Corner whisper|-32 510 .7 1.3 5.3 30 108
 Web dust|-28 650 .23 .44 4.4 24 108
 Glass keys|-32 890 0 0 3.8 24 108
 Tetra drone|-30 120 1.5 8 12 24 108
 Muted lantern|-34 630 0 0 2.9 24 108
 Dark cube bass|-33 90 .005 .17 4.2 24 108
 Slow corners|-31 700 1.1 4.2 8.2 24 108
 Bowed ring|-29 730 .05 .38 4.4 60 108
 Prism marimba|-37 730 0 0 1.5 24 108
 Far bells|-32 810 0 8 12 24 108
 Hollow choir|-25 600 .57 .88 4.9 30 108
 Loops alone|-34 580 0 .08 4.1 42 108
zither|-30 610 0 0 3.5 24 108
 Open zither|-26 1200 0 .18 4.2 24 108
 Concert harp|-28 410 0 2.5 6.5 24 108
 Harp glissando|-28 790 0 2.1 6.1 24 108
 Hammered shimmer|-25 960 .055 3.3 7.3 24 108
 Chord zither major|-27 1800 0 0 2.7 24 108
 Chord zither minor|-27 1800 0 0 2.7 24 108
 Koto pluck|-28 1200 0 0 2.3 24 108
 Twelve-string haze|-27 1100 0 1.6 5.6 24 108
 Single felt string|-30 420 0 .2 4.2 24 108
 Slow sus arpeggio|-27 660 .035 4.3 8.3 24 108
 Minor tremolo|-27 1200 .01 4.7 8.7 24 108
 Slow falling sus|-28 540 .2 4.4 8.4 24 108
 Nasal sus strum|-27 1800 0 0 2.3 24 108
 Felt and halo|-29 400 0 4.3 8.3 24 108
 Quick dulcimer roll|-27 870 0 3.1 7.1 24 108
 Minor glass haze|-26 1600 0 6.1 10 24 108
zone-sampler|-19 500 .02 .26 4.3 24 108
 Keys|-19 500 .02 .26 4.3 24 108
 Soft keys|-18 500 .02 .8 4.8 24 108
 Slow swell|-18 510 .3 2.3 6.3 24 108
 Short and bright|-20 500 .02 .08 4.1 24 108
 Octave down|-19 250 .04 .59 4.6 24 108
 Even touch|-17 520 .02 .4 4.4 24 108
 Let it ring|-19 500 .02 5.3 9.3 24 108
 Muffled keys|-20 360 .02 .46 4.5 24 84
 Fifth up|-19 750 .015 .46 4.5 24 108
 Baritone|-18 380 .035 1 5 24 108
 Octave up glass|-18 1000 .01 1.7 5.7 24 108
 High whisper|-18 1000 .2 2.7 6.7 24 108
 Quarter speed|-20 130 .13 3.3 7.3 36 108
 Low swell|-19 340 .52 4 8 24 108
 Long fades|-19 510 1.2 6 10 24 108
 Sub drone|-28 33 .85 6.6 11 30 108
warm-chorus-pad|-24 390 .7 2.1 6.1 36 108
slow-filter-swell|-26 480 1.2 2.7 6.7 24 102
glass-octave-pad|-23 1400 .49 7 11 24 108
soft-brass-pad|-24 500 .06 4.7 8.7 24 108
low-ember-drone|-26 140 1.3 5.5 9.5 24 90
pulse-width-strings|-23 590 .63 .66 4.7 24 108
ember-sine-organ|-24 320 0 .59 4.6 24 108
synced-saw-pad|-24 1100 .45 2.9 6.9 24 108
high-pass-saw-veil|-22 4600 .43 2.9 6.9 24 108
band-pass-choir|-23 890 .38 2.5 6.5 24 108
ember-tine-keys|-26 380 0 .37 4.4 24 108
resonant-saw-pluck|-26 520 0 0 .63 24 108
ember-breath-pipe|-26 390 .035 1.1 5.1 24 108
ember-music-box|-25 1400 0 .91 4.9 24 108
dimming-saw-pad|-25 380 .02 4.7 8.7 24 108
throbbing-saw-pad|-25 630 .06 2.1 6.1 24 108
harmonic-sweep-drone|-25 260 .69 3.9 7.9 24 96
noise-rain-patter|-23 13000 .36 1.9 5.9 24 108
six-voice-saws|-26 840 .58 .44 4.4 24 108
triangle-tape-pad|-24 220 .18 4.5 8.5 24 96
slow-opening-ember-bass|-25 110 .005 .24 4.2 24 96
ember-saw-pair-bass|-26 94 0 .12 4.1 24 102
glass-ripples|-22 870 .18 2.2 6.2 24 96
vowel-tide|-22 1400 1.3 5.7 9.7 24 102
reed-to-saw-sunrise|-23 560 .63 2.6 6.6 24 108
hollow-undertow|-24 330 1.3 4.1 8.1 24 96
spectral-mist|-24 1300 1.4 7 11 24 108
saw-table-strings|-22 690 .21 .83 4.8 24 102
pulse-table-sweep|-22 560 .11 1.6 5.6 24 108
square-table-lead|-23 520 .025 .31 4.3 24 108
glass-table-chime|-26 2100 0 2.1 6.1 24 108
still-vowel-choir|-22 990 .17 1 5 24 108
reed-table-pipes|-24 560 .015 1.4 5.4 24 108
narrow-pulse-keys|-24 1200 0 .32 4.3 24 90
resonant-saw-keys|-25 600 0 2.8 6.8 24 84
overtone-table-drone|-25 510 .85 3.2 7.2 24 90
beating-saw-drone|-26 190 .83 4 8 24 96
reed-table-celeste|-23 510 .1 .51 4.5 24 90
vowel-table-flutter|-21 1300 .14 2.6 6.6 24 102
spectral-bubbles|-23 2100 .07 1.7 5.7 24 96
whistling-saw-pad|-23 1100 .51 4.7 8.7 24 96
glass-keys-on-record|-26 380 0 8 12 24 96
hollow-table-bass|-25 100 .1 .61 4.6 24 84
ensemble-strings-hall|-24 610 .34 2.2 6.2 24 78
slow-tape-strings|-25 550 2.1 8 12 24 102
phased-string-ensemble|-23 640 .36 2.1 6.1 24 84
glass-strings|-23 950 .82 3.3 7.3 24 108
cello-section|-25 170 .43 1.8 5.8 24 102
viola-rank-room|-23 590 .14 .86 4.9 24 108
full-rank-ensemble|-23 810 .095 .76 4.8 24 108
quick-ensemble-keys|-26 800 .01 .25 4.2 24 108
dim-ensemble-pad|-23 510 .48 2.1 6.1 24 78
saw-rotary-organ|-23 490 0 .46 4.5 24 108
quivering-ensemble|-21 980 .57 2.3 6.3 24 102
string-lead-echo|-24 750 .055 1.9 5.9 24 108
tremolando-ensemble|-24 500 .37 2.9 6.9 24 102
paraphonic-brass|-24 590 .01 .55 4.5 36 108
sympathetic-stabs|-28 1000 .32 2.5 6.5 24 108
long-swell-ensemble|-26 590 2.3 7.9 12 24 90
lossy-ensemble|-23 650 .38 1.3 5.3 24 102
ensemble-on-shellac|-24 870 .38 8 12 24 102
string-machine-fog|-24 590 1.9 8 12 24 108
drifting-saw-drone|-25 120 1.2 8 12 36 84
close-felt-piano|-26 250 0 0 3.8 24 108
slowed-tape-piano|-27 230 0 5.8 9.8 24 108
piano-tape-loop|-27 260 0 8 12 24 108
bowed-piano|-28 280 .32 .88 4.9 24 90
bare-piano-hall|-26 520 .01 .015 4 24 102
half-pedal-piano|-27 290 0 .035 4 24 90
piano-and-its-room|-26 340 .005 .32 4.3 24 108
round-hammer-piano|-27 450 .01 .025 4 24 102
pure-bright-piano|-26 780 .01 .08 4.1 24 102
slow-chorus-piano|-25 360 .02 .71 4.7 24 102
damped-felt-plucks|-25 600 0 .01 4 24 102
stiff-wire-bells|-27 780 .005 .32 4.3 24 102
gritty-tremolo-piano|-27 430 .005 .045 4 24 108
only-the-piano-room|-27 350 .16 .36 4.4 24 102
kitchen-radio-piano|-25 500 .01 .04 4 24 102
piano-string-drone|-29 270 .01 8 12 24 90
dotted-echo-piano|-25 430 .005 .04 4 24 102
pattering-felt-thuds|-25 250 0 0 2.7 24 108
caught-piano-chord|-27 220 .005 6.1 10 24 72
glass-octave-piano|-27 470 .005 .035 4 24 108
suitcase-phaser|-26 280 0 .065 4.1 24 108
tine-tape-echo|-25 310 0 1.8 5.8 24 96
bell-tine-chorus|-24 340 0 .42 4.4 24 108
night-tines|-25 360 .045 5.5 9.5 24 108
rotary-stage-piano|-24 340 0 .51 4.5 24 108
dry-booth-tines|-26 320 0 .045 4 24 108
pedal-down-tines|-26 300 0 .78 4.8 24 108
low-tine-bass|-29 95 0 .02 4 24 108
bell-and-bark-tines|-25 400 0 .36 4.4 24 108
envelope-wah-tines|-24 440 0 .015 4 24 108
reedy-tremolo-keys|-26 330 0 0 3.2 24 108
thumb-tine-plucks|-27 340 0 .005 4 24 108
fluttering-tines|-24 330 0 .86 4.9 24 108
dub-tine-stabs|-31 320 0 1.1 5.1 24 108
tine-celesta|-27 1200 0 0 3 24 108
hollow-tine-pad|-27 320 .01 2 6 24 96
tine-organ-growl|-23 370 0 .55 4.6 24 108
night-radio-tines|-26 390 0 8 12 24 108
tine-cascade|-26 390 0 .015 4 24 108
tine-fog-drone|-27 94 .035 8 12 24 96
felted-tine-bass|-26 76 0 .24 4.2 24 96
barking-tine-bass|-25 96 0 .065 4.1 24 108
tines-over-felt|-25 340 0 .38 4.4 24 108
glass-bell-plate|-24 850 0 3.7 7.7 24 108
ice-chime-crystals|-24 980 0 0 3.3 24 108
temple-bowl-hall|-25 590 .005 5.1 9.1 24 108
water-garden-mallets|-26 710 0 .02 4 24 108
crystal-pad-drift|-24 410 1.2 5.5 9.5 24 108
panning-tine-keys|-25 510 0 0 3.6 24 108
hollow-glass-organ|-24 310 .01 .34 4.3 24 108
operator-strings|-23 580 .35 1.2 5.2 24 108
glass-reed-line|-25 430 .025 .3 4.3 24 108
horn-on-shellac|-25 630 .03 8 12 24 108
glass-wire-harp|-26 480 0 0 1.4 24 108
buzzing-wire-pluck|-26 680 0 0 3 24 108
low-tower-bells|-28 250 0 4 8 24 108
beating-bronze-bars|-26 730 0 .53 4.5 24 108
glass-glockenspiel|-28 690 0 0 1.4 24 108
dry-wooden-bars|-27 390 0 0 .48 24 108
rubbed-glass-rims|-24 360 .49 1.6 5.6 24 108
glass-furnace-hum|-28 130 1.3 7.9 12 24 108
splintered-pane|-25 1100 .17 8 12 24 108
undertone-glass-pad|-24 440 .55 8 12 24 90
glass-mallet-bass|-26 110 0 .05 4 24 108
rubbed-bowls|-25 440 .21 4 8 24 108
kalimba-backwards-echo|-27 700 0 .91 4.9 24 108
motor-vibraphone|-27 600 0 2.5 6.5 24 108
worn-music-box|-29 840 0 2.3 6.3 24 108
distant-gong|-25 540 0 8 12 24 108
short-wood-marimba|-25 360 0 0 .96 24 108
toy-piano-rods|-24 960 0 0 1.1 24 108
felt-hammer-celesta|-25 340 0 0 1.8 24 108
slit-tongue-drum|-26 430 0 0 3.2 24 108
bow-on-vibraphone|-23 430 .34 3.2 7.2 24 108
rubbed-bowl-organ|-24 370 .25 1.4 5.4 24 108
paired-bronze-bars|-28 910 0 0 3.4 24 108
great-tower-bell|-29 180 0 8 12 24 108
brass-disc-crotales|-26 2000 0 1.8 5.8 24 108
long-tube-chimes|-24 1800 0 8 12 24 108
bowed-steel-sheet|-24 370 0 4.3 8.3 24 108
rubbed-bell-hum|-26 180 .28 3.3 7.3 24 108
tapped-icicles|-29 1300 0 0 2.6 24 108
clock-chime-rods|-28 840 0 8 12 24 108
tuning-fork-keys|-26 350 0 0 2.6 24 108
sustained-octave-line|-27 670 1.2 5.4 9.4 24 108
solo-cello-cathedral|-26 130 .35 3.7 7.7 24 108
glass-bow-harmonics|-26 470 1.5 3.9 7.9 30 108
volume-swell-guitar|-26 740 .43 2.7 6.7 24 102
felt-guitar-tremolo|-28 560 0 0 3.2 24 108
close-pizzicato|-25 780 0 0 .62 24 108
steel-wire-pluck|-23 3500 0 0 3.8 24 108
hollow-bow-swell|-25 460 1.8 6.5 11 24 108
pure-dark-strings|-26 320 2.1 6.8 11 30 108
bow-line-and-section|-27 450 .74 6.6 11 24 108
short-bow-strokes|-24 440 .055 .58 4.6 24 108
bridge-bow-tremolo|-23 780 .35 2.7 6.7 42 108
soft-bow-section|-24 420 .88 1.5 5.5 24 108
fiddle-wide-vibrato|-24 550 .095 .83 4.8 24 108
hollow-wire-organ|-25 460 .05 .45 4.5 24 108
beating-wire-drone|-24 150 .49 3.7 7.7 36 108
seasick-wire|-23 420 .27 4.4 8.4 24 108
ringing-psaltery|-24 2200 0 6.3 10 24 102
bow-on-shortwave|-26 690 .67 8 12 24 108
plucks-turned-back|-24 1600 .95 2 6 24 102
one-string-arco-bass|-25 110 .12 .45 4.4 24 108
worn-tape-choir|-22 840 .22 4.1 8.1 24 108
low-monks-cathedral|-26 370 .71 3.4 7.4 24 108
boys-ooh-halo|-22 490 .39 3.3 7.3 24 108
slow-vowel-choir|-25 750 1.1 4.8 8.8 24 108
breath-voices|-23 1300 1.4 6.3 10 24 108
quartet-on-ee|-22 1000 .1 .75 4.8 24 108
rehearsal-room-oh|-23 610 .43 1.2 5.2 24 108
opera-chorus-ah|-22 960 .095 1.3 5.3 24 108
tenors-old-record|-23 640 .3 8 12 24 108
choir-stabs-echo|-23 800 .065 2.8 6.8 24 108
basses-on-ah|-24 380 .38 2.7 6.7 24 108
overtone-choir-drone|-23 980 .56 3.8 7.8 24 84
whispers-pattering|-22 1600 .095 1.2 5.2 24 108
sung-pipe-organ|-23 510 .04 1.2 5.2 24 108
choir-ensemble-pad|-23 610 .72 2.2 6.2 24 108
wavering-choir-eh|-23 670 .72 8 12 24 108
tide-of-voices|-25 550 2.1 7.6 12 24 108
glass-ee-choir|-23 990 .63 2.2 6.2 24 108
baritone-solo-oh|-25 510 .055 1 5 24 108
valley-women-eh|-21 1100 .075 4.5 8.5 24 108
parlour-pump-organ|-25 470 .1 2.1 6.1 24 108
chapel-flutes-nave|-24 370 .06 3.7 7.7 24 108
slow-rotary-organ|-22 640 .02 1.6 5.6 24 108
distant-pipes-swell|-24 420 2.4 7.6 12 24 102
celeste-reed-drone|-25 110 1.1 5.4 9.4 24 90
small-chamber-organ|-23 560 .01 .37 4.4 24 108
bright-parish-organ|-22 980 .02 1.3 5.3 24 108
tonewheel-and-chorus|-23 440 0 .17 4.2 24 108
swell-string-stops|-23 480 .67 1.6 5.6 24 108
trembling-reed-stop|-22 790 .13 2.5 6.5 24 108
hollow-quint-flute|-25 700 .015 1.9 5.9 24 108
struck-pipe-chimes|-25 1400 0 2.7 6.7 24 108
ice-rink-organ|-22 1000 .01 1.5 5.5 24 108
swell-box-breathing|-24 600 .06 1.3 5.3 24 102
upper-ranks-rising|-24 870 1.8 3.3 7.3 24 108
reed-box-drone|-24 460 .47 2.4 6.4 24 108
pedal-and-piccolo|-27 110 .23 1.8 5.8 24 108
ciphering-pipes|-26 420 .18 8 12 24 102
flute-pipe-cascade|-25 570 .005 2.4 6.4 24 108
medium-wave-organ|-23 880 .035 8 12 24 96
reed-organ-pedal|-25 91 .015 .17 4.2 24 84
whistling-voices|-24 710 .43 2.8 6.8 24 108
soft-air-chords|-24 750 1.3 4.5 8.5 24 108
drifting-minor-bands|-24 240 .69 6.8 11 24 108
low-wind-fifths|-25 300 2 8 12 24 108
mirror-line-echo|-24 340 .085 7 11 24 108
noise-flute-close|-26 390 .24 .36 4.4 36 102
noise-octave-pipes|-25 460 .075 .36 4.4 24 60
pedal-tone-whistle|-26 330 .24 2.4 6.4 24 108
plain-mirrored-bands|-24 610 .46 2.5 6.5 24 108
singing-saw-noise|-24 600 .27 1.7 5.7 24 108
noise-chimes-fifth|-28 820 .01 2.2 6.2 24 108
noise-wind-harp|-24 650 .42 4.9 8.9 36 108
five-band-rake|-25 760 .055 3.1 7.1 24 108
hiss-shoreline|-26 610 1.1 4.8 8.8 24 108
humming-mirror-drone|-26 200 1.3 8 12 24 108
far-noise-cluster|-25 410 .72 4.3 8.3 24 108
shellac-noise-bands|-24 570 .7 8 12 24 108
rippling-six-bands|-25 470 .71 6.9 11 24 108
noise-into-strings|-25 560 1.1 4.1 8.1 42 102
reversed-noise-puffs|-27 600 .88 5 9 24 108
tanpura-strings|-26 550 .68 6.1 10 24 108
sub-octave-floor|-28 89 1.5 8 12 24 96
major-light-drone|-25 470 1.3 6.8 11 24 108
fog-cluster-drone|-26 320 1.8 8 12 24 96
latched-pedal-tone|-28 160 2.3 8 12 24 96
small-room-fifths|-26 130 .48 2.7 6.7 24 108
drone-organ-octaves|-23 810 .06 .73 4.7 24 108
minor-drone-plate|-27 140 .79 4.2 8.2 24 108
still-sine-pedal|-25 74 .13 1 5 24 102
string-machine-drone|-22 920 .32 1.5 5.5 42 102
spinning-major-reeds|-25 410 .15 .97 5 24 108
bright-fifth-stack|-25 530 1 4.8 8.8 24 108
swept-overtone-drone|-24 880 .41 3.2 7.2 24 102
flickering-harmonics|-24 300 .62 3.5 7.5 24 108
tuned-air-pipe|-26 430 .34 .88 4.9 24 108
restless-saw-swarm|-25 210 .55 4.5 8.5 24 84
cluster-reed-spring|-25 340 .14 2.2 6.2 24 102
rumbling-air-floor|-25 150 .27 7.2 11 24 84
warped-shellac-minor|-27 350 1.4 8 12 24 108
fifth-keys-echoed|-26 590 .005 2.4 6.4 24 108
low-tape-pad|-23 260 .47 2.4 6.4 30 108
worn-tape-keys|-23 440 .09 3.7 7.7 24 108
sample-and-echoes|-23 420 .07 1.1 5.1 24 108
backwards-swell|-23 320 .45 1.8 5.8 48 108
drifting-sample-loop|-23 310 1.3 8 12 24 108
steady-sample-keys|-24 460 0 .38 4.4 24 108
held-sample-pad|-24 430 .15 2.3 6.3 24 108
full-take-keys|-24 400 .065 0 3.3 24 108
half-speed-take|-25 190 .14 2.1 6.1 36 108
sample-organ-stops|-24 500 0 .96 5 24 108
double-speed-keys|-24 900 0 1.6 5.6 24 108
sample-chirps|-26 2700 .005 0 2.7 24 102
front-edge-pluck|-27 470 .085 0 2.5 24 108
tail-end-keys|-27 350 0 0 2.4 24 108
sample-palindrome|-25 440 .5 5.7 9.7 24 108
backwards-loop-bed|-23 530 .63 8 12 24 108
sample-floor-drone|-26 140 .74 5.1 9.1 24 108
sample-next-door|-23 320 .19 1.3 5.3 24 78
slow-sample-tide|-26 420 2 6.7 11 24 108
quarter-speed-rewind|-27 85 1.5 6.1 10 54 108
frozen-grain-pad|-22 730 .24 6.3 10 24 108
octave-grain-cloud|-23 1300 1.2 4 8 24 108
backwards-grain-wash|-27 380 2.1 4.1 8.1 24 108
slow-tape-stretch|-25 400 .63 4.5 8.5 24 108
scattered-grains|-24 710 .025 2.1 6.1 24 108
sample-as-keys|-26 990 .88 .51 4.5 24 108
plain-grain-cloud|-22 950 .14 1.2 5.2 24 108
grains-left-ringing|-24 2400 0 4.7 8.7 24 108
low-grain-drone|-26 230 .64 6.6 11 24 102
grain-octave-organ|-21 1300 .015 .29 4.3 24 108
slow-grain-pulses|-23 1200 .21 6.8 11 24 108
whole-sound-cloud|-22 980 .065 2 6 24 108
blurred-pitch-swarm|-23 990 .74 5.6 9.6 24 108
buzzing-grain-line|-23 1500 .02 .18 4.2 24 108
backwards-at-speed|-24 1200 .025 1 5 24 108
double-speed-scan|-26 780 .84 1.9 5.9 24 108
fine-grain-flutter|-22 770 .12 2 6 24 108
slowed-sampler-keys|-25 830 .89 .74 4.7 24 108
distant-grain-blur|-25 830 1.8 3 7 24 108
grain-locked-groove|-24 760 .02 8 12 24 108
whistling-wind|-25 470 1.1 8 12 24 108
rain-on-glass|-25 2700 1 3.6 7.6 24 108
slow-shore|-23 1000 2 2.9 6.9 24 108
record-surface|-27 1300 .21 3.8 7.8 24 108
amp-hum|-24 140 .39 1.3 5.3 24 102
wind-harp-strings|-29 480 1 3.4 7.4 24 108
keyhole-whistle|-26 380 .25 .67 4.7 36 108
culvert-wind|-26 160 1.5 4.5 8.5 24 108
dry-grass-gusts|-24 3400 .59 1.6 5.6 24 108
cistern-drips|-24 910 .64 8 12 24 108
rain-that-sings|-24 890 .75 7.9 12 24 108
squall-on-slates|-22 4200 .45 2.9 6.9 24 108
tide-swell-chord|-26 400 1.2 4.6 8.6 24 108
shingle-backwash|-27 2200 1.5 7.9 12 24 108
bonfire-up-close|-25 420 .54 2 6 24 108
embers-settling|-23 750 .31 3.6 7.6 24 108
furnace-drone|-24 130 .58 6 10 24 108
record-next-door|-25 520 .35 1 5 24 108
mains-hum-organ|-24 420 .03 .59 4.6 24 108
cassette-hum-pad|-25 310 1 8 12 24 108
courtyard-handpan|-27 360 0 0 2.3 24 108
halo-pan|-27 350 0 .87 4.9 24 108
tongue-drum-echoes|-27 520 0 .54 4.5 24 108
rain-taps|-30 790 0 0 2.2 24 108
cavern-ding|-26 370 0 3 7 24 108
handpan-up-close|-26 420 0 0 1.9 24 108
knuckle-pan-plate|-26 470 0 0 2.9 24 108
mallet-tongue-drum|-26 350 0 0 3.4 24 108
rim-tone-handpan|-27 450 0 0 3.6 24 108
muted-palm-pan|-29 530 0 0 1.9 24 108
shell-thump-drum|-27 260 0 0 .55 24 108
glass-rim-pan|-27 620 0 2.2 6.2 24 108
slow-turning-steel|-26 380 0 4.2 8.2 24 108
tin-tongue-ping|-29 570 0 0 2.9 24 108
far-hall-handpan|-27 460 .005 0 3.1 24 108
spring-drip-taps|-27 1100 0 0 1.8 24 108
handpan-and-cellos|-26 330 0 2.6 6.6 24 108
steel-shell-drone|-27 96 0 8 12 24 108
handpan-choir-tail|-26 420 0 .8 4.8 24 108
night-radio-pan|-28 810 0 8 12 24 108
aurora-slow-brass-hall|-24 620 .73 2 6 24 108
aurora-wide-strings|-24 1100 .77 3 7 24 108
aurora-distant-horns|-25 600 1.1 7.6 12 24 108
aurora-night-choir|-24 1000 .85 4 8 24 108
aurora-metal-dawn|-24 690 .75 6.2 10 24 108
aurora-brass-held-still|-24 440 .08 1.6 5.6 24 108
aurora-quick-brass-section|-26 710 .02 .34 4.3 24 108
aurora-close-synth-strings|-23 740 .28 .87 4.9 24 108
aurora-silver-string-sheen|-23 2400 .51 2.2 6.2 24 108
aurora-round-brass-keys|-27 470 .005 .74 4.7 24 108
aurora-brass-filter-pluck|-27 300 0 1.9 5.9 24 108
aurora-falling-ring-bells|-25 1300 .01 3.6 7.6 24 108
aurora-rotor-brass-organ|-24 450 .01 .46 4.5 24 108
aurora-hollow-synth-pipe|-24 720 .11 1.1 5.1 24 108
aurora-high-ee-voices|-22 2500 .43 2.6 6.6 24 108
aurora-overtone-climb|-26 370 .94 2.8 6.8 24 96
aurora-beating-brass-drone|-27 140 2.6 7.6 12 24 84
aurora-shellac-strings|-24 1000 .38 8 12 24 108
aurora-horns-on-shortwave|-24 860 .59 8 12 24 108
aurora-frost-of-overtones|-20 6000 .64 3.6 7.6 24 108
speaking-brass-bass|-25 120 .015 .23 4.2 24 108
yarn-marimba|-27 540 0 0 .48 24 108
rolled-marimba-pad|-24 270 0 1.9 5.9 24 108
slow-motor-vibes|-26 600 0 2.2 6.2 24 108
rolled-vibes-haze|-24 360 .005 5.4 9.4 24 108
celesta-small-plate|-28 560 0 0 1.7 24 108
glockenspiel-hall|-28 830 0 0 3 24 108
concert-xylophone|-27 610 0 0 .4 24 108
damped-vibraphone|-26 340 0 .005 4 24 108
low-vibes-throb|-25 120 .005 4.8 8.8 24 108
fast-fan-vibes|-28 660 0 .01 4 24 108
vibes-without-tubes|-26 740 0 7.8 12 24 108
felted-glockenspiel|-26 550 0 3.3 7.3 24 108
toy-celesta|-27 580 0 0 .88 24 108
marimba-sub-octave|-28 220 0 0 .63 24 108
rolled-celesta-halo|-26 340 .01 3.3 7.3 24 108
xylophone-on-shellac|-26 500 0 8 12 24 108
fluttering-marimba|-26 280 0 0 2 24 108
bowed-vibraphone|-26 340 .46 3.3 7.3 24 108
glockenspiel-clock|-26 570 0 1 5 24 108
marimba-knock-echo|-29 390 0 0 3.5 24 108
flute-in-a-hall|-24 450 .03 1.1 5.1 24 108
temple-shakuhachi|-23 1600 .015 2.9 6.9 24 108
pan-pipes-on-tape|-25 530 .015 2.2 6.2 24 108
canyon-flute|-24 390 1.4 4.9 8.9 24 108
low-flute-breath-pad|-23 840 .78 3.2 7.2 24 108
flute-small-room|-23 440 .035 .34 4.3 24 108
alto-flute-alone|-24 500 .06 2.1 6.1 24 108
flute-choir|-23 430 .18 2.1 6.1 24 108
recorder-consort|-23 440 .045 .72 4.7 24 108
valley-pan-pipes|-26 790 .065 5.9 9.9 24 108
piccolo-bright-hall|-24 900 .02 1.3 5.3 24 108
bass-flute-drone|-25 130 .51 4.1 8.1 24 108
shellac-flute-solo|-24 460 .05 8 12 24 108
bamboo-over-strings|-24 770 .055 1.4 5.4 24 108
bamboo-long-tones|-21 4100 .78 5.8 9.8 24 108
stopped-pipe-organ|-24 400 .02 .4 4.4 24 108
low-flute-growl|-23 500 .04 .75 4.7 24 108
air-across-bamboo|-21 3500 .33 1.6 5.6 24 108
flute-in-reverse|-26 710 1 3.2 7.2 24 108
pan-pipe-cascade|-25 530 .14 1.2 5.2 24 108
dusk-strings|-23 710 .27 2 6 24 108
cassette-pulse-pad|-23 710 .8 8 12 24 108
evening-swell|-23 650 1.3 7.3 11 24 108
filter-song|-22 1500 .36 3.6 7.6 36 108
low-tide-pad|-26 95 .12 6.2 10 24 108
dusk-saw-room|-22 760 .045 .82 4.8 24 108
dusk-soft-brass|-22 670 .065 .81 4.8 24 108
hollow-square-reed|-24 630 .02 .5 4.5 24 108
dusk-plain-keys|-24 730 0 .82 4.8 24 108
resonant-dusk-sweep|-23 1000 .24 6.4 10 24 108
inverse-filter-pad|-24 570 .46 4.4 8.4 30 108
dusty-sine-pad|-24 400 .29 8 12 24 108
filter-ping-bells|-25 1100 0 2.2 6.2 30 108
thin-dusk-strings|-24 1500 .64 5.2 9.2 30 108
square-pipe-stack|-24 440 .025 3.5 7.5 24 108
moving-pulse-drone|-28 110 .99 4.8 8.8 24 108
dusk-vowel-choir|-24 790 .3 4 8 24 108
gated-dusk-stab|-26 1100 0 .57 4.6 66 108
dusk-on-shortwave|-24 750 .76 8 12 24 108
flanged-dusk-saw|-24 650 .63 6.1 10 24 108
dusk-locked-sub-bass|-26 110 0 .18 4.2 24 108
clarinet-in-a-room|-25 430 .07 .52 4.5 24 108
subtone-tenor-plate|-24 470 .24 6.9 11 24 108
clarinets-from-nothing|-25 350 1.4 2 6 30 108
bass-clarinet-drone|-26 110 .99 4.9 8.9 24 108
soprano-tape-echo|-24 710 .05 3.8 7.8 24 108
close-alto-reed|-25 520 .06 .83 4.8 24 108
tongued-clarinet|-26 380 .02 .29 4.3 24 108
humming-clarinets|-23 290 .48 1.9 5.9 30 108
shellac-clarinet|-26 570 .05 8 12 24 108
flutter-tongue-reed|-24 570 .045 .88 4.9 24 108
stopped-pipe-hum|-24 430 .055 .63 4.6 24 108
reed-hum-cloud|-27 370 1.1 3 7 24 108
clarinet-stop-organ|-25 440 .045 .46 4.5 24 108
clarinet-octave-halo|-27 380 .7 3.2 7.2 30 108
hard-blown-clarinet|-25 920 .04 .37 4.4 24 108
wavering-reed|-24 390 .27 2.2 6.2 24 108
shortwave-clarinet|-26 530 .11 8 12 24 108
reed-foghorn|-25 130 .92 4 8 30 108
baritone-reed-honk|-25 160 .04 .28 4.3 24 108
shawm-over-a-valley|-23 1000 .045 5.3 9.3 24 108
low-bass-clarinet|-26 84 .14 .38 4.4 24 108
rolling-sequence-bass|-33 610 0 0 1.9 24 108
pedal-drone-hall|-26 140 0 1.5 5.5 24 108
soft-sub-floor|-25 60 0 .54 4.5 24 84
singing-ladder-lead|-27 910 0 6.8 11 24 108
slow-opening-bass|-35 270 0 1.8 5.8 24 108
round-finger-bass|-30 94 0 0 2.9 24 108
hollow-square-pedal|-26 110 0 .5 4.5 24 108
raw-saw-lead|-25 470 0 1.1 5.1 24 108
hollow-reed-lead|-24 570 0 1.1 5.1 24 108
ladder-squelch|-25 770 0 0 1.1 24 108
far-ladder-whistle|-22 1600 .005 6.1 10 24 108
ticks-on-strings|-26 920 0 .71 4.7 24 108
short-square-pluck|-24 490 0 0 .6 24 108
tape-flutter-chime|-27 900 0 0 1.4 24 108
grinding-fuzz-drone|-25 220 0 .76 4.8 24 108
overtone-singer|-26 650 0 1.5 5.5 24 108
organ-pedal-stop|-26 110 .015 1.8 5.8 24 108
telegraph-tone|-26 530 0 8 12 24 108
bowed-saw-string|-23 700 .71 1.2 5.2 24 108
low-monk-drone|-28 240 0 3.9 7.9 24 108
round-ladder-bass|-24 94 0 .52 4.5 24 90
fast-closing-sequence|-24 150 0 0 .3 24 84
soft-ladder-sub|-24 69 0 .53 4.5 24 90
slow-ladder-filter-rise|-26 85 .005 .5 4.5 24 102
beating-ladder-pair|-28 73 0 .46 4.5 24 96
hollow-ladder-square|-23 110 0 .54 4.5 24 108
driven-ladder-growl|-25 190 0 .5 4.5 24 108
gliding-ladder-line|-24 130 0 .51 4.5 24 108
dark-ladder-pedal-bass|-26 72 0 .15 4.1 24 108
resonant-ladder-pluck|-24 150 0 0 .61 24 108
steel-fingerstyle-room|-28 830 0 0 2 24 108
nylon-at-dusk|-29 530 0 2.1 6.1 24 108
twelve-string-hall|-29 1100 0 0 2 24 108
open-strings-ringing|-29 700 0 .42 4.4 24 108
muted-acoustic-echo|-32 990 0 0 1.6 24 108
nylon-parlour-plate|-26 620 0 0 1.3 24 108
flatpick-chamber|-29 1000 0 0 3.9 24 108
twelve-under-thumb|-27 520 0 0 2.3 24 108
picked-nylon-close|-24 820 0 0 .86 24 108
bare-nylon-harp|-29 420 0 0 2.9 24 108
glassy-bridge-steel|-23 2600 0 0 2.2 24 108
dark-low-nylon|-30 100 0 0 2.6 24 108
beating-steel-chord|-28 620 0 .63 4.6 24 108
muted-twelve-drip|-24 1400 0 0 1.2 24 108
rotary-steel-string|-24 730 0 0 3 24 108
acoustic-through-amp|-26 1000 0 0 1.4 24 108
acoustic-music-box|-24 4300 0 0 .81 24 108
twelve-string-choir|-27 750 0 0 3.9 24 108
shortwave-nylon|-26 780 0 5.3 9.3 24 108
steel-across-valley|-26 510 0 3.3 7.3 24 108
evening-chord-harp|-24 420 .02 1.4 5.4 24 108
harp-slow-cascade|-26 520 0 1.3 5.3 24 108
harp-chime-keys|-27 610 0 0 3 24 108
harp-pad-and-sparkle|-23 400 1.2 5.5 9.5 24 108
toy-harp-tape|-29 620 0 0 .97 24 108
chord-harp-chamber|-25 780 0 0 2.1 24 108
muted-strum-plate|-24 700 0 0 1.6 24 108
round-harp-plucks|-26 370 0 0 2.2 24 108
chord-harp-organ|-24 400 .01 .49 4.5 24 108
strum-plate-ripple|-24 1300 0 0 2.1 24 108
chord-harp-drops|-25 1200 0 2 6 24 108
chord-harp-on-vinyl|-25 350 0 8 12 24 108
chord-harp-radio|-27 560 .005 8 12 24 108
strum-plate-hail|-24 2100 0 .38 4.4 24 108
chord-harp-held|-26 510 0 7.3 11 24 108
twelve-string-plate|-28 810 .005 .38 4.4 24 108
harp-keys-and-amp|-26 410 0 .53 4.5 24 108
chord-harp-sympathy|-26 770 0 0 2.5 24 108
octave-ladder-chime|-24 3100 0 0 2.3 24 108
chord-harp-drone|-26 200 .015 4.2 8.2 24 108
concert-harp-hall|-27 380 0 0 1.9 24 108
harp-glissando-plate|-27 420 0 2.3 6.3 24 108
harp-glass-halo|-25 410 0 1.7 5.7 24 108
koto-rising-echo|-27 1600 0 0 1.6 24 108
guzheng-cascade-space|-28 1300 0 1.5 5.5 24 108
small-harp-room|-28 430 0 0 1.4 24 108
wire-strung-harp|-26 680 0 .66 4.7 24 108
bent-guzheng|-24 1200 0 .24 4.2 24 108
harp-under-wool|-27 300 0 0 2 24 108
fingernail-harp|-26 1300 0 0 3.1 24 108
harp-raindrops|-31 750 0 0 2.9 24 108
far-off-koto|-24 800 0 .21 4.2 24 108
turning-harp|-27 450 0 0 3.8 24 108
raked-koto|-28 1600 0 0 3.8 24 108
shellac-harp|-27 570 0 8 12 24 108
harp-with-paper|-26 790 0 0 1.3 24 108
harp-sung-tail|-26 690 0 1.3 5.3 24 108
harp-harmonics|-27 1100 .005 0 2.6 24 108
bass-koto|-27 300 0 .93 4.9 24 108
guzheng-twang|-23 1700 0 0 1.7 24 108
chamber-strings-hall|-23 850 .52 1.1 5.1 24 108
muted-tape-swell|-26 650 2.4 6.7 11 24 108
whisper-bow-halo|-23 980 1.4 2.5 6.5 24 108
low-dark-strings|-24 760 1.8 3.4 7.4 24 108
close-solo-strings|-22 1000 .14 .67 4.7 24 108
fingerboard-duo|-21 880 .21 .43 4.4 24 108
warm-plate-bows|-23 880 1.1 3.3 7.3 24 108
close-muted-bows|-24 660 .64 .75 4.7 24 108
bridge-glass-bows|-22 1800 .86 2.3 6.3 24 108
ragged-string-pad|-23 1100 2 7.8 12 24 108
cello-floor-drone|-26 130 2.1 5.8 9.8 24 108
short-muted-strokes|-23 660 .065 .7 4.7 24 108
wandering-solo-bow|-25 840 .49 8 12 24 108
dictation-tape-bows|-23 970 .41 3.7 7.7 24 108
slowest-bow-swell|-29 990 2.9 6.2 10 24 108
far-shore-strings|-23 690 .75 3.3 7.3 24 108
chamber-harmonics|-22 2600 1.3 2.5 6.5 24 102
bow-hiss-weather|-23 1800 1.3 4.2 8.2 24 108
rotary-speaker-bows|-21 1600 1.2 1.5 5.5 24 108
organ-pipe-bows|-23 800 .17 .96 5 24 108
horn-section-hall|-23 420 1.1 2.8 6.8 30 108
breathy-fifths-trumpet|-24 930 .16 5.6 9.6 24 108
flugelhorn-close|-25 590 .1 3.5 7.5 24 108
low-brass-choir|-27 120 .82 4.5 8.5 24 108
muted-trumpet-far|-23 1900 .05 3.3 7.3 30 108
open-trumpet-solo|-22 820 .02 .34 4.3 24 108
tuba-alone|-25 160 .025 .51 4.5 24 108
horn-quartet|-24 440 .2 .75 4.7 24 108
flugelhorn-choir|-24 490 .9 1.7 5.7 24 108
tower-fanfare|-24 1000 .03 1.1 5.1 24 108
horns-in-fourths|-26 380 .29 5.9 9.9 24 108
humming-horns|-25 380 .94 2.6 6.6 24 108
breath-in-brass|-24 890 .93 4.8 8.8 24 108
muted-trumpet-pad|-24 1800 2.2 2.3 6.3 30 108
shellac-trumpet|-22 1800 .025 8 12 30 108
flugelhorn-organ|-25 450 .03 .44 4.4 24 108
trumpet-into-piano|-26 1200 .13 2.3 6.3 24 108
muted-trumpet-drone|-24 1200 1.4 3.8 7.8 36 108
short-horns-echo|-26 470 .21 3.4 7.4 24 108
flugelhorn-reversed|-25 580 .99 2.5 6.5 24 108
low-brass-bass|-25 100 .06 .22 4.2 24 108
steel-slow-chords|-23 880 .35 5.7 9.7 24 102
steel-still-glass|-24 930 1.5 6.3 10 24 102
steel-long-slides|-24 1200 .49 1.5 5.5 24 102
steel-singing-lead|-24 1200 .9 2.5 6.5 24 102
lap-steel-tremolo|-24 1200 0 .38 4.4 24 108
thumb-picked-steel|-25 860 0 .11 4.1 24 108
combo-amp-steel|-25 1600 .15 .28 4.3 24 108
pick-blocked-steel|-23 1100 0 0 1.5 24 108
swing-neck-chords|-26 610 0 .46 4.5 24 108
lap-steel-on-shellac|-26 1000 .05 8 12 24 108
quick-pedal-bends|-27 1100 0 .66 4.7 24 108
resonator-slide|-25 1100 0 .19 4.2 24 108
steel-palm-chimes|-25 3200 0 .94 4.9 24 108
octave-strung-steel|-25 1500 .09 1.1 5.1 24 108
steel-over-strings|-25 1000 .28 4.3 8.3 24 102
pedal-steel-organ|-23 650 .66 1.2 5.2 24 102
steel-vibrato-pad|-24 780 1.6 4.4 8.4 24 102
backwards-steel|-24 1100 .64 0 3.1 24 108
steel-wah-lead|-23 1300 0 .53 4.5 24 108
low-steel-drone|-24 420 1.2 2.6 6.6 24 102
tanpura-room|-26 180 0 1.9 5.9 24 108
slow-overtone-wall|-25 390 0 8 12 24 108
ma-sympathetic-strings|-25 240 0 3.2 7.2 24 108
closed-jawari-echo|-27 140 0 2.3 6.3 24 108
monochord-halo|-26 170 0 8 12 24 108
close-gourd-tanpura|-27 200 0 1.8 5.8 24 108
small-bright-tanpuri|-27 570 0 1.7 5.7 24 108
ni-tanpura-hall|-27 500 0 1.9 5.9 24 102
tanpura-pad-behind|-26 180 0 3.9 7.9 24 108
twelve-second-round|-26 290 0 4.2 8.2 24 108
damped-tanpura-round|-26 140 0 2.1 6.1 24 108
beating-jawari|-24 300 0 4.8 8.8 24 108
distant-ma-tanpura|-26 210 .045 3.5 7.5 24 108
tanpura-box-speaker|-25 860 0 2 6 24 108
swept-jawari|-25 840 0 1.8 5.8 24 108
held-tanpura-pad|-25 600 .82 3.4 7.4 24 108
tanpura-chord-ripple|-26 380 0 1.6 5.6 24 108
backwards-tanpura|-29 150 1.4 3.7 7.7 24 108
tanpura-on-shellac|-24 1000 .03 8 12 24 108
tanpura-grain-rain|-24 480 0 8 12 24 108
glass-neck-guitar|-28 660 0 0 2.8 24 108
guitar-pedal-swells|-28 510 .93 2.5 6.5 24 108
slow-strum-bloom|-29 490 0 .02 4 24 108
baritone-twang|-34 590 0 0 2 24 102
muted-echo-pattern|-33 1200 0 0 1.5 24 108
thumbed-neck-pickup|-27 360 0 0 1.7 24 96
bridge-pickup-plate|-26 1300 0 0 1.6 24 108
twelve-string-room|-29 790 0 0 3.2 24 108
middle-pickup-hall|-27 850 0 0 2.8 24 108
slapback-and-drip|-23 1600 0 0 1.4 24 108
small-amp-breakup|-30 350 0 0 4 24 108
octave-chime-guitar|-27 730 0 2.4 6.4 24 108
jet-sweep-strum|-26 630 0 .71 4.7 24 108
rubber-bridge-thump|-26 400 0 0 .53 24 96
twelve-string-swell|-23 640 1.1 2.8 6.8 24 108
chopped-guitar-chord|-27 730 0 1.3 5.3 24 108
sympathetic-wire|-26 1000 0 0 2.9 24 108
thumbed-sub-octave|-30 150 0 0 2.3 24 96
muted-note-cascade|-26 690 0 .21 4.2 24 108
shellac-guitar|-26 730 0 8 12 24 108
reel-of-strings|-23 900 .81 6.4 10 24 108
half-speed-horns|-23 270 .81 5.5 9.5 24 108
worn-reel-choir|-21 860 .3 2.4 6.4 24 108
eight-second-flutes|-24 420 .08 1.7 5.7 36 108
lost-reel|-25 140 .68 8 12 42 108
tape-cello-section|-23 400 .13 1.9 5.9 24 108
brisk-tape-strings|-21 1200 .075 .57 4.6 24 108
close-tape-horns|-22 490 .13 .37 4.4 24 108
one-taped-reed|-23 780 .055 1.1 5.1 24 108
tape-flute-pipes|-23 350 .055 .57 4.6 30 108
reed-organ-reel|-24 630 .045 .63 4.6 24 108
short-bow-strings|-26 1400 .06 1.8 5.8 24 108
two-second-choir|-25 840 .18 4.8 8.8 24 108
soprano-hall-choir|-24 940 .86 8 12 24 108
muffled-horn-pad|-25 450 1 3 7 24 102
parlour-strings|-22 1100 .14 8 12 24 108
low-reed-drone|-24 400 .6 2.8 6.8 24 108
tape-flute-chimes|-25 960 .075 0 3.7 36 108
backwards-horns|-24 480 1.1 3.6 7.6 24 108
wireless-strings|-21 1100 .14 8 12 24 108
tape-flute-bass|-26 100 .05 .36 4.4 30 108
wooden-plucks-echo|-24 800 0 0 1.1 24 108
gate-glass-bells|-24 2200 0 0 2.7 24 108
folding-drone-space|-23 540 1.7 6.3 10 24 108
slow-bloom-pad|-25 1100 .99 1.9 5.9 24 108
bright-gate-harp|-25 1200 0 0 2.2 24 108
gate-thumb-piano|-25 460 0 0 .71 24 108
wavefolder-bass|-26 110 0 .72 4.7 24 108
folded-reed-organ|-23 640 .005 .48 4.5 24 108
bowed-fold-strings|-22 870 .17 1.4 5.4 24 108
folded-reed-line|-23 1100 .04 1.5 5.5 24 108
sine-keys-cassette|-25 360 0 4.1 8.1 24 108
buzzing-wire-keys|-24 1300 0 .34 4.3 24 108
tin-clang-chimes|-26 1100 0 0 1.8 24 108
low-gate-gong|-30 500 0 0 2.9 24 108
glass-fold-pad|-23 620 .18 2.2 6.2 24 108
growling-fold-drone|-23 450 .67 2.8 6.8 24 108
fold-chord-chopped|-23 1400 0 1.6 5.6 24 108
hollow-pluck-strings|-27 590 0 0 1.9 24 102
sine-vowel-choir|-25 500 .58 2.4 6.4 24 108
metal-fold-mist|-21 2200 .39 5.8 9.8 24 108
folded-gate-bass|-26 180 0 .62 4.6 24 108
open-zither-hall|-25 1200 0 5.8 9.8 24 108
harp-glissando-space|-26 650 0 4.5 8.5 24 108
hammered-glass-shimmer|-24 830 .16 3.7 7.7 24 108
twelve-string-haze-drift|-29 970 0 6.4 10 24 108
koto-three-heads|-28 1500 0 0 2.6 24 108
zither-harp-room|-25 410 0 2.6 6.6 24 108
plain-zither-plate|-26 620 0 .75 4.7 24 108
wire-strung-zither|-25 900 0 5 9 24 108
muted-zither-pluck|-28 490 0 0 .48 24 108
tremolo-pick-zither|-23 1200 0 3.3 7.3 24 108
zither-on-shellac|-26 1300 0 8 12 24 108
koto-falling-rake|-25 2200 .095 0 3.1 24 108
glass-wire-zither|-25 3800 0 0 3.8 24 108
felt-zither-octaves|-26 380 0 3.1 7.1 24 108
low-zither-restruck|-26 220 0 8 12 24 108
falling-zither-choir|-27 1000 0 8 12 24 108
rotary-zither-strum|-24 1400 0 0 3.2 24 108
zither-grain-cloud|-26 630 0 6.2 10 24 108
hollow-koto-recalled|-28 590 0 8 12 24 108
struck-wire-chimes|-25 940 0 5.5 9.5 24 108
garden-at-dawn|-22 3000 .43 2.5 6.5 24 108
crickets-after-dark|-23 4800 .85 2.7 6.7 24 108
brook-under-trees|-24 2000 .67 2.6 6.6 24 108
storm-over-the-hills|-26 110 1 5.1 9.1 24 108
porch-chimes|-25 520 .04 3.5 7.5 24 108
pond-frogs-up-close|-28 930 .21 2.6 6.6 24 108
bullfrog-hollow|-28 530 .89 3.8 7.8 24 108
peepers-past-dusk|-25 1200 .85 4.6 8.6 24 108
one-cricket-indoors|-23 4600 .1 2.3 6.3 24 108
cold-night-crickets|-21 3200 .46 3.1 7.1 24 108
weir-in-flood|-24 700 1.4 3.3 7.3 24 108
trickle-in-a-cave|-23 1500 1.2 6.8 11 24 108
thunder-overhead|-28 460 .04 3.2 7.2 24 108
thunder-held-low|-28 100 .4 8 12 24 108
long-garden-tubes|-30 270 .06 2.2 6.2 24 108
chime-shower|-23 1200 .035 1.7 5.7 24 108
reversed-wind-chimes|-27 510 1.6 3.8 7.8 24 108
birdsong-on-shellac|-22 2900 .36 8 12 24 108
bird-across-a-valley|-23 2700 .35 2.6 6.6 24 108
night-birds-low|-26 580 .64 2 6 24 108
zone-keys-room|-25 500 .025 .64 4.6 24 108
zone-soft-keys|-26 470 .025 1.7 5.7 24 108
zone-slow-swell|-24 480 .35 2.5 6.5 24 108
zone-short-bright|-25 480 .02 2.8 6.8 24 108
zone-octave-down|-24 230 .055 4.6 8.6 24 108
zone-even-touch|-24 610 .025 .75 4.8 24 108
zone-tape-keys|-25 490 .025 2 6 24 108
zone-glass-pad|-24 580 .35 6 10 24 108
zone-halo|-24 310 .15 3.5 7.5 24 108
zone-blur|-25 320 .96 8 12 24 108
zone-low-drone|-32 33 .68 8 12 30 108
zone-tremolo-keys|-24 600 .02 .54 4.5 24 108
zone-reverse-echoes|-25 430 .025 8 12 24 108
zone-radio|-24 630 .025 8 12 24 108
zone-driven-keys|-24 410 .025 .33 4.3 24 108
zone-fifth-up|-25 1300 .015 1.7 5.7 24 108
zone-phased-pad|-22 490 .71 2.7 6.7 24 108
zone-dark-echo|-25 500 .025 3.3 7.3 24 108
zone-sustained|-26 480 .85 7.6 12 24 108
zone-well|-26 370 .025 6.8 11 24 108
drum-felt-small-room|-28 180 0 0 .37
drum-dry-close|-29 230 0 0 .28
drum-deep-slow|-30 110 0 0 2.4
drum-tight-small|-31 400 0 0 .27
drum-soft-hall|-30 190 0 0 1.1
drum-brushed-plate|-30 120 0 2.6 6.6
drum-far-away|-32 65 0 0 3
drum-blurred|-27 130 0 0 2.6
drum-dotted-tape-echo|-29 200 0 0 1.5
drum-eighth-dark-echo|-31 270 0 0 1.3
drum-ticks-beat-echo|-30 690 0 0 3
drum-worn-cassette|-27 150 0 0 1.8
drum-under-filter|-28 110 0 0 .58
drum-low-bit|-28 120 0 0 .24
drum-pushed-tube|-27 1200 0 0 .53
drum-toy-spring|-29 630 0 0 1.2
drum-ringing-strings|-31 190 0 0 .9
drum-shimmer-above|-28 440 0 0 2.9
drum-grain-cloud|-28 190 0 0 2.1
drum-octave-down|-33 69 0 0 2.8
glitch-clicks-small-room|-29 1300 0 0 .095
glitch-dry-close|-28 1200 0 0 .015
glitch-deep-slow|-27 900 0 0 .33
glitch-tight-small|-28 2200 0 0 .35
glitch-soft-hall|-28 870 0 0 .53
glitch-hard-plate|-27 1700 0 0 .96
glitch-far-away|-26 1200 0 0 1.1
glitch-dotted-tape|-27 1400 0 0 1.5
glitch-eighth-echo|-28 1600 0 0 .52
glitch-murky-beat|-25 2600 0 0 .015
glitch-cassette|-27 1100 0 0 1.4
glitch-stepped-filter|-28 1400 0 0 .44
glitch-starved-stream|-28 1400 0 0 .025
glitch-tube-crunch|-26 2100 0 0 .075
glitch-record-surface|-27 950 0 8 12
glitch-on-strings|-27 1500 0 0 .23
glitch-shimmer-pips|-25 3500 0 0 .52
glitch-grain-shards|-28 1500 0 .32 4.3
glitch-in-mist|-25 1300 0 0 2.2
glitch-octave-down-spring|-28 880 0 0 1.3
club-firm|-29 590 0 0 .24
club-deep-round|-30 160 0 0 .31
club-dusty|-31 420 0 .93 4.9
club-bright|-29 2200 0 0 .47
club-long-kick|-30 260 0 0 .53
club-short-dry|-29 910 0 0 .12
club-warm-driven|-30 120 0 0 .45
club-late-night|-31 190 0 0 1
club-small-room|-31 700 0 0 .48
club-big-hall|-30 1800 0 0 1.1
club-tape-worn|-29 290 0 0 1.7
club-low-tuned|-32 480 0 0 .27
club-high-tuned|-29 2900 0 0 .48
club-wide-tops|-28 2100 0 0 .29
club-narrow|-30 810 0 0 .23
club-hard-hit|-29 1100 0 0 .18
club-soft-touch|-31 180 0 0 .19
club-dub-echo|-32 530 0 0 .78
club-plate-clap|-32 600 0 0 .43
club-pressed|-28 1500 0 0 .26
pure-sine-sub-floor|-24 72 .015 .67 4.7 24 108
blooming-sub-swell|-25 82 .3 2.9 6.9 24 108
slow-pulsing-sub|-24 76 .07 1.7 5.7 24 108
sighing-sub-fall|-25 85 .17 0 3.7 24 108
wavering-cassette-sub|-24 88 .015 3.1 7.1 24 108
soft-sub-pulse-box|-26 84 .04 0 1.2 24 108
knocked-soft-sub|-24 80 0 .29 4.3 24 108
gliding-sub-line|-24 86 .04 1 5 24 108
sine-pedal-halo|-23 110 .005 .29 4.3 24 108
small-speaker-sub-hum|-23 110 .015 .33 4.3 24 108
hollow-square-sub|-24 93 0 .13 4.1 24 108
long-sub-boom|-26 100 0 .22 4.2 24 108
sub-dive-hall-trail|-25 160 0 .88 4.9 24 108
dub-weight-sub|-26 77 0 0 1.9 24 108
driven-sub-pulse|-25 97 0 0 .69 24 108
knocking-sub-drop|-24 200 0 0 .4 24 108
shortest-sub-thump|-24 100 0 0 .12 24 108
far-off-sub-drone|-23 130 1.5 8 12 24 108
gliding-sine-lead|-22 340 .015 .67 4.7 24 108
falling-sine-chime|-24 710 0 0 .82 24 108
round-fm-knock|-25 96 0 0 1.4 24 108
soft-fm-sine-floor|-23 76 0 .84 4.8 24 108
blooming-fm-swell|-24 80 .21 .51 4.5 24 108
slow-darkening-fm-bass|-24 97 0 1.2 5.2 24 108
slow-sliding-fm-hum|-24 98 0 4.4 8.4 24 108
long-tail-fm-knock|-26 87 0 .82 4.8 24 108
dub-fm-tape-weight|-26 76 0 0 3.6 24 108
hollow-fm-slow-pulse|-25 120 0 0 2.4 24 108
hollow-fm-gliding-line|-24 100 0 .13 4.1 24 108
fm-thump-down-the-hall|-26 89 0 0 .67 24 108
boxed-wooden-fm-knock|-24 210 0 0 .38 24 108
fm-sub-click-gate|-25 120 0 0 1 24 108
rubber-fm-bounce|-24 120 0 0 1 24 108
fm-buzz-under-a-sweep|-27 140 .005 0 4 24 108
low-fm-valve-growl|-24 160 0 .2 4.2 24 108
hard-short-fm-thump|-23 130 0 0 .17 24 108
held-fm-undertone-hum|-26 100 0 1.9 5.9 24 108
hum-tone-fm-bell|-23 1300 0 0 3.9 24 108
glass-fm-pluck-echo|-22 640 0 0 2 24 108
undertone-fm-lead|-22 210 0 .52 4.5 24 108
acid-held-square-sub|-24 99 0 .05 4 24 54
acid-swelling-saw-sub|-25 100 .19 .08 4.1 24 60
acid-deep-square-sweep|-25 180 0 .09 4.1 24 78
acid-slow-closing-saw|-24 120 0 .11 4.1 24 72
acid-long-glide-line|-24 240 0 .035 4 24 84
acid-soft-dark-line|-25 100 0 0 3.3 24 66
acid-quiet-square-pulse|-27 120 0 0 1.8 24 72
acid-muted-tape-thump|-24 89 0 0 .59 24 72
acid-dub-weight|-25 120 0 0 2.6 24 66
acid-rubber-slides|-24 120 0 .015 4 24 84
acid-hollow-phased-square|-26 110 0 0 3.4 24 108
acid-console-line|-24 280 0 0 3.1 24 102
acid-open-saw-chorus|-25 260 0 0 2.7 24 108
acid-driven-growl|-24 130 0 0 3.4 24 108
acid-wet-squelch|-23 230 0 0 1.7 24 108
acid-resonant-scream|-23 850 0 0 2.3 24 108
acid-short-hard-pluck|-24 180 0 0 .27 24 108
acid-far-closing-drone|-23 200 0 1.5 5.5 24 90
acid-gliding-lead|-24 580 0 1.9 5.9 24 108
acid-blip-echoes|-25 920 0 0 1.8 24 108
fingers-left-ringing|-24 140 0 1.1 5.1 24 102
deep-fretless-bloom|-24 150 0 1.6 5.6 24 96
far-dark-upright|-27 99 0 0 2.8 24 72
thumbed-neck-bass|-26 86 0 .065 4.1 24 96
long-ringing-upright|-26 100 0 1.2 5.2 24 96
flat-strings-foam-mute|-25 150 0 0 1.4 24 78
fretless-volume-swell|-25 200 .22 .11 4.1 24 102
warm-fingered-bass|-26 140 0 0 3.1 24 96
fingers-by-the-bridge|-25 310 0 0 1.6 24 102
growling-fretless-chorus|-24 250 0 0 3.2 24 102
round-upright-room|-26 100 0 0 1.3 24 90
slapped-upright-slapback|-26 120 0 0 .57 24 108
palm-muted-thud|-24 99 0 0 .27 24 90
bright-pick-combo|-25 260 0 0 2.2 24 108
rattling-pick-pentode|-24 280 0 0 2.3 24 108
muted-pick-dark-spring|-25 180 0 0 .5 24 102
dead-string-pick|-22 240 0 0 .24 24 108
fretless-tenor-hall|-24 410 0 .22 4.2 24 102
high-upright-pizzicato|-25 290 0 0 1.4 24 108
sustained-fretless-drone|-24 180 .91 8 12 24 96
evening-flock-hall|-25 410 .33 2.1 6.1 24 108
gathered-unison|-24 360 .1 2.2 6.2 24 108
smeared-cluster-pad|-26 360 .45 5.8 9.8 24 108
slow-arrival-valley|-24 380 1 8 12 24 108
octave-cloud-shimmer|-24 380 .43 3 7 24 108
scattering-flock|-25 410 .095 5.6 9.6 24 108
flock-up-close|-24 430 .16 1.2 5.2 24 108
whistle-in-a-booth|-26 350 .01 .55 4.6 24 108
reed-choir-chapel|-24 650 .12 1.6 5.6 24 108
falling-voices-tape|-26 430 .65 3.6 7.6 24 108
hollow-pair-rotary|-27 400 .2 .51 4.5 24 108
dawn-chorus-calls|-25 380 .28 2.6 6.6 24 108
blip-flock-echoes|-28 620 .34 .84 4.8 30 108
nervous-swarm-phaser|-26 290 .97 .84 4.8 24 108
sparse-calls-far-off|-29 280 1.3 8 12 24 108
glass-swarm-grains|-25 480 .14 3 7 24 108
flock-in-a-blur|-24 300 .46 2.8 6.8 24 108
low-murmur-drone|-28 120 .42 5 9 24 108
worn-reed-drone|-27 170 .06 8 12 24 108
hovering-sub-drone|-27 86 .09 3.4 7.4 24 108
felt-magnet-piano|-25 440 0 1.4 5.4 24 108
soft-hammer-plate|-27 320 0 1.5 5.5 24 102
dark-wood-upright|-27 380 .01 .97 5 24 84
quick-reed-keys|-26 470 .035 1.5 5.5 24 108
ringing-room-keys|-25 410 0 4 8 24 108
bowed-glass-keys|-24 520 .15 .99 5 24 108
felt-strike-echoes|-27 560 0 2 6 24 108
pure-tone-keys|-27 310 .045 .71 4.7 24 108
glass-swell-pad|-23 360 .46 1.9 5.9 24 108
wide-shimmer-pad|-25 410 1.4 6.7 11 24 108
octave-halo-swell|-24 780 1.5 4.2 8.2 24 108
magnet-strings-tape|-25 470 .87 2 6 24 108
dark-wood-phase|-23 650 .88 1.7 5.7 24 90
slow-tide-swell|-25 660 1 5.9 9.9 24 108
overtone-choir-chapel|-26 1300 1.3 1.9 5.9 24 108
whistling-magnets|-22 2900 .76 8 12 24 108
ripple-harmonics|-24 1200 .13 2.3 6.3 24 108
twelfth-magnet-organ|-25 1100 .09 .55 4.5 24 108
low-magnets-drone|-25 170 .93 3.7 7.7 24 96
sympathetic-magnet-drone|-25 160 .58 7.7 12 24 108
throat-song-hall|-23 1900 .05 1.2 5.2 24 108
still-whistle-plate|-22 2300 .3 2.1 6.1 24 108
growl-in-the-cave|-25 470 .065 2.6 6.6 24 108
drone-pipe-valley|-25 350 .11 5.7 9.7 24 72
jaw-harp-echoes|-21 2300 0 2.2 6.2 24 108
slow-chant-nave|-24 530 .38 4.3 8.3 24 108
breath-pipe-on-tape|-24 600 .24 4.6 8.6 24 108
whistle-shimmer|-22 1400 .1 2.5 6.5 24 108
open-vowel-choir|-23 1200 .18 1.3 5.3 24 108
reed-drone-swirl|-25 770 .21 1.9 5.9 24 108
quick-steps-close|-23 2100 .01 .42 4.4 24 108
deep-chant-vowels|-26 360 .36 5 9 24 108
air-whistle-mist|-21 2000 .38 2.6 6.6 24 108
wide-chord-halo|-25 540 .27 2.4 6.4 24 108
lip-buzz-speaker|-24 300 .015 .33 4.3 24 108
glass-harmonic-rain|-21 2200 .42 6.9 11 24 108
throat-song-loop|-23 1900 .085 8 12 24 108
turning-pipe|-25 510 .12 .78 4.8 24 108
whistle-recalled|-23 1900 .27 8 12 24 108
driven-growl|-24 480 .06 .91 4.9 24 108
chord-stairs-hall|-23 570 .17 1.4 5.4 24 96
sliding-chord-plate|-24 440 1.3 8 12 24 96
hollow-stair-pad|-24 450 .83 3.1 7.1 24 96
falling-chord-tape|-23 410 .49 6.1 10 24 84
quick-stair-arpeggio|-21 990 .005 2.8 6.8 24 108
chord-stairs-close|-23 610 .02 .42 4.4 24 90
narrow-beam-echo|-22 570 .03 1.8 5.8 54 108
choir-on-the-stairs|-23 540 1.1 3.4 7.4 24 96
still-stair-organ|-22 620 .025 3 7 24 108
reed-stairs-rotary|-23 600 .04 .63 4.6 24 96
warm-stair-organ|-23 430 .02 .37 4.4 24 108
octave-stair-pipes|-21 930 .045 1.8 5.8 54 108
slow-descent-cavern|-24 230 .66 3.7 7.7 24 108
low-tide-stairs|-26 130 1.3 8 12 24 108
wide-drift-valley|-25 350 2.2 5.9 9.9 24 108
stairwell-mist|-24 110 .6 3.1 7.1 24 84
semitone-climb-room|-25 520 .21 1.1 5.1 48 72
falling-steps-spring|-24 730 .16 1.6 5.6 42 60
glass-spiral-air|-22 1900 .39 3.3 7.3 54 72
siren-rise-phaser|-22 680 .54 1.9 5.9 54 78
night-band-whistles|-25 360 .085 4.4 8.4 30 108
clear-carrier-plate|-24 350 .01 .66 4.7 24 108
slow-dial-valley|-25 400 .43 5.3 9.3 24 108
swell-across-the-sea|-26 440 1 6.8 11 30 108
two-stations-close|-27 92 .15 1.9 5.9 30 108
fluttering-carrier|-27 320 .005 1.6 5.6 36 108
two-tone-call-sign|-25 420 .055 1.9 5.9 24 108
low-answer-plate|-26 230 .16 7.5 12 30 108
high-chatter-spring|-24 760 .12 1 5 30 108
time-signal-pips|-27 280 .005 .24 4.2 30 108
pips-in-the-nave|-26 310 .025 3.2 7.2 36 108
voices-far-off|-26 820 .28 1.4 5.4 24 108
slow-murmur-drone|-27 150 .64 3.4 7.4 24 108
lost-station-tape|-28 300 .29 6.2 10 24 108
storm-on-the-band|-25 830 .12 1.5 5.5 24 108
thin-line-chorus|-24 530 .035 .98 5 42 108
whistles-in-a-swirl|-24 350 .055 1.5 5.5 30 108
murmur-turning|-28 510 .28 1.4 5.4 24 108
stations-on-a-loop|-28 110 1 8 12 30 108
carrier-and-shadow|-25 94 .01 2.4 6.4 24 108
frozen-lake-hall|-30 1300 0 2.1 6.1 24 108
near-ice-pings|-30 1100 0 0 3.2 24 108
far-crack-valley|-26 1400 .06 3.2 7.2 24 108
thin-ice-glints|-28 2600 0 1 5 24 108
thick-ice-toll|-25 400 .02 3.1 7.1 24 108
night-lake-cracks|-27 680 .05 7.1 11 24 108
ice-bell-echoes|-26 700 0 2 6 24 108
brittle-ice-taps|-26 1100 0 0 1.2 24 108
far-shore-answers|-28 1100 .005 2.1 6.1 24 108
slow-thaw-drone|-28 130 .29 8 12 24 108
falling-ice-tape|-24 3000 .035 1.7 5.7 24 108
deep-floe-drone|-30 93 .03 8 12 24 108
stiff-plate-chimes|-28 950 0 0 3.3 24 108
restless-ice-field|-33 940 .015 2.8 6.8 24 108
clear-ice-ping|-28 740 0 0 2.5 24 108
ice-field-shortwave|-27 760 .1 8 12 24 108
sprung-ice-drips|-24 1700 .08 0 3.1 24 108
turning-ice-bells|-26 1200 0 3.1 7.1 24 108
frost-grain-cloud|-27 1500 .015 3.4 7.4 24 108
beneath-the-lake|-33 62 .34 5.7 9.7 24 108
turned-piano-room|-27 460 1.3 0 2.5 24 108
dead-stop-keys|-27 500 .66 0 .82 24 108
slow-bloom-hall|-29 450 3.4 2.3 6.3 24 108
bell-from-nowhere|-29 920 1.7 .65 4.7 24 108
pluck-played-back|-27 400 .55 0 1.3 24 108
gathering-bowl|-28 370 3.8 8 12 24 108
let-go-keys|-28 490 4 1 5 24 108
held-bowl-choir|-30 390 4 7.6 12 24 108
short-swell-slap|-27 520 .18 0 1.7 24 108
worn-reel-return|-27 370 1.9 1.4 5.4 24 108
ghost-room-swarm|-28 530 2.8 0 3.6 24 108
late-surge-air|-26 510 1.9 0 3.3 24 108
glass-bell-release|-27 650 4 3.5 7.5 24 108
soft-return-haze|-27 350 .92 0 2.7 24 108
mirror-note-pedal|-28 430 .92 .81 4.8 24 108
wide-drift-swirl|-28 340 4 1.1 5.1 24 108
backwards-crystals|-28 680 1.3 0 3 24 108
mist-before-the-note|-29 450 3 2.7 6.7 24 108
bell-dub-return|-28 890 1.1 6.7 11 24 108
bowl-on-a-rotor|-28 430 1.4 7.5 11 24 108
glass-raindrops|-29 400 0 2 6 24 108
dripping-cave|-28 320 0 7.5 11 24 108
wooden-clockwork|-27 510 0 .91 4.9 24 108
bell-metal-shower|-25 810 0 2.3 6.3 24 108
pond-in-the-rain|-29 410 0 3 7 24 108
felt-patter-close|-27 430 0 1 5 24 108
drizzle-of-bells|-25 670 0 8 12 24 108
glass-staircase|-26 560 0 1.2 5.2 24 108
gusts-of-rain|-28 680 0 3.6 7.6 24 108
deep-well-drops|-29 310 0 6 10 24 108
rain-on-the-deck|-28 730 0 2.2 6.2 24 108
muted-felt-pulse|-27 300 .005 4.5 8.5 24 108
high-glass-glitter|-28 710 0 3.2 7.2 24 108
tin-roof-downpour|-25 580 0 6.2 10 24 108
chimes-across-valley|-26 360 0 8 12 24 108
bubbling-brook|-27 480 0 .84 4.8 24 108
backwards-raindrops|-29 360 0 5 9 24 108
glass-echo-garden|-27 310 0 8 12 24 108
rain-turned-to-mist|-24 870 0 3.4 7.4 24 108
marimba-rain-spring|-26 430 0 2.5 6.5 24 108
screws-and-erasers|-27 420 0 .065 4.1 24 108
piano-under-the-lid|-27 400 0 .25 4.2 24 108
gong-garden|-28 650 0 1.9 5.9 24 108
bolted-upright|-27 430 0 1.4 5.4 24 108
loose-screws|-27 460 0 0 3.1 24 108
eraser-marimba|-25 440 0 0 .97 24 108
soft-mallet-piano|-27 530 0 0 1.3 24 108
felted-strings|-26 390 0 1.5 5.5 24 108
attic-felt|-28 310 0 3.5 7.5 24 108
paper-on-the-strings|-26 530 0 0 1.9 24 108
sizzle-harp|-24 1400 0 0 2.4 24 108
wood-block-echoes|-27 580 0 0 1.3 24 108
temple-at-dusk|-27 720 0 .83 4.8 24 108
tin-music-box|-27 840 0 0 1.4 24 108
out-of-tune-parlour|-26 590 0 8 12 24 108
night-orchestra|-28 330 0 5.3 9.3 24 108
gongs-in-reverse|-28 660 0 1.6 5.6 24 108
thunks-into-mist|-24 430 0 0 2.6 24 108
half-speed-gongs|-31 580 0 8 12 24 108
chimes-on-a-rotor|-28 700 0 0 3.8 24 108
breath-on-wire|-26 390 .09 .74 4.7 24 108
hollow-pipe|-28 360 .075 .69 4.7 24 108
far-pipes|-26 410 1 5.6 9.6 24 108
reed-row|-26 360 .08 .42 4.4 24 108
bowl-breath|-27 270 .25 2.1 6.1 24 108
close-bow|-26 630 .075 .36 4.4 24 108
slow-bows|-25 530 .78 1.5 5.5 36 108
hollow-bow|-26 580 .18 .49 4.5 30 108
singing-bar|-28 380 .19 2.9 6.9 30 108
rim-song|-28 270 .96 5.6 9.6 30 108
metal-bars|-29 1000 0 0 2 24 108
wood-bars|-28 410 0 0 .78 24 108
quiet-bowl|-29 880 0 1.5 5.5 24 108
bowl-in-mist|-29 360 0 3.6 7.6 24 108
hammered-wire|-27 860 0 0 2.9 24 108
tube-thumps|-31 210 0 0 1.4 24 108
thumb-tines|-29 340 0 0 1.8 24 108
picked-wire|-29 540 0 0 2.5 24 108
picked-pipe|-31 440 0 0 2.2 24 108
wire-in-the-nave|-31 580 0 .98 5 24 108
harp-on-a-hill|-23 910 .005 1.4 5.4 24 108
still-air-strings|-24 400 .01 1.6 5.6 24 108
gale-in-the-wires|-22 2500 0 4.6 8.6 24 108
lulls-over-water|-24 950 .085 1.7 5.7 24 108
plucked-wind-course|-31 430 0 1.2 5.2 24 108
far-glass-whistle|-21 2100 .1 5.4 9.4 24 108
low-wire-hum|-25 110 .1 2.5 6.5 24 108
sea-breeze-harp|-22 1300 .32 5.9 9.9 24 108
shimmering-course|-23 1300 0 2.3 6.3 24 108
slow-swell-on-tape|-24 770 .71 8 12 24 108
one-bare-string|-25 600 0 1.5 5.5 24 108
fence-wire-drone|-26 330 .055 1.7 5.7 24 108
night-wind-strings|-23 1400 .05 6.4 10 24 108
soft-wind-plucks|-25 790 0 1.9 5.9 24 108
ladder-of-overtones|-23 610 .015 1.4 5.4 24 108
far-storm-front|-24 810 0 8 12 24 108
cassette-wind-harp|-23 920 .005 5.4 9.4 24 108
turning-wind-strings|-24 470 .005 1.8 5.8 24 108
wind-harp-in-grains|-22 1700 .07 2.1 6.1 24 108
wind-and-octaves|-24 180 .1 4.3 8.3 24 108
felt-into-light|-25 420 0 3.3 7.3 24 108
bare-felt-strike|-28 450 0 0 3.2 24 108
dark-felt-reel|-26 380 0 8 12 24 108
octave-shine-keys|-26 650 .01 3 7 24 108
pluck-haze-repeats|-26 540 0 2.3 6.3 24 108
harp-left-in-air|-27 490 0 6.4 10 24 108
quick-swell-ensemble|-26 470 .23 1 5 24 108
felt-mirror-trail|-25 420 0 3.6 7.6 24 108
worn-cassette-glow|-25 440 0 8 12 24 108
long-fade-glints|-26 460 0 8 12 24 108
bell-halo-nave|-27 710 0 5.7 9.7 24 108
chime-clean-echoes|-24 850 0 1.6 5.6 24 108
bell-at-low-tide|-28 480 1.8 5 9 24 108
glass-breath-air|-25 410 1.4 4.9 8.9 24 108
still-glass-close|-27 660 .01 3.3 7.3 24 108
bell-slow-swirl|-23 680 0 2.7 6.7 24 108
glow-under-an-octave|-28 430 1.2 4 8 24 108
slow-bloom-space|-28 470 2.7 8 12 24 108
restless-light-rotor|-26 410 1.5 8 12 24 108
glass-choir-tail|-25 460 1.4 4.6 8.6 24 108
string-held-in-air|-24 570 .24 1.1 5.1 24 108
pluck-and-plate|-27 570 0 0 1.8 24 108
bloom-from-nothing|-26 610 2.1 2.2 6.2 24 108
hum-under-the-nave|-26 140 .69 8 12 24 108
howling-stack|-23 1300 .09 1.5 5.5 24 108
torn-repeats|-25 550 .2 1.9 5.9 24 108
twelfth-in-a-hall|-24 1100 .44 1.5 5.5 24 84
whistle-over-wire|-24 2300 .73 1.7 5.7 24 108
fighting-strings|-24 660 .18 1.8 5.8 24 108
air-that-wanders|-23 1600 2 8 12 24 108
dark-held-wire|-26 97 0 1.9 5.9 24 108
glass-bowed-wire|-23 1300 1.5 2.4 6.4 24 90
edge-of-catching|-26 360 0 3.7 7.7 24 108
open-amp-chorale|-25 620 .27 1.2 5.2 24 108
long-sinking-wire|-27 190 1.1 5.9 9.9 24 108
breathing-reed-amp|-25 370 .065 .38 4.4 24 108
amp-in-the-room|-25 790 .27 1.2 5.2 24 108
cavern-swells|-25 570 1.1 8 12 24 108
wire-wakes-strings|-26 160 .67 5.5 9.5 24 108
swirling-standoff|-25 600 .23 1.9 5.9 24 108
binaural-pair-six-apart|-23 340 .51 2 6 42 78
binaural-pair-over-pink|-23 540 .62 2.2 6.2 42 78
binaural-slow-crossed-pair|-26 450 .91 2.6 6.6 42 78
binaural-pair-over-brown|-25 140 1 4.1 8.1 42 78
binaural-pair-three-apart|-23 380 .28 4.3 8.3 42 78
binaural-four-apart-in-air|-25 370 .49 2.3 6.3 42 78
binaural-widening-pair|-23 410 .6 2.1 6.1 42 78
binaural-pair-over-white|-24 830 .48 2.1 6.1 42 78
binaural-rough-pair|-25 420 .12 1 5 42 78
binaural-forty-apart-in-air|-24 350 .37 1.3 5.3 24 108
binaural-forty-crossed|-23 380 .5 2 6 24 78
binaural-low-bare-pair|-22 130 .37 1.4 5.4 42 78
binaural-clear-pair|-22 370 .13 .8 4.8 42 78
binaural-narrowing-pair|-23 380 .58 2.2 6.2 42 78
binaural-opening-pair|-26 370 1.1 1.9 5.9 42 78
binaural-struck-pairs-seven|-24 650 0 2.6 6.6 42 78
binaural-struck-pairs-nine|-24 510 0 1 5 42 78
binaural-detuned-rank|-25 510 .07 2.6 6.6 42 78
binaural-soft-rank-wave|-27 150 .67 3.8 7.8 42 78
binaural-two-strings|-27 450 .015 5.4 9.4 42 78
binaural-two-slow-strings|-27 390 .15 4.1 8.1 42 78
binaural-near-unison-pair|-26 120 1.8 6.7 11 42 78
binaural-unison-in-the-air|-27 390 1.2 7.6 12 42 78
binaural-pair-in-time-four|-27 420 .025 3 7 42 78
binaural-pair-in-time-three|-25 380 .28 2.8 6.8 42 78
binaural-eight-and-four|-24 440 .21 1.5 5.5 42 78
binaural-still-interval-pair|-24 140 .95 4.1 8.1 42 78
binaural-low-hum-pair|-24 270 .17 1.3 5.3 24 108
binaural-pair-in-a-long-hall|-23 410 1.2 4 8 42 78
binaural-pair-under-hiss|-25 550 .93 8 12 42 78
half-hertz-pair|-27 1000 0 3.2 7.2 24 108
glass-sway|-27 590 0 3 7 24 108
one-hertz-long-metal|-26 690 0 8 12 24 108
two-hertz-soft-wood|-28 590 0 0 2 24 108
dark-metal-drift|-27 570 0 2.1 6.1 24 108
four-swells-middle|-30 710 0 .01 4 24 108
stopped-glass-four|-29 620 0 0 2.8 24 108
wood-hum-three|-29 570 0 0 3.1 24 108
short-metal-three|-26 1200 .005 0 1.9 24 108
six-ear-to-ear|-28 590 0 5.5 9.5 24 108
six-in-the-air|-29 590 0 .52 4.5 24 108
bright-glass-five|-27 660 0 .46 4.5 24 108
ten-glass-in-the-air|-30 590 0 0 2 24 108
ten-wood-in-the-air|-30 580 0 0 1.4 24 108
twelve-fine-flutter|-28 590 0 0 1.9 24 108
paired-metal-bars|-29 880 0 0 2.5 24 108
hard-pair-eight|-28 1300 0 .92 4.9 24 108
one-rate-low-to-high|-26 410 0 .99 5 24 108
metal-bowl-slow-pair|-26 600 0 6.1 10 24 108
bowl-and-strings|-28 610 0 5.2 9.2 24 108
glass-bowl-long-ring|-26 630 0 8 12 24 108
glass-in-the-middle|-28 580 0 1.1 5.1 24 108
wooden-bars-flutter|-29 670 0 0 .79 24 108
dry-wood-knock|-27 890 0 0 .56 24 108
flam-on-wood|-28 690 0 0 1.1 24 108
in-time-at-sixty|-29 710 0 0 3.5 24 108
in-time-at-ninety|-28 870 0 .21 4.2 24 108
sixteen-rough-edge|-30 760 0 0 2.2 24 108
low-fifth-slow-swell|-30 140 0 8 12 24 108
bars-over-room-noise|-29 360 0 8 12 24 108
slow-wave-chord|-24 370 .03 2.6 6.6 42 108
two-second-swell|-24 310 .15 5.6 9.6 42 108
three-a-second-pad|-23 410 .12 1.1 5.1 42 108
six-a-second-pad|-24 400 .21 .91 4.9 42 108
ten-a-second-close|-22 370 .12 .95 5 42 108
ten-in-noise|-24 280 .03 .55 4.6 24 108
fourteen-flutter|-23 360 .14 .54 4.5 42 108
eighteen-light-hall|-22 380 .41 1.9 5.9 42 108
forty-smooth-chord|-22 350 .18 2.3 6.3 24 108
forty-clicks-keys|-24 360 .015 .41 4.4 24 108
forty-in-noise-purr|-25 280 .43 2.2 6.2 24 108
ten-down-to-six|-23 370 1 2 6 42 108
twelve-down-to-four|-24 440 .1 2.4 6.4 24 108
eleven-down-to-two|-23 410 1.5 6.7 11 42 108
eight-up-to-sixteen|-22 410 .14 1 5 42 108
pulse-losing-pace|-26 350 .14 4.5 8.5 42 108
sixty-six-a-minute-tone|-25 160 .015 .42 4.4 42 108
blip-each-second|-26 370 0 2 6 42 108
two-a-second-echo|-24 410 .025 1.3 5.3 42 108
eight-short-keys|-24 410 0 .83 4.8 24 108
five-in-air-hall|-23 370 .22 1.3 5.3 42 108
low-hum-six|-24 170 .35 2.7 6.7 42 108
low-hum-forty|-23 150 .18 1.3 5.3 24 108
ear-to-ear-chord|-21 380 .1 .92 4.9 42 108
four-soft-organ|-23 390 .53 1.9 5.9 42 108
triplet-pulse-echo|-24 360 .34 2.1 6.1 42 108
six-in-a-long-plate|-23 370 .9 7.9 12 24 108
flutter-under-shimmer|-22 400 .72 3.4 7.4 42 108
noise-knock-spring|-26 280 .005 .98 5 24 108
pulsed-reed-line|-23 480 .03 .54 4.5 42 108
still-point-fifth-pass|-26 90 .55 2 6 30 108
still-point-minute-chord|-23 320 .96 7.9 12 24 108
still-point-two-minute-drone|-27 94 1.5 8 12 24 108
still-point-one-key-crossed|-24 260 .18 1.8 5.8 24 108
still-point-warm-chord-crossed|-22 390 .6 2.9 6.9 24 108
still-point-near-unison|-27 100 1.3 8 12 24 108
still-point-deep-slow-wave|-25 94 .61 2.4 6.4 24 108
still-point-faint-waver|-25 110 1.5 3.4 7.4 24 108
still-point-slow-bloom|-26 110 1.7 8 12 24 108
still-point-unison-nave|-25 270 1.2 6.6 11 24 108
still-point-still-fifth|-27 90 1.4 6.1 10 30 108
still-point-even-match|-24 100 .24 3.7 7.7 24 108
still-point-octaves-ringing|-25 93 .02 8 12 24 108
still-point-room-and-hiss|-24 270 .96 8 12 30 108
still-point-empty-room|-26 120 .96 8 12 24 108
still-point-key-left-sine-right|-22 360 .35 8 12 24 108
still-point-split-pure-line|-21 360 .15 1.7 5.7 24 108
still-point-full-chord-split|-21 450 .36 1.9 5.9 24 108
still-point-warm-key-split|-21 310 .78 3.9 7.9 24 108
still-point-chord-over-rumble|-23 300 .62 8 12 24 108
still-point-thin-veil-split|-25 120 .8 3.9 7.9 24 108
still-point-split-in-a-cathedral|-22 400 .23 3.6 7.6 24 108
still-point-fifth-beyond|-22 340 .33 2 6 24 108
still-point-octave-beyond|-23 240 .47 2.8 6.8 24 108
still-point-worn-tones|-22 470 .4 6.1 10 24 108
still-point-quick-sweep-keys|-23 410 .1 1.9 5.9 24 108
still-point-line-wide-sine|-23 360 .085 .89 4.9 24 108
still-point-full-short-chords|-21 490 .01 1.1 5.1 24 108
still-point-short-tones-echo|-24 580 .03 2 6 24 108
still-point-low-notes-shadow|-26 87 .01 .32 4.3 24 108
five-in-five-out|-27 600 0 1.3 5.3 24 108
five-and-a-half-tone|-28 360 2 1.8 5.8 24 108
six-in-six-out|-26 1100 2.7 5.6 9.6 24 108
four-in-six-out|-28 520 0 1.5 5.5 24 108
long-out-air|-24 1100 2.5 7.8 12 24 108
three-one-four-two|-24 840 1.7 .73 4.7 24 108
fours-all-round|-27 410 0 .42 4.4 24 108
four-seven-eight|-25 1100 2.3 2 6 24 108
five-slowing-to-ten|-26 940 0 1.3 5.3 24 108
long-slow-down|-27 440 1.3 1.6 5.6 24 108
marked-slow-down|-32 84 0 1.7 5.7 24 108
soft-marks-in-air|-26 690 0 1.3 5.3 24 108
pink-air-alone|-25 1100 2.5 .25 4.3 24 108
tone-over-faint-air|-27 420 2.4 2.2 6.2 24 108
still-colour-breath|-26 500 2.1 1.5 5.5 24 108
low-breath-drone|-28 120 2.1 4.8 8.8 24 108
two-bars-at-sixty|-27 470 2.2 1.8 5.8 24 108
struck-bar-lines|-29 390 0 .74 4.7 24 108
swell-then-two-bars|-28 440 1.1 8 12 24 108
marks-on-the-bar-line|-27 220 0 0 3.5 24 108
tone-hiss-and-hall|-26 470 .95 8 12 24 108
air-in-a-cathedral|-23 1000 1.2 3.5 7.5 24 108
room-tone-breath|-25 1000 1.8 8 12 24 108
quick-swelling-pad|-27 400 .64 1.1 5.1 24 108
only-colour-moves|-24 780 .075 2.7 6.7 24 108
surf-of-air|-25 1500 2.6 6.1 10 24 108
held-at-the-top|-25 410 0 .7 4.7 24 108
swell-cut-at-key-up|-24 760 2.1 .49 4.5 24 108
marks-over-a-drone|-33 80 0 5.4 9.4 24 108
soft-mallet-marks|-27 600 0 .11 4.1 24 108
steady-white-noise|-21 9900 .68 2.7 6.7 24 108
steady-pink-noise|-23 3000 .94 2.5 6.5 24 108
steady-brown-noise|-28 170 1 2.4 6.4 24 108
brown-under-700|-28 120 1 2.4 6.4 24 108
pink-top-off|-25 700 .95 2.5 6.5 24 108
white-high-only|-20 11000 .35 2.8 6.8 24 108
pink-mid-band|-24 1100 .87 2.5 6.5 24 108
pink-under-a-pitch|-23 2000 .095 1 5 24 108
pale-pink-noise|-21 6900 .35 2.6 6.6 24 108
pink-four-second-swells|-24 2700 .18 2.7 6.7 24 108
brown-five-second-swells|-31 170 .48 7.9 12 24 108
white-three-second-swells|-23 9100 .1 2.3 6.3 24 108
low-rumble-swells|-31 92 .37 2.6 6.6 24 108
brown-two-second-swells|-27 360 .14 2.4 6.4 24 108
pink-two-second-swells|-26 830 .29 2.6 6.6 24 108
pink-in-a-nave|-25 2500 1.3 7.1 11 24 108
dark-pink-hall|-27 660 1 2.7 6.7 24 108
hiss-in-a-plate|-22 9600 .92 5.2 9.2 24 108
brown-in-a-cave|-30 160 1.4 5.4 9.4 24 108
tinted-low-fifth|-25 160 .1 1.4 5.4 24 108
pitched-pink-chord|-27 260 .96 4.2 8.2 24 108
whistling-white|-20 7900 .12 .79 4.8 24 108
pitch-in-the-swells|-26 390 .09 2.6 6.6 24 108
slow-surf|-26 620 .47 3.8 7.8 24 108
wind-in-a-pipe|-24 2200 .38 2.5 6.5 24 108
phased-pink|-23 4100 .84 2.5 6.5 24 108
noise-in-fifths|-25 2200 .89 2.6 6.6 24 108
far-shore-noise|-29 220 1.5 3.7 7.7 24 108
quick-pink-bursts|-23 4500 .015 .84 4.8 24 108
brown-under-water|-29 130 .77 2.7 6.7 24 108
hand-horn-into-the-shade|-25 640 .025 1.1 5.1 36 108
hand-horn-dark-middle|-25 770 .02 .79 4.8 36 108
hand-horn-light-in-the-middle|-27 620 .04 .47 4.5 24 108
hand-horn-out-of-the-hand|-25 820 .035 .95 4.9 48 108
hand-horn-three-lit-notes|-24 810 .055 1.7 5.7 24 108
hand-horn-behind-the-hand|-26 530 .05 .81 4.8 24 108
hand-horn-two-horns-in-d|-24 670 .035 .59 4.6 36 108
hand-horn-duo-on-the-f-crook|-25 790 .025 1.1 5.1 48 108
hand-horn-half-handed-duo|-25 570 .05 .85 4.9 30 108
hand-horn-ladder-down-the-hall|-24 680 .02 1.2 5.2 36 108
hand-horn-slurs-in-a-spring|-25 770 .015 1.3 5.3 42 108
hand-horn-climb-into-the-dark|-26 370 .51 4.8 8.8 30 108
hand-horn-rungs-on-tape|-24 660 .015 2.3 6.3 36 108
hand-horn-valley-horn|-27 420 .06 5.7 9.7 24 78
hand-horn-over-the-lake|-25 610 .01 8 12 24 108
hand-horn-past-the-ridge|-23 970 .39 6.6 11 36 108
hand-horn-answered-from-afar|-26 460 .16 3.3 7.3 24 108
hand-horn-covered-fifth|-24 180 .26 8 12 24 108
hand-horn-half-lit-fifth|-24 540 .72 3.3 7.3 24 108
hand-horn-open-fifth-strings|-25 600 .34 2.6 6.6 24 108
hand-horn-choir-one-dark|-24 640 .45 3.6 7.6 30 108
hand-horn-slow-hands-choir|-25 620 .45 6.6 11 24 108
hand-horn-partials-of-g|-23 620 .13 1.6 5.6 24 108
hand-horn-rough-in-a-barn|-24 870 .24 .78 4.8 24 108
mirror-on-d-harp-and-piano|-27 320 0 0 3.5 24 108
mirror-on-d-flute-over-choir|-22 410 1.5 6.5 11 24 108
mirror-on-d-bells-answer|-28 630 0 3.2 7.2 24 108
mirror-on-d-drone-and-voices|-24 310 1.5 6.6 11 24 108
six-voices-winds|-26 410 .035 1.4 5.4 24 108
six-voices-string-canon|-25 890 .37 2.6 6.6 24 108
six-voices-piano-bells|-28 580 0 3.7 7.7 24 108
six-voices-choir-walk|-25 830 .25 4.7 8.7 24 108
companion-voice-flute-bell|-25 440 .045 1.1 5.1 24 108
companion-voice-three-singers|-23 640 .085 2.8 6.8 24 108
companion-voice-harp-sixths|-27 400 0 2.5 6.5 24 108
companion-voice-glass-hands|-26 680 0 0 3.6 24 108
breath-budget-choir|-23 740 .21 1.2 5.2 24 108
breath-budget-horns|-25 450 .18 2.3 6.3 24 108
breath-budget-bellows|-25 350 .035 1.5 5.5 24 108
breath-budget-overtones|-26 600 .14 4.8 8.8 24 108
hexatonic-walker-strings|-21 700 .17 1.3 5.3 24 84
hexatonic-walker-piano|-24 220 .05 7.1 11 24 108
hexatonic-walker-pad|-26 370 .95 5.6 9.6 24 108
hexatonic-walker-harp|-27 510 .025 8 12 24 108
rule-of-the-octave-loft|-24 350 .06 3.4 7.4 24 108
rule-of-the-octave-quartet|-24 740 0 2.3 6.3 24 108
rule-of-the-octave-late-choir|-22 510 .69 8 12 24 108
rule-of-the-octave-harp|-24 300 0 0 3.1 24 108
one-spine-five-players|-24 420 0 1.2 5.2 24 108
one-spine-lament-harp|-22 300 .13 8 12 24 108
one-spine-stair-bells|-24 430 0 .34 4.3 24 108
one-spine-tidal-pad|-27 540 .28 3.1 7.1 24 78
two-roads-felt-minor|-27 310 .04 3.2 7.2 24 108
two-roads-bamboo-drone|-25 430 .03 4.5 8.5 24 108
two-roads-hijaz-bow|-26 790 .78 8 12 24 108
two-roads-gapped-steel|-26 590 .18 3.5 7.5 24 102
tierce-bells-square-in-c|-27 480 0 3.4 7.4 24 108
tierce-bells-d-minor-echo|-26 560 0 0 2.9 24 108
tierce-bells-lydian-air|-26 1100 0 .34 4.3 24 108
tierce-bells-muffled-next-door|-26 230 .18 0 2 24 108
tierce-bells-fifth-rings-major|-28 610 0 8 12 24 108
tierce-bells-phrygian-handbells|-26 330 0 3.2 7.2 24 108
tierce-bells-handbells-on-tape|-26 460 0 1.8 5.8 24 108
tierce-bells-four-to-three|-31 350 0 8 12 24 108
tierce-bells-four-to-three-back|-29 490 0 8 12 24 108
tierce-bells-falling-echoes|-27 400 0 8 12 24 108
tierce-bells-rising-handbells|-25 1300 0 1.9 5.9 24 108
tierce-bells-rubbed-suspension|-26 350 .32 7.8 12 24 108
tierce-bells-undecided|-28 780 0 6.4 10 24 108
tierce-bells-leaves-the-minor|-33 130 .005 8 12 24 108
tierce-bells-open-fourth-hall|-28 570 0 8 12 24 108
tierce-bells-old-tower-hill|-27 380 .17 8 12 24 108
tierce-bells-ninth-below-strings|-34 80 0 8 12 24 108
tierce-bells-cracked-on-disc|-29 860 0 8 12 24 108
tierce-bells-mantel-clock|-26 690 0 0 2.1 24 108
tierce-bells-hall-clock|-25 520 .03 8 12 24 108
tierce-bells-tiny-carillon|-25 780 0 .015 4 24 108
tierce-bells-rubbed-bed|-27 350 .22 2.9 6.9 24 108
tierce-bells-old-rim-fog|-24 500 .29 7 11 24 108
tierce-bells-rubbed-octave-bed|-27 77 .28 8 12 24 108
wheel-and-dog-slow-heart|-25 460 .59 1.9 5.9 24 108
wheel-and-dog-ten-seconds|-25 450 1.4 6.1 10 24 108
wheel-and-dog-pulse-tune|-25 560 .57 2.8 6.8 24 108
wheel-and-dog-chapel|-24 440 .63 4.1 8.1 24 108
wheel-and-dog-beating-fifth|-25 600 .34 .57 4.6 24 108
wheel-and-dog-open-fourth|-24 380 .6 6 10 24 108
wheel-and-dog-moving-ground|-24 290 .58 .97 5 24 108
wheel-and-dog-trembling|-25 380 .28 2.2 6.2 24 108
wheel-and-dog-over-d|-24 790 .23 .62 4.6 24 108
wheel-and-dog-over-g|-25 700 0 1.2 5.2 24 108
wheel-and-dog-over-a|-24 910 .77 6.4 10 24 108
wheel-and-dog-over-e|-24 1200 .12 2.2 6.2 24 108
wheel-and-dog-two-voices|-24 990 .23 1.5 5.5 24 108
wheel-and-dog-octave-down|-25 480 .22 1.1 5.1 24 108
wheel-and-dog-cotton-close|-25 1400 .46 .88 4.9 24 108
wheel-and-dog-cotton-snow|-25 1500 .47 5.6 9.6 24 108
wheel-and-dog-far-field|-24 940 .4 .66 4.7 24 108
wheel-and-dog-behind-hill|-25 190 .45 1.2 5.2 24 108
wheel-and-dog-run-down|-25 780 1.3 2 6 24 108
wheel-and-dog-three-barks|-25 740 .29 .55 4.6 24 108
wheel-and-dog-limping|-24 1000 .12 .36 4.4 24 108
wheel-and-dog-first-strong|-24 1000 .4 .86 4.9 24 108
wheel-and-dog-mad-dog|-22 1900 .42 .37 4.4 24 108
wheel-and-dog-bright-reel|-24 1100 .11 .68 4.7 24 108
chord-clock-patter-warm-hall|-25 290 1 4.4 8.4 24 108
chord-clock-patter-on-glass|-25 300 1.5 8 12 24 102
chord-clock-wooden-counters|-27 340 .97 1.4 5.4 24 108
chord-clock-wooden-boxes-springs|-24 560 .02 2.1 6.1 24 108
chord-clock-breath-engine-veil|-25 990 1.1 1.1 5.1 24 108
chord-clock-breath-through-wood|-26 400 .97 7.6 12 36 108
chord-clock-counting-bass|-27 77 .015 .65 4.6 24 108
chord-clock-plucked-counter-bass|-24 1300 .01 .57 4.6 24 108
chord-clock-bells-agree-cathedral|-24 1600 .98 7.5 12 24 108
chord-clock-bells-agree-glints|-25 1300 .35 3 7 66 108
chord-clock-stair-keys-plate|-24 1100 .02 4.1 8.1 24 108
chord-clock-stair-drops-echo|-27 190 .015 2 6 36 108
chord-clock-grain-drone-tape|-27 570 1.2 8 12 24 108
chord-clock-grain-drone-strings|-27 250 .29 5.6 9.6 24 108
chord-clock-winding-choir-hall|-25 1400 2 7.9 12 24 108
chord-clock-winding-bows-worn|-25 1100 1.4 8 12 24 108
chord-clock-sevens-loom-room|-23 1500 .03 3.3 7.3 24 108
chord-clock-sevens-loom-taps|-24 330 .5 5.1 9.1 24 96
chord-clock-solitary-open-space|-26 360 3.9 8 12 24 84
chord-clock-solitary-far-drum|-28 190 .15 7.3 11 24 108
setting-glass-dawn-long-nave|-28 1500 0 6.9 11 24 108
setting-glass-dawn-low-fifth|-29 1600 0 7.2 11 24 108
setting-glass-quench-small-plate|-29 590 0 .58 4.6 24 108
setting-glass-quench-dotted-steam|-25 1900 0 1.8 5.8 24 108
setting-glass-bass-warm-chamber|-32 110 0 .45 4.5 24 108
setting-glass-bass-bronze-poured|-30 94 0 .045 4 24 108
setting-glass-salt-dark-cave|-31 390 .005 4.3 8.3 24 108
setting-glass-salt-grains-mist|-25 1100 0 4.4 8.4 24 108
setting-glass-shatter-bronze-hall|-27 1900 0 1.8 5.8 24 108
setting-glass-shatter-waiting-glints|-26 1300 .29 2.2 6.2 36 108
setting-glass-pour-open-space|-30 730 .19 5.5 9.5 24 108
setting-glass-pour-sugar-springs|-25 1300 .41 2 6 24 108
setting-glass-swells-back-to-fire|-29 730 .18 2 6 24 108
setting-glass-swells-slow-tide|-26 1500 0 7.7 12 24 108
setting-glass-sugar-booth|-28 660 0 .51 4.5 24 108
setting-glass-sugar-drops-echo|-28 980 0 1.1 5.1 24 108
setting-glass-obsidian-chapel|-30 790 .21 1.8 5.8 24 108
setting-glass-obsidian-low-line|-27 940 .065 2.7 6.7 24 108
setting-glass-frozen-cold-hall|-29 730 .23 6 10 24 108
setting-glass-frozen-bronze-shared|-29 460 0 3.1 7.1 24 108
slow-accord-bell-for-vespers|-27 650 0 1.8 5.8 24 108
slow-accord-pipes-after-metal|-27 460 .29 2.7 6.7 24 108
slow-accord-first-grey-light|-24 2500 2 4.3 8.3 24 108
slow-accord-dew-on-wires|-26 1100 1.2 5.9 9.9 24 108
slow-accord-almost-a-piano|-27 410 0 2.8 6.8 24 108
slow-accord-bent-bell-keys|-27 410 0 .18 4.2 24 108
slow-accord-settling-low|-31 51 .14 .22 4.2 24 108
slow-accord-plucked-iron-bass|-28 240 0 0 1.4 24 108
slow-accord-nothing-stays|-26 570 .52 4.4 8.4 36 66
slow-accord-there-and-back|-25 1000 .97 2.5 6.5 24 108
slow-accord-glass-stairs|-28 1200 .46 2.1 6.1 24 108
slow-accord-ticking-lattice|-24 1100 0 .8 4.8 24 108
slow-accord-root-remembered|-32 70 .44 5.2 9.2 24 108
slow-accord-low-window|-27 560 .6 4.7 8.7 24 108
slow-accord-caught-at-once|-24 1300 0 0 1.8 24 108
slow-accord-tin-leaf-echo|-26 1300 .055 0 2.3 24 108
slow-accord-leaning-choir|-27 650 .53 2.6 6.6 24 108
slow-accord-wind-learns-a-chord|-24 900 .89 3.2 7.2 24 108
slow-accord-unpersuaded|-28 210 .67 5.5 9.5 24 66
slow-accord-cooling-all-night|-25 510 .31 8 12 24 108
wire-lantern-harp-warm-hall|-27 610 0 1.4 5.4 24 108
wire-lantern-harp-far-edge|-27 520 0 .54 4.5 24 108
wire-lantern-cube-high-nave|-26 920 0 5.5 9.5 24 108
wire-lantern-cube-on-springs|-27 540 0 .37 4.4 24 108
wire-lantern-turning-slow-light|-27 560 1.4 6.5 10 24 108
wire-lantern-turning-wheeling|-25 790 .69 4.8 8.8 24 108
wire-lantern-koto-paper-room|-27 830 0 .13 4.1 24 108
wire-lantern-koto-soft-gut|-31 410 0 0 3.7 24 108
wire-lantern-whisper-corners|-28 380 .59 .8 4.8 36 108
wire-lantern-whisper-hollow-voices|-26 570 .56 2.4 6.4 30 108
wire-lantern-bass-dark-cube|-28 81 .005 .17 4.2 24 108
wire-lantern-bass-bowed-ring|-28 240 .02 .33 4.3 60 108
wire-lantern-dust-far-away|-27 680 .23 .54 4.5 24 108
wire-lantern-dust-pattering|-24 950 .92 1.4 5.4 24 108
wire-lantern-glass-small-plate|-26 880 0 0 3.9 24 108
wire-lantern-glass-worn-tape|-24 1500 0 3 7 24 108
wire-lantern-tetra-dark-cave|-28 120 1.6 8 12 24 108
wire-lantern-tetra-rising-fifths|-27 170 2.3 7.3 11 30 108
wire-lantern-muted-walk|-27 1100 0 0 2 24 108
wire-lantern-muted-blanket|-27 370 0 2.6 6.6 24 108
singing-sand-crest-after-crest|-29 750 .29 2.7 6.7 24 108
singing-sand-lee-side-evening|-26 620 .66 4.4 8.4 36 108
singing-sand-bass-off-the-slope|-29 110 .01 .22 4.2 24 108
singing-sand-buried-to-the-neck|-29 69 .17 .45 4.5 24 108
singing-sand-squeak-underfoot|-28 1200 0 .38 4.4 24 108
singing-sand-barefoot-echo|-27 2500 0 .78 4.8 24 90
singing-sand-low-tide-glass|-25 1400 0 3 7 24 108
singing-sand-green-bottle-chimes|-27 1300 0 .86 4.9 24 108
singing-sand-voices-come-apart|-26 1300 .32 3.6 7.6 24 108
singing-sand-hollow-singers|-25 490 .36 2.6 6.6 24 108
singing-sand-shock-in-the-valley|-34 180 .015 4.4 8.4 42 108
singing-sand-cracks-in-a-window|-31 1200 .025 8 12 24 108
singing-sand-all-grains-one-note|-30 300 .67 4.8 8.8 24 108
singing-sand-twelfth-in-the-sand|-30 770 .32 8 12 24 108
singing-sand-organ-of-three-heaps|-24 750 .015 .38 4.4 24 108
singing-sand-flint-chapel-organ|-24 580 .035 .5 4.5 42 108
singing-sand-flint-on-flint|-27 1700 0 0 1 24 108
singing-sand-sparks-in-the-dark|-24 2900 0 0 1.6 24 108
singing-sand-rain-past-the-dunes|-27 880 .7 4.2 8.2 24 108
singing-sand-drizzle-on-a-tin|-27 2000 .045 .53 4.5 24 108
common-air-treeline|-26 380 .055 4.7 8.7 24 108
common-air-two-slopes|-26 470 .055 1.9 5.9 24 108
common-air-running-out|-27 680 .01 .86 4.9 24 108
common-air-short-sighs|-26 410 .03 1.7 5.7 24 108
common-air-round-cheeks|-23 750 .39 3.2 7.2 24 102
common-air-air-goes-round|-26 1200 .5 6.6 11 24 108
common-air-paper-cradle|-25 1100 .03 .87 4.9 24 108
common-air-paper-choir|-24 780 .24 1.6 5.6 24 108
common-air-barge-bass|-26 510 .015 .19 4.2 24 102
common-air-cellar-bass|-27 110 .015 1.6 5.6 24 108
common-air-wooden-chiff|-26 410 0 .38 4.4 24 108
common-air-puffs-repeat|-27 360 .005 0 2.1 24 108
common-air-fifths-settle|-22 1100 .26 2.6 6.6 24 108
common-air-steel-twelfths|-24 950 .73 4 8 24 108
common-air-one-tide|-23 860 .085 1.4 5.4 24 108
common-air-harbour-tide|-24 1000 .63 .83 4.8 24 108
common-air-steel-tongues|-26 3100 0 0 3 24 108
common-air-frost-bells|-22 2300 0 0 2.5 24 108
common-air-five-asleep|-26 580 .39 .78 4.8 24 108
common-air-sleep-next-door|-28 750 1.7 2.1 6.1 24 108
standing-water-tiled-pool|-25 830 .005 3.5 7.5 24 108
standing-water-sea-in-hexagons|-27 530 .03 4.1 8.1 24 108
standing-water-late-cellar|-29 140 .01 .36 4.4 24 96
standing-water-slope-sub|-28 240 .015 5.9 9.9 24 108
standing-water-ripple-rail|-24 1900 0 1 5 24 108
standing-water-ripple-low-light|-27 790 .005 2.2 6.2 24 108
standing-water-stripe-flute-nave|-27 400 .19 2.4 6.4 24 108
standing-water-stripe-bottle-quartet|-27 410 .005 .46 4.5 24 108
standing-water-mercury-bright-air|-24 3700 0 .58 4.6 24 108
standing-water-mercury-slow-gong|-28 670 0 5.5 9.5 24 108
standing-water-oil-low-tide|-29 160 3.7 6.7 11 24 108
standing-water-oil-burning-slick|-28 900 2.8 8 12 24 108
standing-water-eightfold-rain-glass|-23 1600 1.2 2.3 6.3 24 108
standing-water-eightfold-ice-choir|-27 1700 1.5 8 12 24 108
standing-water-quarrel-tide-hall|-26 1100 1.2 1.5 5.5 24 108
standing-water-quarrel-storm-drum|-30 330 0 2.8 6.8 24 108
standing-water-pin-two-springs|-26 910 0 .19 4.2 24 108
standing-water-pin-dotted-wood|-26 420 0 2.2 6.2 24 108
standing-water-throat-far-shore|-27 1200 .94 3.3 7.3 24 72
standing-water-throat-drowned-choir|-25 980 1.6 2.2 6.2 24 96
ringing-order-rows-without-seam|-25 390 .88 3.7 7.7 24 102
ringing-order-glass-tide|-21 1100 1.3 6.1 10 24 108
ringing-order-five-small-bells|-29 920 0 .63 4.6 24 108
ringing-order-glass-under-fingers|-26 630 .03 3.3 7.3 24 108
ringing-order-strings-in-canon|-29 340 .005 1.4 5.4 24 108
ringing-order-hunting-harp|-28 750 0 1.7 5.7 24 102
ringing-order-tenor-behind|-26 180 .045 .31 4.3 24 108
ringing-order-low-strings-roll|-30 190 .005 .21 4.2 24 108
ringing-order-every-second-in-leather|-29 450 .38 4.1 8.1 24 102
ringing-order-tower-over-water|-26 560 .36 4.8 8.8 24 108
ringing-order-closed-mouths|-27 110 2.2 4.4 8.4 24 108
ringing-order-reed-ground|-25 410 .35 8 12 24 108
ringing-order-air-changing-hands|-24 1600 .42 2.3 6.3 24 108
ringing-order-whispers-in-a-ring|-26 2200 .9 4.2 8.2 24 108
ringing-order-chord-on-loan|-23 390 .63 1.6 5.6 24 108
ringing-order-hummed-round|-26 200 .29 1.6 5.6 24 108
ringing-order-two-sides-of-a-street|-34 560 0 1.2 5.2 24 108
ringing-order-swung-across|-31 670 .015 1.5 5.5 24 108
ringing-order-quarter-past|-27 940 .8 4.1 8.1 24 108
ringing-order-clock-of-strings|-28 1200 0 1.4 5.4 24 108
walking-voices-valley-answers|-24 1600 .62 4.2 8.2 24 108
walking-voices-lined-out|-26 430 1.1 2.2 6.2 24 108
walking-voices-pool-without-beats|-26 420 .83 5.6 9.6 24 108
walking-voices-pure-hum-keys|-27 470 .065 2.9 6.9 24 108
walking-voices-vigil-by-candles|-27 230 1.6 5.3 9.3 24 108
walking-voices-hum-on-the-stairs|-26 690 .18 2.7 6.7 24 108
walking-voices-field-of-whistlers|-25 570 .42 2.6 6.6 24 108
walking-voices-whistling-home|-27 640 .14 1.8 5.8 60 108
walking-voices-cantor-and-shadow|-25 1400 .2 1.2 5.2 24 108
walking-voices-reed-caller|-25 1400 .14 .57 4.6 24 108
walking-voices-deep-floor|-27 230 .14 .42 4.4 24 108
walking-voices-cellar-bows|-26 230 .82 3.5 7.5 24 108
walking-voices-gathered-in-stone|-28 1100 0 .27 4.3 24 108
walking-voices-plucked-by-many|-30 1100 .01 1.7 5.7 24 108
walking-voices-hour-by-hour|-25 500 2.1 5.1 9.1 24 108
walking-voices-reeds-under-ice|-26 770 1.2 2.3 6.3 24 108
walking-voices-across-the-square|-26 550 .49 1.6 5.6 42 108
walking-voices-bows-in-step|-27 610 .035 .48 4.5 24 108
walking-voices-quarrel-in-the-loft|-23 1900 .56 1 5 24 108
walking-voices-nobody-gives-in|-25 940 .16 2.1 6.1 24 108
unsung-voice-fifth-singer|-23 670 .61 3.8 7.8 24 108
unsung-voice-small-hours-hum|-23 420 .4 6.7 11 24 108
unsung-voice-two-panes|-23 1100 .65 2.6 6.6 24 108
unsung-voice-window-rain|-27 840 .52 3.3 7.3 24 108
unsung-voice-what-the-pluck-left|-27 1000 .29 1.4 5.4 24 96
unsung-voice-thimble-strings|-23 1200 .23 .58 4.6 24 96
unsung-voice-bows-in-mist|-24 680 1.5 5 9 24 108
unsung-voice-gut-and-resin|-25 1700 .8 .93 4.9 24 108
unsung-voice-crown-of-seven|-24 1500 .14 1.7 5.7 24 72
unsung-voice-belfry-underwater|-26 1300 .16 2.9 6.9 66 96
unsung-voice-seconds-that-grate|-22 1500 .82 .38 4.4 24 108
unsung-voice-slow-moire|-25 1000 1.7 2.5 6.5 24 66
unsung-voice-company-for-one|-24 600 .83 1.9 5.9 24 108
unsung-voice-cellar-tenth|-28 280 .005 .29 4.3 24 90
unsung-voice-air-finds-pitch|-23 1100 .58 5.1 9.1 24 108
unsung-voice-sleepers-ward|-24 1200 1.7 2.8 6.8 24 108
unsung-voice-parlour-tongues|-25 1400 .2 .36 4.4 24 108
unsung-voice-pump-and-whistle|-23 1900 .27 1 5 24 108
unsung-voice-under-the-floor|-27 220 .72 5.8 9.8 24 108
unsung-voice-turning-embers|-26 720 2.4 6 10 24 108
deep-roots-chord-cellar|-25 260 1.8 3.9 7.9 24 108
deep-roots-one-trunk|-24 1200 1.5 8 12 24 108
deep-roots-canopy-in-light|-27 1000 0 1.8 5.8 24 108
deep-roots-dew-on-sand|-27 1400 0 .8 4.8 24 108
deep-roots-seeds-in-a-row|-25 510 0 .32 4.3 24 108
deep-roots-pluck-then-stone|-26 700 0 .71 4.7 24 108
deep-roots-bass-by-one-finger|-26 150 .065 .26 4.3 24 108
deep-roots-stone-under-a-reed|-26 710 .18 .46 4.5 24 108
deep-roots-chalk-peal|-24 1300 .17 1.5 5.5 24 108
deep-roots-steps-to-the-well|-25 210 .39 1.1 5.1 24 108
deep-roots-black-peat|-27 100 3.9 8 12 24 108
deep-roots-bog-current|-29 320 2.1 8 12 48 72
deep-roots-scree|-22 1500 .63 5.7 9.7 24 54
deep-roots-crumbling-wall|-24 960 1.1 3.2 7.2 24 108
deep-roots-elders-at-dusk|-27 680 2.5 7.9 12 24 108
deep-roots-stone-elders|-26 1600 1.7 4.1 8.1 24 108
deep-roots-sap-rising|-25 280 .68 1.2 5.2 24 108
deep-roots-sand-counting|-23 1800 .48 .98 5 24 108
deep-roots-late-foundation-stone|-23 1200 .31 5.8 9.8 24 108
deep-roots-nobody-played-it|-26 300 2.7 7.1 11 24 108
spun-wire-feather-dusk|-26 470 .005 6.8 11 24 108
spun-wire-feather-slow-glass|-23 1000 .18 8 12 24 108
spun-wire-last-turns-nave|-28 560 .01 4.7 8.7 24 108
spun-wire-last-turns-wound-down|-29 590 .005 4.3 8.3 24 108
spun-wire-overtone-valley|-23 1700 .45 6.1 10 24 108
spun-wire-overtone-mist|-23 1100 .09 3.3 7.3 24 108
spun-wire-card-street|-29 610 .005 1.5 5.5 24 108
spun-wire-card-turned-once|-27 2100 .1 0 .87 24 108
spun-wire-skin-bass-floor|-29 200 0 .34 4.3 24 108
spun-wire-skin-bass-drum-turn|-29 200 0 .57 4.6 24 108
spun-wire-nail-bells-court|-24 3300 0 1.5 5.5 24 108
spun-wire-nail-bells-still|-28 1400 0 .13 4.1 42 108
spun-wire-air-drone-ridge|-27 290 .2 8 12 24 108
spun-wire-air-drone-cave|-27 260 .24 7.6 12 24 108
spun-wire-geared-plate|-24 2200 .65 1.3 5.3 24 108
spun-wire-geared-low-wheel|-27 460 .01 3.4 7.4 24 108
spun-wire-woven-choir-loft|-27 490 .005 5.2 9.2 24 108
spun-wire-woven-to-and-fro|-26 250 .085 5.1 9.1 24 108
spun-wire-plain-pluck-room|-27 760 .01 0 2.4 24 108
spun-wire-plain-pluck-strummed|-23 1500 .13 1.5 5.5 24 108
flame-organ-lamplight-nave|-23 600 .94 2.9 6.9 24 108
flame-organ-warm-gas-bloom|-25 190 .88 7.6 12 36 72
flame-organ-candle-flute-chapel|-26 370 .36 .38 4.4 24 108
flame-organ-candle-flute-far-shore|-25 1200 .005 8 12 24 108
flame-organ-coal-bass-cellar|-27 80 .01 .05 4 24 108
flame-organ-coal-bass-furnace|-26 150 0 .13 4.1 24 108
flame-organ-beating-pair-drift|-24 290 .21 2 6 24 108
flame-organ-beating-pair-slip|-25 440 .085 1 5 24 108
flame-organ-octave-lifter-ladder|-25 630 .88 1.6 5.6 24 108
flame-organ-octave-lifter-twelfths|-26 680 1 1.9 5.9 24 108
flame-organ-roaring-drone-chimneys|-25 1300 .065 3.5 7.5 24 60
flame-organ-roaring-drone-storm|-26 130 .42 3.2 7.2 24 108
flame-organ-glass-tap-keys|-28 540 0 0 2.3 24 108
flame-organ-glass-tap-struck-spirit|-27 1200 0 0 2.8 24 108
flame-organ-dying-embers-hearth|-28 240 .045 .41 4.4 24 108
flame-organ-dying-embers-cold-wick|-27 270 .045 1.7 5.7 24 108
flame-organ-furnace-choir-loft|-26 270 .78 3.2 7.2 24 90
flame-organ-furnace-choir-humming|-26 220 1.3 3.2 7.2 30 72
flame-organ-blue-bell-cold-air|-27 2300 0 1.7 5.7 24 108
flame-organ-blue-bell-warm-tubes|-26 510 .2 4.5 8.5 24 108
bronze-vowels-temple-stone|-27 660 .015 8 12 24 108
bronze-vowels-raw-temple-valley|-29 450 .035 5.3 9.3 24 108
bronze-vowels-felt-on-tape|-28 530 .01 2.6 6.6 24 108
bronze-vowels-round-felt-tremor|-27 1000 .015 3.6 7.6 24 66
bronze-vowels-nail-echoes|-27 1700 0 .83 4.8 24 108
bronze-vowels-nay-nay-springs|-26 560 .46 4.1 8.1 54 108
bronze-vowels-glass-cradle|-27 400 .1 8 12 24 108
bronze-vowels-glass-noon|-29 320 3.3 8 12 24 60
bronze-vowels-gong-cellar|-28 380 .025 3.7 7.7 24 108
bronze-vowels-spoken-bass|-26 870 .015 .29 4.3 24 66
bronze-vowels-sung-nave|-26 510 .29 4.5 8.5 24 108
bronze-vowels-low-hum-drone|-28 130 1.4 8 12 24 108
bronze-vowels-answer-wide|-28 770 .015 6.1 10 24 108
bronze-vowels-answer-canon|-28 1500 .02 1.9 5.9 24 108
bronze-vowels-breath-glass|-29 1200 .45 8 12 24 108
bronze-vowels-hush-tide|-25 2300 1.1 4.4 8.4 24 108
bronze-vowels-amen-hall|-28 900 .6 2 6 24 66
bronze-vowels-amen-low-fifth|-26 1000 .38 8 12 24 108
bronze-vowels-dry-wood-room|-29 560 0 0 3 24 108
bronze-vowels-talking-steel|-28 820 .015 6.1 10 24 108
turned-time-hover-glass-nave|-26 1700 1.1 3.1 7.1 24 108
turned-time-hover-string-drift|-28 580 2.1 4.4 8.4 60 108
turned-time-keys-small-room|-26 870 .005 .91 4.9 24 108
turned-time-keys-bar-tape|-27 360 0 1.4 5.4 24 108
turned-time-plucks-dotted|-26 1600 0 1.4 5.4 24 108
turned-time-plucks-glass-springs|-25 1900 0 .91 4.9 24 108
turned-time-bass-reed-chamber|-29 160 .025 .28 4.3 24 96
turned-time-bass-string-thump|-28 210 0 .025 4 24 108
turned-time-palindrome-cathedral|-25 1400 .005 3.6 7.6 24 108
turned-time-palindrome-dark-plate|-28 350 2 8 12 24 108
turned-time-opposed-reed-cave|-27 190 .81 3.2 7.2 24 102
turned-time-opposed-string-veil|-25 940 .64 2.3 6.3 24 108
turned-time-falling-glass-valley|-22 2500 .01 4.7 8.7 24 108
turned-time-falling-skins-far|-28 440 .15 3.1 7.1 24 108
turned-time-voices-undertow|-28 810 .18 1.8 5.8 24 102
turned-time-voices-bright-chapel|-27 1200 .06 1.4 5.4 24 96
turned-time-pulses-bars-booth|-27 430 0 .46 4.5 24 108
turned-time-pulses-reed-echo|-25 820 .03 1.2 5.2 24 102
turned-time-long-glass-hall|-25 2000 .005 7.5 11 24 108
turned-time-long-bell-blur|-29 320 0 8 12 24 108
undervoice-cliff-chant|-26 350 .47 3 7 24 108
undervoice-two-answers|-27 530 .26 2.5 6.5 24 108
undervoice-gallery-drops|-24 550 .035 2 6 24 108
undervoice-full-jar-taps|-26 810 .065 3.7 7.7 24 108
undervoice-dark-twelfths|-27 310 .49 2.2 6.2 24 108
undervoice-herders-call|-24 950 .03 4.6 8.6 24 108
undervoice-breath-on-the-floor|-24 480 .79 3.1 7.1 24 108
undervoice-asleep-by-the-wall|-27 540 .69 3.3 7.3 24 108
undervoice-throat-bass|-25 180 .025 .55 4.6 24 72
undervoice-ground-hum|-26 160 .43 4 8 24 96
undervoice-creaking-keys|-29 840 .025 1.4 5.4 24 90
undervoice-hinge-harp|-24 660 .01 0 1.5 42 108
undervoice-bronze-call|-24 1100 .05 .84 4.8 24 108
undervoice-bronze-loft|-26 680 .055 .7 4.7 42 108
undervoice-cat-on-the-sill|-25 490 .34 1.9 5.9 24 108
undervoice-herd-at-dusk|-28 200 .67 4 8 24 60
undervoice-woodpecker-far|-25 960 .27 2 6 24 108
undervoice-moth-flutter|-25 760 .39 1.6 5.6 24 108
undervoice-sky-choir|-25 810 .83 3.6 7.6 24 108
undervoice-throat-bells|-25 1200 .045 3.8 7.8 24 108
dry-brush-silk-wash|-25 480 2.5 6.8 11 24 108
dry-brush-finger-on-rice|-24 320 2.5 8 12 24 108
dry-brush-quill-small-room|-27 890 0 2.2 6.2 24 108
dry-brush-reed-one-echo|-29 1200 0 1.1 5.1 24 108
dry-brush-dots-skip-away|-28 290 0 0 3.6 24 108
dry-brush-hair-dots-tape|-27 880 0 0 3.1 24 108
dry-brush-broad-stroke|-30 76 .085 .32 4.3 24 108
dry-brush-blunt-thumb|-29 91 0 .005 4 24 108
dry-brush-stamped-bells|-28 960 0 4.3 8.3 24 108
dry-brush-seals-in-snow|-24 620 .08 8 12 24 108
dry-brush-dipped-again|-25 120 1.1 8 12 24 108
dry-brush-inkstone-drone|-27 170 1.3 8 12 24 108
dry-brush-bristle-field|-22 2300 .83 8 12 24 108
dry-brush-nothing-left-in-it|-22 1800 .43 7.3 11 24 108
dry-brush-trembling-chapel|-27 470 1.5 3.2 7.2 24 108
dry-brush-shaken-feathers|-25 1200 1 6.6 11 24 108
dry-brush-feather-falls|-23 1200 .05 6.2 10 24 108
dry-brush-sweeps-turned-round|-25 440 .07 8 12 24 102
dry-brush-marks-on-cold-stone|-26 500 .02 3.8 7.8 24 108
dry-brush-wet-rim|-26 790 1 6.9 11 24 108
closed-eyes-lamp-turned-blue|-24 490 .42 8 12 24 108
closed-eyes-window-at-dusk|-24 770 .005 6.5 10 24 108
closed-eyes-bells-across-keys|-26 890 0 8 12 24 108
closed-eyes-glass-low-answer|-27 270 .005 8 12 24 108
closed-eyes-voice-steps-aside|-24 970 .53 5.9 9.9 24 108
closed-eyes-ee-turned-to-air|-28 940 .15 2.7 6.7 24 108
closed-eyes-reed-gives-out|-29 380 0 .8 4.8 24 108
closed-eyes-full-reed-even-ghost|-27 670 0 4.4 8.4 24 108
closed-eyes-eyes-in-time|-24 640 .05 5.3 9.3 24 108
closed-eyes-slow-lids-choir|-25 570 2 3.1 7.1 24 108
closed-eyes-rim-and-its-cellar|-28 120 2.8 8 12 24 108
closed-eyes-bright-rim-wheel|-26 1100 3.6 8 12 24 108
closed-eyes-breath-after-glow|-23 1400 .12 5.2 9.2 24 108
closed-eyes-string-turns-to-wind|-25 2100 0 5 9 24 108
closed-eyes-hand-lifts-off|-26 280 0 8 12 24 108
closed-eyes-felt-bar-mirror|-24 730 0 3.3 7.3 24 66
closed-eyes-everything-was-here|-24 680 2.5 8 12 24 108
closed-eyes-lamp-haunted-chord|-21 1700 2.1 7.8 12 24 108
closed-eyes-pluck-with-shade|-26 620 0 1.2 5.2 24 108
closed-eyes-wire-torn-shade|-25 570 0 .38 4.4 24 108
bent-blade-soprano-long-plate|-24 440 .32 7.2 11 24 108
bent-blade-three-sopranos|-25 360 .83 4.6 8.6 24 108
bent-blade-ghosts-dark-hall|-23 620 .91 3.4 7.4 30 108
bent-blade-ghosts-breathed|-24 760 1.2 3.3 7.3 24 108
bent-blade-moons-warm-repeats|-26 960 .18 2.1 6.1 24 108
bent-blade-moon-octave-under|-28 190 .39 7.7 12 54 108
bent-blade-bass-slides-home|-27 100 .025 .24 4.2 24 108
bent-blade-bass-tide|-28 120 .055 .99 5 24 66
bent-blade-clang-stairwell|-23 1000 .045 0 3.1 24 108
bent-blade-struck-offcuts|-25 870 0 0 1.7 24 108
bent-blade-line-open-valley|-26 450 1.8 8 12 24 108
bent-blade-still-hum-blur|-25 100 2.1 8 12 24 108
bent-blade-choir-open-fifths|-24 570 .91 2.4 6.4 24 66
bent-blade-choir-struck-fifths|-24 460 .21 4.4 8.4 24 108
bent-blade-thumb-small-tin|-26 410 0 0 2 24 108
bent-blade-thumb-octave-echo|-25 240 .12 .41 4.4 48 108
bent-blade-breath-along-blade|-25 1300 .32 .96 5 24 108
bent-blade-gusts-over-steel|-24 1300 1.7 1.2 5.2 24 90
bent-blade-bells-that-shiver|-24 1800 0 2.2 6.2 24 102
bent-blade-bells-slow-doubles|-24 1300 .11 3.4 7.4 24 102
clock-room-learned-by-evening|-27 370 1.7 8 12 24 108
clock-room-house-asleep|-27 590 .015 6.3 10 24 108
clock-room-question-answer|-29 940 0 .91 4.9 24 108
clock-room-slow-argument|-25 1000 0 6.6 11 24 90
clock-room-parlour-keys|-27 960 0 0 2.7 24 90
clock-room-key-and-answer|-29 700 0 1.8 5.8 24 108
clock-room-tube-bells|-28 2300 0 .49 4.5 24 108
clock-room-noon-from-the-hill|-28 560 .18 6.9 11 24 108
clock-room-rubbed-drone|-30 490 2.4 8 12 24 108
clock-room-iron-under-floor|-24 320 2 5.4 9.4 24 108
clock-room-cup-plucks|-27 2400 0 0 2.5 24 108
clock-room-felt-cups|-28 590 0 0 2.4 24 108
clock-room-coil-bass|-32 90 .02 .19 4.2 24 108
clock-room-long-case-low|-30 580 0 .28 4.3 24 108
clock-room-splayed-arpeggio|-25 1600 0 .5 4.5 24 108
clock-room-passed-upstairs|-25 750 .025 2 6 24 108
clock-room-tick-texture|-24 2500 0 8 12 24 108
clock-room-winding-itself-out|-32 930 0 8 12 24 108
clock-room-breathing-voices|-28 850 3.5 1.3 5.3 36 108
clock-room-glass-morning|-24 2700 1.9 7.3 11 36 108
ridge-lines-night-carriage|-22 1900 .66 5 9 24 108
ridge-lines-two-lines-crossing|-23 1200 .48 6.5 10 24 108
ridge-lines-felt-attic|-26 570 0 .3 4.3 24 108
ridge-lines-slate-roofs|-26 1100 .005 3.6 7.6 24 108
ridge-lines-cliff-edge|-26 1700 .47 1.6 5.6 24 108
ridge-lines-low-sun-reed|-24 930 .045 2.4 6.4 24 108
ridge-lines-dune-crest|-30 170 0 .42 4.4 24 108
ridge-lines-gravel-slope|-29 120 0 .29 4.3 24 108
ridge-lines-bell-tower-steps|-25 2000 0 0 1.6 24 108
ridge-lines-pine-needles|-24 1700 0 0 1.1 24 108
ridge-lines-pine-section|-24 1300 1.1 1.2 5.2 24 108
ridge-lines-resin-quartet|-24 1800 .065 .4 4.4 24 108
ridge-lines-ridge-singers|-24 890 .55 4.2 8.2 24 108
ridge-lines-answering-valley|-24 1400 1.1 3.2 7.2 24 108
ridge-lines-still-chapel|-24 860 .01 2.4 6.4 24 108
ridge-lines-still-towers|-24 610 .01 1.7 5.7 24 108
ridge-lines-haze-valley|-26 310 1.5 8 12 24 108
ridge-lines-stone-wind|-24 1300 .89 3 7 24 108
ridge-lines-winter-morning|-26 2500 0 .22 4.2 24 108
ridge-lines-ice-bells-backwards|-28 1300 0 6.8 11 24 108
night-drum-fingertips-at-dusk|-26 500 .78 2.6 6.6 24 108
night-drum-many-thumbs|-25 360 1.7 1.9 5.9 24 108
night-drum-spoken-low|-29 150 0 0 2.4 24 108
night-drum-asks-a-question|-29 120 0 1.1 5.1 24 108
night-drum-moan-in-the-cave|-26 1400 1.3 2 6 24 108
night-drum-ring-round-the-rim|-24 730 3.1 6.2 10 24 108
night-drum-hum-at-the-door|-25 520 1 3.6 7.6 24 108
night-drum-trembling-breath|-25 310 .76 6.4 10 48 108
night-drum-kettles-on-the-hill|-26 1600 0 1.2 5.2 24 108
night-drum-velvet-kettles|-25 440 0 3.8 7.8 24 108
night-drum-bare-hands|-29 1300 0 0 .4 24 108
night-drum-pots-on-a-string|-27 510 0 0 1.9 24 108
night-drum-two-skins-in-fifths|-26 560 .29 6 10 24 108
night-drum-answer-from-below|-26 480 0 .91 4.9 24 108
night-drum-thunder-under-ground|-27 150 .3 4.7 8.7 24 108
night-drum-first-storm|-28 130 0 7.4 11 24 108
night-drum-gut-on-the-skin|-27 190 .64 2.4 6.4 24 108
night-drum-wind-in-the-threads|-25 1400 1 1.4 5.4 24 108
night-drum-tight-as-a-string|-24 2200 0 0 1.6 24 108
night-drum-flicked-tubes|-28 1300 0 0 2.4 24 108
returning-wave-bright-to-haze|-28 810 .015 1.5 5.5 24 108
returning-wave-haze-over-a-bay|-25 230 .3 4.8 8.8 30 108
returning-wave-window-glass|-24 1800 0 .55 4.6 24 108
returning-wave-hollow-glass|-24 1300 .005 .92 4.9 24 108
returning-wave-organ-that-breathes|-27 360 .095 2.8 6.8 24 108
returning-wave-quick-bowl|-27 950 .02 .65 4.6 24 108
returning-wave-small-ring|-27 2000 0 2.8 6.8 24 108
returning-wave-round-and-round|-26 2300 0 2.1 6.1 24 108
returning-wave-through-the-wall|-30 85 .01 .33 4.3 24 108
returning-wave-hollow-tunnel|-29 180 .01 .31 4.3 24 108
returning-wave-frozen-twelfth|-24 940 .53 3.6 7.6 24 108
returning-wave-held-octave|-24 1600 .21 3.5 7.5 24 72
returning-wave-flicker-pluck|-26 1700 0 .62 4.6 24 108
returning-wave-fast-strings|-25 790 .005 .97 5 24 108
returning-wave-two-throws|-26 940 .29 2 6 24 108
returning-wave-breath-choir|-25 1700 .24 6.9 11 24 108
returning-wave-one-minute-out|-28 160 .98 7 11 24 108
returning-wave-sinking-tide|-24 1000 .31 8 12 24 108
returning-wave-shared-clock|-27 1400 .01 .92 4.9 24 108
returning-wave-signals-at-sea|-23 1700 .01 1.1 5.1 24 108
climbing-gong-before-sunrise|-22 1300 0 5 9 24 102
climbing-gong-sixths-daylight|-25 1500 1.7 5.7 9.7 24 108
climbing-gong-plate-keys-room|-27 360 .005 4.9 8.9 24 108
climbing-gong-sixths-keys|-27 350 0 0 2.3 24 108
climbing-gong-bow-on-fifths|-25 580 .21 2.4 6.4 24 108
climbing-gong-bow-in-the-cellar|-23 780 .18 6.3 10 24 108
climbing-gong-temple-of-fifths|-25 1100 0 4.7 8.7 24 108
climbing-gong-temple-far-shore|-27 300 .43 8 12 24 108
climbing-gong-hand-on-the-metal|-27 350 0 0 1.5 24 108
climbing-gong-wood-and-echo|-27 980 0 0 2.1 24 108
climbing-gong-silver-window|-26 3000 0 2.4 6.4 24 108
climbing-gong-silver-wakes-late|-25 2000 0 6.6 11 24 108
climbing-gong-earth-below|-26 85 .015 2.7 6.7 24 108
climbing-gong-buried-plate|-27 170 .005 0 3.6 24 108
climbing-gong-brush-on-fifths|-24 1400 .13 3.3 7.3 24 108
climbing-gong-brushed-silver-fog|-24 2200 .06 3.6 7.6 24 102
climbing-gong-rolling-wall-of-plates|-21 2100 .91 3.1 7.1 24 108
climbing-gong-fifths-in-waves|-24 790 .85 6.2 10 24 108
climbing-gong-velvet-plate|-27 830 0 2.1 6.1 24 108
climbing-gong-felt-bells-strings|-29 830 0 .7 4.7 24 108
rose-window-twelve-in-the-nave|-27 330 1.1 5.6 9.6 30 108
rose-window-six-from-the-rim|-27 880 3.1 8 12 24 108
rose-window-reed-by-the-wall|-26 1400 .52 .29 4.3 24 108
rose-window-low-reed-echo|-26 510 .01 1.2 5.2 24 108
rose-window-flute-of-three|-24 380 .1 .86 4.9 24 108
rose-window-flutes-turning-round|-26 380 .59 5.6 9.6 24 108
rose-window-glass-in-the-hall|-25 1400 0 0 1.8 24 108
rose-window-glass-wood-echo|-28 690 0 0 3.3 24 108
rose-window-golden-chimes|-25 1300 0 2.7 6.7 24 108
rose-window-golden-gong-tape|-27 640 0 2.2 6.2 24 108
rose-window-bass-folded|-30 210 .005 .13 4.1 24 108
rose-window-bass-held-odd|-28 260 .085 .71 4.7 24 108
rose-window-keys-late-window|-25 1700 0 2.1 6.1 24 108
rose-window-keys-noon|-25 690 0 .22 4.2 24 108
rose-window-drone-in-stone|-25 620 1 8 12 30 108
rose-window-drone-passing-light|-25 970 .015 1.9 5.9 24 108
rose-window-choir-whirling|-24 730 .86 2.8 6.8 24 108
rose-window-choir-closed-mouths|-27 570 1.3 2.2 6.2 24 108
rose-window-lace-of-dust|-25 3300 3 2.3 6.3 24 108
rose-window-lace-broken-panes|-26 1400 1.5 2.1 6.1 24 108
`,
  effect: `
plate-reverb|-22 280 1.8 -1
 Medium plate|-22 280 1.8 -1
 Small plate|-22 290 .64 0
 Long plate|-20 270 7.3 -1
 Tight room|-22 300 .3 0
 Dark plate|-22 260 2.1 -1
 Bright plate|-23 280 1.3 0
 Faint sheen|-21 290 2.1 0
 Endless wash|-18 270 8 -4
 Distant haze|-18 260 4.8 -3
 Full wet send|-18 270 1.4 0
fdn-reverb|-19 280 2.2 -3
 Room|-20 280 .41 -1
 Hall|-21 290 1.5 -1
 Breathing|-22 290 3.9 0
 Short ambience|-20 310 .17 0
 Thin veil|-20 290 .82 0
 Bright air|-19 280 1.3 -2
 Dark cave|-21 300 2.4 -1
 Small bright tank|-20 310 2.9 -1
 Open valley|-21 280 4.7 -1
 Late arrival|-21 290 2.6 -1
 Slow swell|-21 280 5.8 -2
 Pulsing gate|-22 280 .63 -1
 Endless tail|-21 270 8 -4
 Full wet send|-22 300 5 -4
stereo-widener|-20 290 .01 0
 Mono|-18 330 .01 1
 Normal|-20 290 .01 0
 Wide|-22 240 .035 -1
 Ultra wide|-20 380 .04 6
 Narrow|-19 320 .01 1
 Gently wide|-21 260 .01 -1
hall-reverb|-21 280 .79 0
 Room|-20 290 .32 0
 Hall|-21 280 .87 0
 Cathedral|-19 290 2.8 -1
 Tight chamber|-20 290 .19 0
 Faint halo|-20 290 .49 0
 Dark hall|-20 290 1.1 0
 Bright hall|-20 300 .8 -1
 Warm undertow|-20 260 2.8 0
 Airy tail|-20 290 .69 0
 Vast nave|-19 280 4.1 -1
 Far away|-19 270 2.8 -2
 Full wet send|-19 290 2.6 -1
fet-limiter|-21 320 .01 1
 Safety|-21 320 .01 1
 Drive|-23 340 .01 1
 Squash|-26 340 .01 1
 Light touch|-22 330 .01 1
 Gentle lift|-20 340 .01 1
 Lower ceiling|-24 320 .01 1
 Flattened|-24 340 .01 1
 Tucked under|-27 340 .01 1
ducker|-20 290 .01 0
 Breathwork voice|-20 290 .01 0
 Gentle|-20 290 .01 0
 Hard|-20 290 .01 0
gate|-20 290 .01 0
 Voice, gentle|-20 290 .01 0
 Voice, firm|-20 290 .01 0
 Noisy room|-20 290 .01 0
 Hard gate|-20 290 .01 0
de-hum|-20 300 .015 0
 Hum, 60 Hz|-20 300 .015 0
 Hum, 50 Hz|-20 300 .025 0
 Buzz, 60 Hz|-20 300 .08 0
 Buzz, 50 Hz|-20 300 .1 0
de-click|-20 290 .01 0
 Mouth clicks|-20 290 .01 0
 Gentle|-20 290 .01 0
 Thorough|-20 290 .01 0
de-plosive|-20 290 .01 0
 Pops|-20 290 .01 0
 Gentle|-20 290 .01 0
 Close microphone|-20 320 .01 1
de-noise|-20 300 .01 0
 Voice, gentle|-20 300 .01 0
 Voice, firm|-20 310 .01 1
 Fan or air conditioning|-20 300 .01 1
 Hiss|-20 300 .01 1
de-reverb|-23 270 .01 1
 Small room|-23 270 .01 1
 Light touch|-23 270 .01 2
 Echoey room|-25 250 .005 3
 Large hall|-25 240 .005 3
de-ess|-20 290 .01 -1
 Voice|-20 290 .01 -1
 Deep voice|-20 290 .01 -1
 Bright voice|-20 290 .01 0
 Firm|-20 270 .01 -2
spectral-drifter|-23 280 .23 0
 Bloom|-23 280 .23 0
 Shimmer|-21 290 .25 0
 Winter drift|-22 280 .2 -1
 Scatter|-22 280 .23 -1
 Octave halo|-21 290 .28 0
 Sub octave|-22 280 .15 0
 Fifth above|-21 290 .25 0
 Organ stack|-22 300 .29 -1
 Octaves both ways|-23 300 .31 0
 Detune cloud|-23 290 .21 -1
 Reversed smear|-23 280 .21 -1
 Rising glide|-23 300 .25 0
 Slow climb|-23 280 .25 0
 Splintered|-22 290 .26 -1
ether-reverb|-21 330 .92 1
 Ether|-21 330 .92 1
 Room|-22 290 .44 0
 Cathedral|-14 230 6.7 0
 Frozen|-14 240 8 3
 Small booth|-22 320 .25 0
 Faint air|-21 310 .41 0
 Bright chamber|-22 280 .59 1
 Dark hall|-19 260 1.4 -1
 Slap room|-21 310 .58 0
 Late hall|-20 260 2.1 0
 Shining tail|-18 250 4.4 1
 Dark infinite|-17 200 6.4 -4
 Distant|-18 320 .85 1
 Soft freeze|-21 180 8 -21
ambient-comp|-22 280 .01 0
 Level|-22 280 .01 0
 Glue|-20 290 .01 0
 Hold swells|-21 290 .01 0
 Lift|-21 260 .01 -1
 Keys|-22 280 .01 0
 Mic|-24 280 .01 0
 Drone bed|-19 230 .005 -2
 Slow fader|-19 280 .01 0
 Dense pad|-23 210 .005 -3
 Pluck tamer|-22 300 .01 1
 Pump|-20 250 .005 0
 Long sustain|-20 200 .005 -3
 Peak stop|-19 290 .01 0
 Raise the quiet|-18 230 .005 -2
 Ride the mids|-23 220 .005 -2
 Sit back|-23 270 .01 0
ambient-eq|-20 290 .01 0
 Open|-20 290 .01 0
 Layer|-22 360 .01 2
 Drone|-21 280 .01 0
 Texture|-22 420 .01 3
 Keys|-20 300 .01 1
 Voice|-22 350 .01 3
 Master|-20 290 .01 0
 Shaded|-20 260 .01 -5
 Warm|-18 230 .01 -5
 Bright|-20 400 .01 5
 Thin|-23 470 .01 1
 Deep|-16 150 .01 -5
 Distant|-21 320 .01 -7
 Muffled|-19 220 .01 -21
 Hollow|-20 230 .01 2
 Forward|-19 350 .01 -1
ambient-limiter|-20 290 .01 0
 Master|-20 290 .01 0
 Loud|-15 290 .01 0
 Streaming|-20 290 .01 0
 Slow tide|-20 290 .01 0
 Wall only|-20 290 .01 0
 Margin|-20 290 .01 0
 Pinned|-21 320 .01 1
 Late night|-20 310 .01 0
 Pull back|-23 290 .01 0
 Breathing|-18 330 .01 1
 Full level|-13 290 .01 0
 Full and dense|-11 310 .01 1
analog-delay|-21 290 1.7 -1
 Dark echo|-21 290 1.7 -1
 Chorused|-20 290 1.2 -1
 Seasick|-21 270 .63 -2
 Murky|-21 290 6.2 -2
 Slapback|-21 280 .19 0
 Octave hop|-21 300 1.9 -1
 Fifth hop|-20 300 2.5 -2
 Falling tape|-20 280 4 -2
 Runaway|-18 350 8 -6
 Faint halo|-20 290 .59 0
 Clean echo|-20 300 .84 0
 Doubler|-20 270 .05 -2
 Slow drift|-20 290 3.8 -2
 Noisy clock|-21 290 4.8 -1
 Slow lurch|-19 290 2.5 -2
 Fluttering|-20 280 1.2 -1
analog-drive|-18 270 .01 -2
 Warm glue|-19 240 .01 -4
 Tape weight|-19 230 .025 -8
 Console|-20 410 .01 4
 Iron lows|-19 340 .01 -1
 Triode glow|-20 350 .055 2
 Bite|-19 420 .04 3
 Crushed|-19 340 .015 -4
 Dark fuzz|-19 330 .09 -6
 Parallel grit|-21 450 .01 4
 First hint|-19 260 .01 -2
 Low warmth|-20 250 .01 -5
 Sheen|-20 670 .025 8
 Worn tape|-20 300 .04 -4
 Iron melt|-21 420 .015 1
 Torn cone|-20 490 .04 5
 Hot channel|-19 340 .01 1
around|-23 280 .025 -1
 Slow circle|-23 280 .025 -1
 Barely moving|-22 280 .01 -1
 Gentle sway|-23 280 .025 -1
 Wide pendulum|-23 280 .02 0
 Slow eight|-23 280 .02 -1
 Slow wander|-23 280 .025 -1
 Drone drift|-23 290 .03 0
 Dark swing|-23 270 .03 -1
 Passing by|-26 280 .01 0
 Far side fades|-25 260 .01 -1
 Ear to ear|-23 300 .01 1
 Fast spin|-22 290 .01 0
 Plain pan|-23 290 .01 0
 Mostly room|-21 290 .035 0
 Half stays put|-22 280 .01 0
 Dizzy|-24 280 .035 -1
auto-filter|-20 250 .01 -23
 Init|-20 250 .01 -23
 Low-pass gate|-19 220 .01 -38
 Touch wah|-26 310 .01 -2
 Dub sweep|-19 290 .02 -17
 Squelch|-19 320 .01 -16
 Stepped|-26 310 .01 0
 Rumble cut|-20 330 .01 0
 Phone line|-25 420 .01 -7
 Slow notch|-21 290 .01 0
 Resonant peak|-19 410 .01 8
 Screaming|-22 260 .04 -25
 Tremolo filter|-21 260 .01 1
 Glacial low-pass|-20 310 .01 -18
 Falling high-pass|-19 420 .01 0
 Soft bloom|-25 190 .01 -38
 Loud goes dark|-20 260 .01 -4
band-pulse|-22 260 .01 1
 Eight a second|-22 260 .01 1
 Six a second|-22 270 .01 2
 Ten a second|-22 260 .01 1
 Four a second|-21 280 .01 1
 Three a second|-23 270 .005 3
 One up, one down|-22 280 .01 2
 Slow low pulse|-22 330 .01 2
 One a second|-22 250 .01 2
 Seventy a minute|-26 380 .01 5
 Fourteen a second|-22 270 .01 1
 Sixteen mid band|-21 270 .01 1
 Sixteen, thin|-22 240 .01 1
 Twenty up high|-21 260 .01 1
 Forty, smooth|-22 280 .005 2
 Forty ticks|-22 220 .01 1
 Side to side|-22 270 .01 1
 Side flutter|-22 270 .01 1
 Five, left first|-22 260 .01 2
 Hard chop|-22 280 0 2
 Short dips|-21 290 0 0
 Three high ticks|-22 220 .01 -1
 Narrow flutter|-21 270 .01 1
 Four down low|-23 310 .01 2
 Eight up high|-21 260 .01 1
bloom-reverb|-22 330 2.9 -1
 Bloom|-22 330 2.9 -1
 Rising fifths|-22 290 4.4 -2
 Winter drift|-21 270 7 -2
 Octave halo|-22 300 2.8 -2
 Scatter|-22 290 4.5 -3
 Long dark|-24 260 8 -3
 Still room|-21 290 .96 0
 Falling fifths|-21 290 3.7 -3
 Glass scatter|-22 260 2.2 -2
 Tail alone|-22 370 7.5 -13
 Narrow cellar|-19 330 1.2 0
 Wide summer|-20 390 3.8 4
 Faint glow|-20 290 1.1 0
 Endless rise|-22 420 8 -5
 Quick sparkle|-22 280 .62 -1
 Smooth climb|-20 330 4.6 -3
bowls|-21 300 4.2 0
 Bowl table|-21 300 4.2 0
 Faint halo|-20 290 1.9 0
 Bowls alone|-22 380 7.7 -12
 Low fifths|-21 290 8 -1
 Ten bright bowls|-21 320 1.7 0
 Every attack|-20 330 1.4 0
 Long ring|-21 320 8 -1
 Minor table|-21 290 5.1 -1
 Whole tone glass|-21 320 2.8 0
 Five dark bowls|-22 280 5.3 -1
 Pelog gongs|-21 290 7.7 -1
 Fast beating|-22 290 3.6 0
 Still bowls|-21 310 6.6 -1
 Short chime|-21 310 .38 -1
 Centre three|-22 290 7.6 0
 Wide and slow|-21 290 8 -1
breath|-22 270 .01 -1
 Calm breath|-22 270 .01 -1
 Box breathing|-20 290 .01 0
 Long held breath|-20 290 .025 0
 Long slow sigh|-21 300 .065 2
 Short of breath|-22 310 .02 1
 Asleep|-23 270 .01 0
 Tide|-21 290 .02 0
 Barely there|-21 290 .01 0
 Only the air|-19 500 .13 9
 Opening wide|-21 290 .01 0
 Dark lungs|-21 240 .01 -3
 Gasp|-20 320 .025 2
 Panting|-23 350 .13 4
 Held then let go|-21 280 .005 0
 Straight lines|-21 270 0 -1
 Deep water|-20 300 .075 1
buzzing-bridge|-20 320 .01 1
 Open bridge|-20 320 .01 1
 Harp on a bridge|-20 300 .01 0
 Balafon skin|-19 370 .01 6
 Three shells|-20 390 .01 6
 Paper edge|-20 290 .01 0
 Sine into strings|-19 350 .01 3
 Flat bridge|-19 340 .01 0
 Long climb|-19 370 .01 4
 Drone strings|-19 340 .03 2
 Bridge next door|-20 300 .25 0
 Bridge in one place|-20 340 .01 0
 Tight skin|-19 430 .01 7
 Great gourd|-19 340 .01 0
 Every note a skin|-20 340 .01 3
 Shaken beads|-19 620 .01 9
 Loose caps|-20 510 .01 9
 Knock on wood|-20 350 .01 4
 Seeds in the next room|-20 340 .075 4
 Lyre leather|-19 300 .01 0
 Hard strap|-20 310 .01 2
 Soft strap|-19 290 .01 -1
 Paper on strings|-20 390 .01 6
 Comb and paper|-19 460 .01 9
 Moth wings|-20 360 .01 3
canon|-20 260 4.5 -2
 Round of three|-20 260 4.5 -2
 Crab canon|-21 280 3.6 -1
 Mirror answer|-20 290 1.2 -1
 Faint answer|-20 290 .91 0
 Slow procession|-21 270 7.6 -2
 Endless round|-19 220 8 -3
 Long memory|-21 250 8 -2
 Octave shadow|-20 230 .45 -1
 Octaves apart|-20 300 1.5 -1
 Wide choir|-20 270 .53 -1
 Canon at the fifth|-21 280 4.5 -1
 Triad from one line|-20 320 .77 -1
 Rising stair|-19 320 6.6 -2
 Sinking stair|-19 250 8 -3
 Dark canon|-21 180 8 -6
 Backwards choir|-21 260 8 -1
cascade|-21 350 2.2 3
 Octave stack|-21 350 2.2 3
 Glass rain|-21 390 1.1 4
 Slow tiles|-22 350 7 4
 Restruck|-21 270 .92 0
 Long drone|-20 270 8 -3
 Rising steps|-22 300 1.9 -1
 Undertow|-22 270 3.3 -1
 Sparkle bed|-21 350 4.5 2
 Dropped marbles|-22 290 .57 -1
 Deep drone|-21 290 8 -3
 Drone of fifths|-20 300 5.3 -2
 Slow staircase|-22 300 4.8 1
 Phrase returns|-22 290 4.5 0
 Faint halo|-20 290 1.4 0
 Backwards stack|-21 410 3.3 5
 Only the echoes|-23 580 7.2 9
chorus|-23 270 .02 0
 Wide chorus|-23 270 .02 0
 Classic chorus|-23 280 .02 0
 Lush ensemble|-22 260 .035 -1
 Subtle widener|-23 310 .015 1
 Vibrato|-20 280 .015 0
 Guitar shimmer|-24 330 .03 1
 Deep sea|-24 340 .065 1
 Vocal thickener|-23 330 .03 0
 Metallic comb|-24 390 .04 3
 Slow drift|-23 290 .035 0
 Faint air|-22 290 .015 0
 Loose double|-23 300 .04 0
 Hollow swell|-23 330 .055 0
 Fast flutter|-24 320 .015 1
 Voices only|-20 290 .025 0
 Warped tape|-22 310 .07 0
common-tones|-22 250 1.6 0
 Common tones|-22 250 1.6 0
 Only what stays|-26 260 .56 -7
 Only what moves|-21 230 .015 -5
 Long hold|-21 250 3.8 0
 Drone finder|-21 240 2.3 -3
 Attacks forward|-21 280 .01 1
 Slow ear|-22 210 .74 -3
 Hanging notes|-21 270 4.8 0
 Loose match|-20 300 1.6 -1
 New notes ring|-20 330 4.7 -1
 Light touch|-21 270 .3 0
 New notes up|-20 350 .065 -2
 Fresh only|-22 490 .29 2
 Two seconds ago|-21 260 1.2 0
 Wide vibrato|-23 310 .86 -3
 Frozen ground|-21 240 7.7 -1
constellation|-20 270 7.2 -1
 Slowing spiral|-20 270 7.2 -1
 One far star|-21 280 7.8 -1
 Scattered seven|-20 280 4.9 -1
 Tight clusters|-21 300 4.2 -1
 Bent ladder|-20 270 7.6 -2
 Gathering in|-21 270 7 -1
 Full sky|-22 280 8 -2
 Faint points|-20 290 4.8 0
 Dark field|-21 270 8 -3
 Close flicker|-20 290 .45 -1
 Shimmer field|-21 270 6 -1
 Endless sky|-22 300 8 -1
 Wide pair|-20 280 2.8 -1
 Centre dust|-21 290 2.6 -1
 Bright rungs|-21 320 3.9 0
 Strange orbit|-21 310 4.5 -1
currents|-20 280 .01 -1
 Slow water|-20 280 .01 -1
 Gentle drift|-20 280 .01 0
 Wide tide|-20 270 .01 0
 Breaking waves|-21 280 .01 -1
 Ripples|-21 280 .01 0
 Shimmer on top|-20 280 .01 -1
 Deep swell|-19 280 .01 -2
 Glass notes|-21 280 .01 0
 Side to side|-20 280 .01 0
 Breathing|-21 270 .01 0
 Nearly still|-20 290 .01 0
 Glacier|-22 230 .01 -1
 Flutter|-20 280 .01 0
 One slow wheel|-21 270 .01 0
 Restless|-21 270 .01 0
 Undertow|-20 290 .01 -1
distance|-23 290 .6 -2
 A few steps back|-23 290 .6 -2
 Close mic|-22 290 .5 0
 Across the room|-22 260 .63 -2
 Next door|-21 290 .42 -8
 Back of the hall|-22 270 1.6 -2
 Far shore|-19 270 3.8 -8
 Slow tide|-22 290 1.4 -2
 Passing by|-22 310 .48 0
 Restless|-21 280 .4 -2
 Breathing|-22 300 .55 -1
 Through fog|-21 280 1.1 -9
 Stone stairwell|-21 310 2 0
 Open air|-22 290 .4 -1
 Wide and near|-22 300 .81 0
 Dark and narrow|-22 280 .71 -6
 Lost in the hall|-19 280 4.8 -5
ear-shift|-20 300 .01 0
 Six a second|-20 300 .01 0
 Slow turn|-21 290 .01 1
 One, wide band|-20 320 .01 0
 Two, low band|-21 270 .015 1
 Four, narrow|-21 270 .015 1
 Three, mid band|-21 290 .015 1
 Five, a little air|-22 310 .01 2
 Four in the air|-22 270 .01 2
 Eight, half air|-22 320 .01 2
 Slow wave on top|-22 240 .01 1
 Two, mostly air|-22 260 .01 2
 Ten in the air|-23 270 .015 2
 Slow wave|-23 330 .01 3
 Twelve on top|-21 250 .01 1
 Three in the bass|-23 330 .015 3
 Sixteen, half air|-22 290 .015 2
echo-memory|-21 270 8 -1
 Recalling|-21 270 8 -1
 Far back|-21 280 8 -1
 Flickers|-21 280 8 0
 Backwards|-21 280 7.8 -1
 Hazy past|-21 240 7.1 -3
 Plain echo|-21 290 1.8 0
 Gathering|-22 290 8 -1
 Minute ago|-21 280 8 -1
 No echo|-21 290 8 -1
 Faint recall|-20 290 8 0
 Dark trail|-19 270 8 -4
 Side to side|-20 280 2.2 0
 Swarm|-21 270 8 -2
 Late return|-21 270 8 -2
 Just now|-21 300 4 0
 Glimpses|-21 300 8 0
expanse|-19 300 5.4 -2
 Open space|-19 300 5.4 -2
 Bloom|-20 300 7.7 -1
 Small dark room|-19 290 .75 -2
 Event horizon|-20 310 8 -4
 Far echoes|-20 310 8 -1
 Seasick choir|-21 350 8 0
 Bright chamber|-20 310 1.2 0
 Hard echoes|-19 300 2 -1
 Narrow tunnel|-21 310 2.8 0
 Thin air|-21 310 1.8 1
 Low cathedral|-20 260 8 -3
 Fast flutter|-20 290 2.8 -1
 Faint air|-20 290 1 0
 Quick swell|-20 310 1.4 -1
 Wash alone|-20 300 8 -3
 Small box|-20 290 .27 -1
falling|-20 280 .33 0
 Falling leaves|-20 280 .33 0
 Slow sighs|-20 290 .085 -1
 Rain of falls|-21 280 .34 0
 Questions|-21 290 .24 0
 Wilting|-20 290 .11 0
 Octave below|-21 260 .23 0
 Fifth above|-20 320 .24 -1
 Sinking drone|-18 240 5 -5
 Stairs down|-20 210 .84 -2
 Rising mist|-20 300 2.2 -1
 Nearly dry|-20 290 .04 0
 Quick drops|-21 270 .095 0
 Up and down|-20 290 1 -1
 Dark snow|-21 270 3 -3
 Deep well|-20 200 2.8 -4
 Falls alone|-20 270 .33 -1
flanger|-23 300 .01 0
 Gentle sweep|-23 300 .01 0
 Classic jet|-23 300 .01 1
 Slow sweep|-24 320 .02 1
 Negative hollow|-21 300 .02 0
 Through-zero feel|-21 240 .01 -2
 Tremolo saw|-23 280 .015 0
 Stepped random|-23 350 .02 1
 Metal resonator|-25 280 .01 6
 Wide wash|-23 290 .025 0
 Square chop|-24 250 .01 1
 Faint air|-21 260 .01 -1
 Glacial drift|-23 370 .03 1
 Rising comb|-23 340 .02 1
 Standing comb|-22 290 .02 0
 Fast warble|-23 310 .015 0
 Deep dive|-20 350 .04 0
fog|-21 280 .25 -1
 Soft cloud|-21 280 .25 -1
 Thin veil|-20 300 .035 0
 Morning mist|-20 290 .13 -1
 Short blur|-20 290 .035 0
 Slow rise|-22 300 .84 -3
 No attack|-22 310 .51 -2
 Deep fog|-21 280 2.1 -4
 Rolling in|-21 280 1.8 -1
 Grain spray|-20 280 .72 0
 Dark bank|-21 260 .81 -16
 Bright haze|-20 300 .095 0
 Upper glow|-21 300 .46 0
 Behind glass|-24 440 .46 -3
 Wide drone|-21 280 .96 -3
 Mono smear|-20 280 .29 -1
 Pad softener|-22 310 .085 -2
freq-shifter|-21 270 .18 1
 Slow drift|-21 270 .18 1
 Barber pole|-17 260 .28 -2
 Falling spiral|-18 260 3.9 -3
 Bell metal|-19 500 .24 0
 Split sky|-19 280 1.3 -2
 Radio ring|-20 310 .045 0
 Seasick|-19 290 .06 0
 Still water|-20 360 .015 -1
 Moving beat|-20 300 .01 -1
 Rising echo|-19 300 4.6 -1
 Parting echo|-19 290 3.5 -1
 Detuned|-20 290 .01 0
 Low growl|-19 290 .035 0
 High chime|-19 600 .91 4
 Sunken bell|-20 170 .85 -2
 Fast warble|-20 290 .035 0
generations|-20 300 8 -3
 Into the room|-20 300 8 -3
 Slow dissolve|-21 290 8 -3
 Room tone hangs|-18 270 8 -5
 Quick to tones|-16 260 8 -7
 Large dark room|-20 230 8 -5
 Small bright room|-18 330 8 -2
 Faint afterimage|-20 290 8 -1
 Breath on tones|-17 1500 8 12
 One shared room|-19 290 8 -3
 Drifting apart|-17 270 8 -6
 Single return|-20 300 .67 -2
 Clean copies|-17 210 8 -3
 Worn copies|-19 340 8 0
 Half a second|-19 270 4 -2
 Long patience|-22 290 8 -3
 Tones alone|-15 240 8 -5
glimmer|-20 300 .01 0
 Light on water|-20 300 .01 0
 Faint sheen|-20 300 .01 0
 Slow weather|-19 330 .01 0
 Rising ripple|-20 300 .01 0
 Falling ripple|-19 290 .01 -1
 Rings outward|-20 320 .01 0
 Sudden glints|-20 280 .01 -1
 Glitter on top|-20 280 .01 -1
 Stirring lows|-20 310 .01 0
 Fast shimmer|-20 290 .01 0
 Wide twinkle|-20 290 .01 0
 Moving as one|-20 300 .01 0
 Broad swells|-20 300 .01 0
 Half shade|-20 290 .01 0
 Strobe rising|-21 270 .015 0
 Long tide|-21 220 .01 0
glints|-21 300 .52 0
 First light|-21 300 .52 0
 Faint dust|-20 300 .31 1
 Steady rain|-20 340 .63 2
 Glitter|-21 340 .38 4
 Slow stars|-21 310 1.5 1
 Fifths above|-21 320 .54 0
 Overtone spray|-21 370 .92 5
 Wide halo|-21 310 .46 0
 Only the sparks|-23 1300 .8 11
 Tight ticks|-21 300 .01 1
 Long trails|-21 300 2.3 0
 Flutter echo|-21 300 .45 1
 Soft blips|-21 300 .69 0
 Late answers|-21 320 1.8 1
 Overtone chimes|-21 330 2.1 2
 Thrown by touch|-21 340 .3 3
glitch|-20 260 .11 -1
 Gentle stumble|-20 260 .11 -1
 Skipping disc|-21 290 .01 -1
 Stuck|-21 290 .25 -2
 Backwards glances|-20 280 .36 -1
 Winding down|-21 230 .01 -1
 Bouncing|-22 300 .01 1
 Shards|-20 270 .2 0
 Rare slips|-21 280 .01 -1
 Octave ghosts|-22 290 .51 -1
 Barely broken|-21 300 .01 1
 Smears underneath|-23 250 .38 -1
 Phrase repeats|-20 270 1.5 -2
 All backwards|-20 260 .62 -2
 Flickering octaves|-21 330 .4 -2
 Buzzing stutter|-21 260 .13 0
 Total collapse|-20 270 .5 -1
grain-cloud|-20 270 2.7 -1
 Soft cloud|-20 270 2.7 -1
 Octave rain|-22 340 4.7 1
 Slow smear|-21 280 8 -1
 Choir of fifths|-20 370 6.3 3
 Low tide|-22 190 8 -1
 Glass shards|-21 380 3.2 5
 Backwards room|-19 290 4 -1
 Thin veil|-20 290 .36 0
 Detuned double|-20 320 .16 1
 Two octaves under|-21 220 4.9 -1
 Rising shimmer|-18 1300 8 14
 Sinking spiral|-19 210 8 -1
 Thick fog|-21 280 8 -1
 Stray memories|-22 300 2.2 0
 Long memory|-22 280 8 0
 Grain buzz|-20 310 .06 0
grain-delay|-20 400 1.4 3
 Crystals|-20 400 1.4 3
 Falling embers|-21 240 2.3 -1
 Rising fifths|-19 380 4.1 2
 Grain cloud|-20 280 2.9 -2
 Backwards shards|-20 300 1.7 -1
 Frozen haze|-18 280 8 -6
 Plain repeat|-21 300 1.5 0
 Sub shadow|-20 260 .095 -1
 Shimmer wash|-19 580 3.7 9
 Thick double|-20 280 .045 -1
 High glitter|-20 450 .98 8
 Pulsing repeat|-19 300 .99 -1
 Scattered pitches|-20 280 1.2 -1
 Faint glints|-20 330 1.1 1
 Dark slow smear|-21 270 8 -3
 Falling fourths|-20 250 3.7 -1
half-speed|-23 170 .45 1
 Half speed|-23 170 .45 1
 Slow chops|-20 130 .04 -2
 Smooth octave|-22 140 1.2 -1
 Fifth down bed|-21 240 .58 -1
 Two octaves|-21 230 .7 -1
 Long drag|-22 150 2 -1
 Blurred half|-21 140 .25 -3
 Under the mix|-20 270 .52 -1
 Short stutter|-21 140 .065 -1
 Fourth down drift|-21 240 .74 0
 Quarter speed|-24 130 1.7 -3
 Thin shadow|-22 300 .54 2
 Fourth below|-21 290 .04 0
 Muffled floor|-21 210 .96 -4
 Fifth down grains|-21 210 .025 0
 Tape slip|-20 210 .075 0
haze|-20 280 3 -2
 Glowing wall|-20 280 3 -2
 Faint warmth|-20 280 .58 0
 Wool blanket|-20 280 3.8 -2
 Bright glare|-20 400 2.5 3
 Octave glow|-20 360 3.7 0
 Endless wall|-19 300 8 -2
 Small room fuzz|-20 300 .39 -1
 Wall alone|-20 280 4.7 -7
 Slow bloom|-19 310 6.1 -5
 Feedback cloud|-20 310 3.1 -3
 Thin veil|-20 290 1.6 -1
 Low rumble|-20 280 6.3 -2
 Glass halo|-19 360 5.2 1
 Narrow beam|-20 280 1.4 -1
 Drone bed|-19 260 8 -5
 Bite and tail|-20 330 1.5 0
howl|-21 370 3 -1
 Room howl|-21 370 3 -1
 Faint sustain|-20 310 .57 0
 Slow bloom|-22 350 4.8 -1
 Low drone|-21 270 8 -2
 Bright wire|-21 430 2.2 5
 Takes over|-18 530 7.4 0
 In the gaps|-22 340 1.5 -1
 Wandering|-21 380 5.1 -1
 Flicker|-21 370 3.1 -1
 One pure tone|-21 400 7.8 -3
 Reed buzz|-22 330 2.5 1
 High whistle|-21 370 1.7 0
 Wide pair|-21 370 6.2 -2
 Long hang|-20 490 8 -2
 Ring, no howl|-21 340 3 -1
 Howl alone|-21 540 8 -5
imprint|-20 410 .01 6
 Open vowel|-20 410 .01 6
 Round vowel|-20 290 .015 1
 Thin vowel|-20 400 .02 8
 Hollow tube|-20 300 .015 0
 Bright bell|-20 1000 .015 13
 Dark box|-20 230 .015 -2
 Deeper colour|-19 320 .015 -4
 Evened out|-20 310 .015 4
 Small body|-20 700 .015 11
 Large body|-20 280 .02 -3
 Inside out|-20 290 .01 1
 All vowel|-20 1600 .02 15
 Thin glass|-20 1500 .015 15
 Faint vowel|-20 280 .01 -1
 Distant pipe|-20 710 .02 10
 Remembered notes|-18 370 .015 -10
late-vibrato|-20 290 .01 0
 Late vibrato|-20 290 .01 0
 Singer|-20 290 .01 0
 Slow bow|-20 290 .01 0
 Finger vibrato|-20 290 .01 0
 Barely there|-20 290 .01 0
 Long patience|-20 290 .01 0
 Wide drone|-20 300 .01 1
 Opens to chorus|-20 290 .01 0
 Wide shimmer|-20 290 .01 0
 Slow drift|-20 290 .01 0
 Tape wobble|-20 290 .01 0
 Bloom only|-20 290 .01 0
 Every touch|-20 290 .01 0
 Nervous|-20 290 .01 0
 Seasick|-20 290 .01 0
 Wide shake|-20 290 .01 0
lattice|-24 340 .12 2
 Thesis voicing|-24 340 .12 2
 Octaves|-25 280 .055 0
 Fifths up|-25 300 .07 0
 Diatonic thirds|-25 290 .025 0
 Seventh chord stack|-26 310 .035 0
 Crystal cascade|-24 320 1.4 1
 Sub octave|-25 240 .035 -1
 Minor mirror and drone|-25 430 .12 7
 Pentatonic harp|-25 310 1.3 0
 Just intonation triad|-26 300 .03 0
 Tuned double|-25 280 .04 0
 Sinking cascade|-21 280 1.5 0
 Whole tone haze|-21 300 3.3 0
 Two note drone|-22 300 .095 0
 Rough high splinters|-21 310 .31 1
 Quiet fifth halo|-21 290 .12 0
lift|-19 320 .01 1
 Quiet end up|-19 320 .01 1
 Just the ends|-20 290 .01 0
 Long tails|-20 320 .01 1
 Slow tide|-20 300 .01 0
 Air on top|-19 360 .01 2
 Warm floor|-19 300 .01 0
 Opens outward|-20 290 .01 0
 Half open|-19 310 .01 0
 Fill every gap|-20 310 .01 0
 Slightly closer|-19 310 .01 0
 Steady shine|-19 380 .01 4
 Real pauses only|-20 290 .01 0
 Only the tails|-25 510 .01 2
 Top alone|-25 600 .01 5
 Low breath|-24 330 .01 -2
 Quiet in front|-23 440 .01 2
low-bitrate|-20 260 .01 -5
 Behind glass|-20 270 .01 -2
 Underwater|-19 260 .11 -38
 Dial-up|-19 240 .01 -26
 Ghost|-19 1500 .015 15
 Smeared haze|-20 270 .025 0
 Bad connection|-20 240 .01 -7
 Stuck stream|-20 250 .01 -2
 Frozen stream|-14 150 8 -13
 Thin air|-18 1800 .98 16
 Few partials|-20 250 .02 -25
 Watery trace|-20 270 .015 -3
 Gritty attacks|-20 250 .01 -12
 Fizzing phases|-20 320 .01 0
 Dropouts|-20 290 .01 0
 Through a wall|-20 250 .01 -38
 Endless wash|-16 260 8 3
melt|-20 290 2.4 -1
 Slow melt|-20 290 2.4 -1
 Soft sag|-20 280 1.2 0
 Candle wax|-20 260 4.4 -2
 Evaporate|-21 300 1.9 1
 Into thin air|-22 320 2.1 1
 Still halo|-20 320 2 -1
 Drip by drip|-20 280 3.5 -1
 Rising drops|-21 300 2.4 0
 Deep pool|-21 260 8 -1
 Barely there|-20 290 1 0
 Sudden slump|-20 280 1.4 -2
 Wobbly wax|-20 290 2.9 -1
 Clean start|-20 270 3.8 -1
 Dark puddle|-20 260 3.9 -3
 Narrow thread|-20 300 1.1 0
 Tail alone|-20 290 3.5 -2
micro-looper|-20 280 8 -1
 Soft bed|-20 280 8 -1
 Half speed|-21 260 8 0
 Lo-fi quarter|-20 280 8 -1
 Reverse bed|-21 300 8 0
 Stutter held|-18 190 8 -5
 Octave up|-21 320 3.4 0
 Drifting|-21 290 8 -1
 Clean hold|-20 270 8 -1
 Faint bed|-20 290 4.5 0
 Underwater|-21 300 7.5 -2
 Frozen pad|-21 270 8 0
 Deep drone|-21 230 8 -2
 Slow reverse|-21 250 8 -1
 Fast reverse|-20 320 1.4 0
 Sampler grit|-19 240 7.5 -2
 Quick loop|-19 240 3 -1
murmuration|-20 280 .03 -1
 Evening flock|-20 280 .03 -1
 Two close by|-20 290 .015 -1
 Thick ensemble|-20 270 .035 -1
 Slow drift|-20 290 .035 -1
 Cloud far off|-20 290 .12 -3
 Wheeling|-20 250 .035 -1
 One bird|-20 290 .06 -1
 Barely there|-19 310 .015 -1
 Wide and dull|-20 290 .075 -2
 Seasick|-21 260 .075 -1
 Wet shimmer|-21 270 .025 -1
 Straight ahead|-20 310 .03 -1
 Slapback flock|-20 270 .11 0
 Comb by the ear|-20 260 .01 -2
 High and bright|-20 270 .05 -1
 Scattered room|-19 290 .16 -1
noise-floor|-20 520 8 6
 Tape floor|-20 520 8 6
 Old record|-20 320 8 1
 Empty room|-20 280 8 0
 Amp left on|-20 290 8 0
 Radio static|-20 390 8 6
 Breathing tape|-20 1900 8 15
 Riding hiss|-20 690 .32 8
 Close mic|-20 520 8 6
 Faint hiss|-20 300 .01 1
 Muffled hiss|-19 660 8 11
 Wall of hiss|-18 4000 8 17
 Mains hum|-20 270 8 0
 Gap crackle|-20 380 8 3
 Static notes|-19 450 .14 8
 Distant rumble|-20 200 8 -2
 Thin bright air|-20 1300 8 11
octaves|-18 310 .03 -1
 Organ|-18 340 .03 3
 Sub octave|-18 240 .03 -2
 Twelve string|-18 360 .03 -1
 Glass octaves|-19 540 .03 9
 Cathedral|-19 350 .03 4
 Deep|-19 190 .03 -3
 Swell pad|-22 600 .03 7
 Faint octave|-20 300 .025 0
 High voice alone|-20 520 .03 -5
 Bass alone|-22 150 .03 -22
 Slow halo|-19 380 .03 6
 Nasal reed|-20 620 .03 -5
 Whistling pipes|-20 680 .025 14
 Slow pedals|-19 260 .03 -1
 Hollow pair|-19 350 .03 -7
 Late bloom|-20 320 .03 1
orbits|-19 250 8 -2
 Slow phasing|-19 250 8 -2
 Two voices|-19 270 8 -1
 Out of step|-19 260 8 -2
 Wide weave|-19 270 8 -1
 Five moons|-21 290 8 0
 Long horizon|-23 290 8 0
 Short canon|-19 280 7.7 -1
 Glass cluster|-20 300 1.5 0
 Faint trace|-20 290 8 0
 Worn layers|-20 270 8 -3
 Loops alone|-19 270 8 -1
 Never fades|-20 270 8 -1
 Pulse pair|-17 250 8 -3
 Middle pile|-18 270 8 -3
 Floating pair|-20 280 8 -1
 Dark tide|-21 270 8 -2
overtone-singer|-20 320 .01 0
 Overtone melody|-20 320 .01 0
 Whistle alone|-21 750 0 -38
 Thin drone|-25 600 .01 -5
 Vowel colour|-18 310 .01 -2
 Slow wander|-19 330 .03 -1
 Two voices|-22 390 .035 -1
 Bugle call|-20 320 .02 0
 High whistle|-22 390 .01 8
 Low chant|-19 280 .065 -1
 One held note|-20 330 .07 0
 Running scale|-22 380 .015 -1
 Falling steps|-22 330 .02 0
 Bird calls|-22 370 .01 6
 Faint melody|-20 300 .01 0
 Glass harmonics|-25 1100 0 -22
 Wide slow drift|-20 360 .015 -1
pad-follower|-22 310 2 -1
 String pad|-22 310 2 -1
 Slow swell|-23 290 2.8 0
 Lingering|-21 310 7.6 -1
 Octave halo|-22 330 2.3 -1
 Low section|-21 280 2.2 0
 Doubler|-21 310 .41 -1
 Glassy|-21 360 1.3 -1
 Barely there|-20 290 1.7 0
 Pad alone|-23 400 3.4 -25
 Dark cellos|-23 290 3.6 -1
 Still pipes|-21 320 .83 -2
 Restless|-22 350 3.2 -2
 Late tide|-22 300 7 0
 Catch all|-21 350 5.2 -2
 High mist|-21 300 2.8 0
 Felted pad|-22 290 5.1 -1
patina|-20 280 .01 0
 Quarter inch reel|-20 280 .01 0
 New tape|-20 320 .01 3
 Worn cassette|-20 290 .01 0
 Dusty record|-20 290 1.8 0
 Shortwave|-21 330 2.9 -2
 Early sampler|-20 310 .01 0
 Hot valve|-16 380 .045 2
 Falling apart|-20 280 .01 -5
 Reel pushed hard|-20 310 .04 0
 Scratched record|-20 300 3.3 0
 Kitchen radio|-21 460 .01 -3
 Distant station|-22 380 3.4 2
 Eight bit|-20 310 .01 1
 Muffled sampler|-20 250 .01 -10
 Valve bloom|-20 300 .01 0
 Valve fuzz|-22 570 .03 7
phaser|-23 310 .015 1
 Warm six-stage|-23 310 .015 1
 Classic four-stage|-23 270 .01 2
 Deep eight-stage|-22 320 .015 2
 Slow swirl|-22 240 .01 0
 Fast throb|-22 200 .01 -1
 Twelve stage cloud|-23 320 .02 1
 Negative notch|-21 290 .03 -1
 Random steps|-23 270 .01 1
 Saw riser|-24 360 .01 3
 Bass safe|-20 210 .01 -3
 Faint shade|-21 280 .01 0
 Glacial sweep|-24 390 .025 1
 Endless fall|-22 230 .01 -1
 Two-tone flip|-22 240 .01 -1
 Still formant|-21 320 .015 -1
 Stereo scatter|-20 310 .015 2
pitch-shifter|-20 420 .21 -1
 Octave up|-20 400 .065 -2
 Octave down|-20 210 .06 -2
 Fifth above|-20 330 .035 -1
 Octaves both|-20 350 .21 -1
 Pad fifth|-19 360 .21 -1
 Pad below|-21 220 .21 -2
 Doubler|-18 280 .03 0
 Rising steps|-19 470 1.7 6
 Shimmer|-20 390 .17 0
 Broken choir|-20 300 .22 -2
 Slow cloud|-20 370 .8 -1
 Metal grains|-21 430 .015 0
 Falling steps|-20 240 2.9 -2
 High sparks|-20 460 .64 7
 Faint air|-20 300 .2 0
 Two octaves|-21 170 .1 -4
prism|-20 300 .92 0
 Low to high|-20 300 .92 0
 High to low|-20 290 1.9 0
 Slow unfolding|-20 290 5.1 0
 One plain echo|-20 300 1.5 0
 Short chirp|-20 310 .09 0
 Scattered notes|-20 260 5.6 0
 Partial cloud|-20 280 8 0
 Middle first|-20 280 2.3 0
 Edges first|-20 290 2.3 0
 Faint trail|-20 280 .4 0
 Long fan|-19 260 8 -2
 Four colours|-20 290 2.5 0
 Darkening|-20 280 1.5 0
 Thinning out|-20 290 .92 1
 Short flutter|-20 270 .33 0
 Colours alone|-21 270 1.6 0
pulses|-21 230 .01 -5
 Slow drift|-21 230 .01 -5
 Soft throb|-21 360 .01 3
 Left then right|-22 320 .005 2
 Long tide|-20 310 .005 0
 Faint ripple|-21 270 .01 -1
 Dark glints|-21 220 .01 -4
 Comes and goes|-21 300 .01 1
 Canon of three|-23 270 .01 -1
 Wide weave|-22 200 .01 -6
 Closing in|-23 280 .01 -3
 Sparse signals|-22 240 .01 -1
 Marked fours|-21 210 .01 -4
 Bright sparks|-22 210 .01 -8
 Flutter|-21 280 .01 -1
 Loose stitches|-22 220 .01 -4
 Hard chop|-20 230 0 -1
radio|-24 980 8 12
 Night shortwave|-24 980 8 12
 Kitchen radio|-21 500 8 0
 Far station|-22 1500 8 16
 Off the dial|-20 970 8 7
 Sideband voices|-22 850 8 3
 Numbers|-19 1000 8 -3
 Storm coming|-19 1600 8 17
 Between stations|-15 2000 8 19
 Clean transistor|-19 310 .01 -2
 Hint of static|-21 350 8 3
 Ghost voices|-23 320 8 0
 Clear sideband|-21 420 8 -3
 Sour sideband|-19 720 8 -2
 Drifting dial|-21 300 8 1
 Crowded band|-17 1400 8 17
 Static wash|-18 1600 8 17
re-amp|-21 330 .11 -2
 Combo in a room|-21 330 .11 -2
 Bedside radio|-20 510 .065 -4
 Down the hall|-20 340 .62 -1
 Station platform|-25 570 .42 2
 Warm stack|-20 200 .055 -8
 Speaker on the edge|-19 320 .085 0
 Just the room|-21 240 .25 -2
 Pillow speaker|-20 490 .01 -10
 Just the valves|-20 270 .01 -1
 Clean and bright|-21 390 .07 6
 Dark and woolly|-20 160 .04 -22
 In the cupboard|-21 290 .07 -3
 Far end of the hall|-19 280 .7 -2
 Room underneath|-20 260 .27 -2
 Noisy valves|-22 330 1.2 1
 Stack flat out|-22 280 .055 1
reveal|-20 290 .01 0
 Reveal|-20 290 .01 0
 Gentle opening|-20 300 .01 0
 Air|-20 350 .01 4
 Warm body|-20 290 .01 -1
 Slow bloom|-20 290 .01 0
 Cling|-20 370 .01 5
 Overtones|-20 350 .01 3
 Broad lift|-20 300 .01 0
 Room forward|-20 360 .01 4
 Even glow|-20 390 .01 5
 Everything level|-19 760 .02 11
 Touch|-20 300 .01 1
 Breath|-20 370 .01 5
 Half lit|-20 380 .01 5
 Glass top|-20 360 .01 4
 Slow and deep|-20 310 .01 2
reverse-delay|-21 300 3.7 -1
 Backwards echo|-21 300 3.7 -1
 Slow swells|-22 290 8 -2
 Rising glass|-20 460 8 6
 Undertow|-21 250 8 -1
 Flicker|-20 300 1.3 0
 Long mirror|-23 310 8 -1
 Hard splices|-20 300 2 0
 Tight stutter|-20 290 .55 0
 Faint reflection|-20 290 3.2 0
 Backwards only|-21 300 2.5 -1
 Glass splinters|-20 500 2.8 8
 Descending steps|-21 250 2.6 -1
 Folding over|-20 380 8 -3
 Dark fog|-21 240 8 -4
 Thin and airy|-22 310 3.9 1
 Phrase and mirror|-21 290 5.8 0
ring|-20 340 .01 0
 Bell on the root|-20 340 .01 0
 Faint halo|-20 300 .01 0
 Pad shimmer|-20 390 .01 1
 Dark bell|-21 310 .01 -3
 Fifth halo|-20 310 .01 0
 Gong|-20 300 .01 -2
 Glass bells|-19 560 .01 4
 Slow pulse|-22 290 .01 0
 Side to side|-20 290 .01 0
 Flutter|-22 300 .01 0
 Under water|-21 290 .01 -8
 Wide drone|-20 300 .01 -1
 Ring alone|-20 480 .01 -1
 Tin box|-20 760 .01 4
 Metal voice|-24 450 .01 -3
 Frost|-19 600 .01 12
rotary|-19 260 .01 -2
 Chorale|-19 260 .01 -2
 Tremolo|-19 270 .01 -2
 Stopped horn|-18 320 .01 1
 Growl|-19 290 .015 0
 Across the room|-20 260 .01 -1
 Heavy rotors|-19 270 .01 -2
 Guitar swirl|-20 240 .01 -1
 Faint motion|-18 240 .01 -3
 Soft blend|-18 220 .01 -3
 Mono cabinet|-19 250 .01 -2
 Dark drum|-19 220 .01 -10
 Bright horn|-23 340 .01 4
 Far shimmer|-22 290 .01 2
 Close pulse|-19 260 .01 -2
 Slow burn|-18 280 .02 -1
 Parked growl|-19 340 .02 2
saturator|-14 300 .01 0
 Init|-14 300 .01 0
 Warm glue|-16 270 .01 -3
 On tape|-18 250 .01 -6
 Tube preamp|-17 380 .015 4
 Bass grit|-18 250 .03 -6
 Drum bus crunch|-19 360 .01 3
 Hard clip master|-18 290 .01 0
 Fuzz pedal|-20 1300 .045 13
 Wavefold lead|-18 630 .015 8
 Blown speaker|-19 510 .075 8
 Lo-fi|-20 260 .025 -10
 Parallel shine|-21 400 .01 5
 Soft tape warmth|-19 290 .01 0
 Folded glass|-21 380 .01 4
 Octave glow|-21 380 .03 4
 Sustain bed|-20 300 .015 -2
scale-filter|-22 330 .21 -6
 In a major key|-22 330 .21 -6
 Minor triad|-22 380 .67 -8
 Open fifths|-22 340 1.3 -8
 One note drone|-21 260 3.1 -4
 Lean to the key|-21 310 .045 -2
 Wide and gentle|-22 290 .1 -1
 Hairline chord|-22 320 .44 -6
 Long glass|-20 370 5.7 -9
 High bells|-21 460 1.8 -4
 Low chord only|-22 210 .3 -32
 Half and half|-21 330 1.1 -3
 Whole tone haze|-22 360 2.4 -1
 Between the keys|-22 270 .16 1
 Dark triad|-22 220 .84 -31
 Twelve tones|-22 340 .33 -8
 Slow harmonic minor|-20 330 7.3 -8
seasons|-21 350 .27 3
 Spring turning|-21 350 .27 3
 High summer|-21 260 1.2 -2
 Leaf fall|-18 230 .33 -9
 Deep winter|-20 430 1.6 4
 Slow year|-19 250 .37 -5
 Quick year|-19 260 1.1 -3
 Thaw|-21 390 .58 4
 Long evening|-20 260 2.1 -3
 First frost|-19 310 1.2 -1
 Touch of sun|-20 280 .31 -1
 Frozen lake|-20 420 2.7 4
 Wide midsummer|-22 270 2.2 -3
 Dry leaves|-18 220 .01 -10
 Backward year|-21 250 .98 -3
 Bare branches|-19 440 .5 5
 Spring showers|-21 410 .24 4
shaped-reverb|-20 300 1.2 -1
 Reverse|-21 320 1.6 0
 Gated|-20 300 .34 0
 Bloom|-21 330 2.5 -1
 Falling|-21 320 1.4 1
 Breathing|-21 310 8 0
 Ghost|-21 320 3.2 -2
 Short halo|-19 310 .46 -1
 Long rise|-22 330 4.7 0
 Scattered|-20 310 5.4 0
 Gate steps|-22 330 2.1 1
 Slow tide|-21 320 8 0
 Ripples|-21 330 5.5 0
 Mono slap|-21 290 .16 -1
 Dark swell|-21 290 4.5 -3
 Sparkles|-21 330 1.7 1
 Late wall|-21 320 2.3 0
shimmer|-20 320 2.7 0
 Rising choir|-20 320 2.7 0
 Fifths|-20 330 3.3 0
 Organ loft|-19 340 4.5 -1
 Undertow|-19 240 3.6 -2
 Glass|-20 350 2.2 2
 Plain hall|-20 310 1.8 0
 Endless ascent|-20 350 4.5 2
 Faint glimmer|-20 290 1.4 0
 Sparkle room|-20 320 1 3
 Narrow fifth|-21 290 2.2 0
 Muffled choir|-20 320 2.6 -2
 Late answer|-20 330 2.9 0
 Rising tail alone|-21 500 4.8 5
 Still pipes|-20 320 4.1 -1
 Swaying hall|-20 300 2.1 0
 Low shadow|-20 320 .73 0
sift|-21 320 1.2 -1
 Soft hammers|-21 320 1.2 -1
 Tones only|-22 300 .02 -15
 Only the strikes|-27 260 .015 5
 Soft puffs|-22 240 .61 4
 Strikes forward|-21 270 .01 0
 Strike just after|-23 320 .055 1
 Late echoes|-21 300 1.3 2
 Pedal down|-19 300 2.9 0
 Long wash|-20 310 5.8 -3
 Wide air|-22 340 .17 3
 Hard split|-21 360 .25 2
 Breath and tone|-23 340 1.1 2
 Felt and air|-20 330 1.4 1
 A touch|-21 310 .75 -1
 Bowed entries|-20 310 2.6 -3
 Ghost puffs|-23 280 .25 1
silent-keys|-18 340 2.5 -5
 Minor seven held|-18 340 2.5 -5
 Triad under staccato|-18 380 1.8 -4
 Minor nine in noise|-19 360 2.2 -12
 Fifths out of clicks|-20 350 3.2 -8
 Open fifth and bass|-18 260 8 -10
 Wide major nine|-19 400 4.2 -6
 Short answer|-19 370 .31 -5
 Glass strings|-20 400 2 3
 Dark strings|-19 250 4.7 -5
 Keys alone|-19 270 3.7 -5
 Sharp ears|-19 310 5.2 -8
 Blunt ears|-19 330 1.5 -7
 Walk of four|-18 340 2.1 -7
 Quick walk of eight|-19 370 1.5 -8
 Slow blurred walk|-18 330 6.5 -8
 Two chords swaying|-19 380 .65 -7
 Six keys of my own|-19 350 3.6 -7
 Stacked octaves|-19 310 5.3 -9
 Fourths in the air|-18 390 4 -5
 Cluster haze|-19 350 5.3 -9
 Deep lydian|-19 270 6.1 -8
 One long string|-18 290 8 -8
 Strings without the dry|-19 340 3.6 -19
 Speech into a chord|-21 380 1 -6
sine-shadow|-19 310 1.5 -1
 Sine shadow|-19 310 1.5 -1
 Octave halo|-19 350 2.3 -1
 Glass redraw|-21 300 .8 -8
 One sine|-19 300 1.8 -1
 Chord outline|-22 340 5.4 -19
 Low shadow|-20 280 2.4 0
 Long linger|-19 300 8 -1
 Nearly dry|-20 290 1.9 0
 Fifth above|-19 340 1.9 -1
 Two octaves up|-19 390 2.8 5
 Wide glass|-20 300 .92 0
 Slow bloom|-20 290 4.4 0
 Sliding sines|-19 310 2.5 -1
 Tuned drone|-22 320 8 -26
 Noise to tones|-19 280 .39 -1
 Shadow alone|-23 340 4.1 -19
size|-20 240 .01 -1
 Larger|-20 240 .01 -1
 Smaller|-20 340 .01 2
 Giant|-20 270 .01 3
 Music box|-20 390 .01 2
 Breathing|-20 280 .01 0
 Slow tide|-20 240 .01 0
 Wide open|-20 270 .01 0
 A shade larger|-20 270 .01 0
 Octave below|-21 230 .01 1
 Octave above|-21 450 .01 1
 Fifth beside|-20 320 .01 -1
 Fourth under|-20 260 .01 0
 Second player|-20 290 .01 0
 Wobble|-20 290 .01 0
 Small and low|-21 290 .01 3
 Large and high|-21 830 .015 8
skipping-stone|-21 290 1.5 0
 Skipping stone|-21 290 1.5 0
 Soft pebble|-21 300 .81 0
 Slowing bounces|-20 280 3.3 -1
 Falling steps|-21 280 2.2 0
 Sinking away|-20 280 2.7 -1
 Ball on glass|-20 260 .63 -1
 Wide rings|-20 310 2.2 -1
 Thrown again|-20 280 8 -1
 Long way out|-21 290 8 -1
 Nearly dry|-20 290 1.1 0
 Even steps|-19 270 2 -1
 Two skips|-20 290 .36 0
 Deep water|-20 290 2.8 -1
 Endless descent|-21 270 8 -1
 Rain on the lake|-20 280 2.7 0
 Slow crossing|-21 290 8 -1
spectral-blur|-15 210 2 -1
 Hanging mist|-15 210 2 -1
 Clean sustain|-16 280 3.3 1
 Slow dissolve|-11 180 8 -5
 Glass halo|-19 770 1.7 9
 Dark water|-6 110 5.8 -18
 Whisper|-21 420 .04 2
 Endless|-10 180 8 -4
 Faint haze|-19 290 .12 0
 Softened attacks|-19 290 .025 0
 Diffuse room|-19 270 .75 -1
 Long clean hold|-17 290 6.8 0
 Band of fog|-21 380 5.7 1
 Sub bed|-13 140 7.8 -8
 High air|-20 1900 3.3 14
 Bright octave cloud|-17 2200 5.9 14
 Pad from anything|-17 610 4.1 8
spiral|-20 280 3.2 -1
 Slow ascent|-20 280 3.2 -1
 Slow descent|-20 270 3.8 -2
 Held still|-20 280 2.3 -1
 Rising hall|-20 260 8 -2
 Siren of light|-20 300 1.5 0
 Sinking fast|-21 270 1.9 -1
 Pure glide|-20 290 2.3 -1
 Faint lift|-20 290 .77 0
 Endless wash|-20 290 8 -1
 Deep below|-20 280 5.2 -2
 Glass stair|-20 290 1 0
 Small room rise|-20 270 .29 -1
 Mono column|-20 260 4.1 -1
 Wide drone bed|-20 230 8 -5
 Two falling|-21 290 1.5 -1
 On a send|-20 250 6.4 -6
spread|-20 300 .015 1
 Firm and airy|-20 300 .015 1
 Wide top|-20 330 .01 3
 Air only|-20 300 .01 1
 Open middle|-20 310 .02 0
 Wide pad|-21 330 .03 2
 Hazy edges|-20 330 .045 3
 Tight shimmer|-20 320 .01 2
 Wide ends|-20 290 .015 1
 Wide bass|-19 240 .035 -1
 Firm bass|-20 290 .01 0
 Everything wide|-21 290 .03 0
 Wide but safe|-20 290 .02 0
 Soft tilt|-20 300 .01 0
 Narrow top|-20 300 .02 0
 Narrow body|-20 310 .01 1
 To the middle|-20 290 .01 0
spring-reverb|-19 300 1 -1
 Two spring tank|-19 300 1 -1
 Surf drip|-18 420 1 0
 Dark amp spring|-20 270 .59 -1
 Long three spring|-19 290 2.2 -2
 Slack and strange|-18 350 1.9 -1
 Dub send|-19 380 1.5 -2
 Tank alone|-18 340 1.8 -4
 Hint of spring|-20 290 .44 0
 Overdriven tank|-19 370 .85 -1
 Underwater|-19 250 3.2 -4
 Late splash|-20 340 .76 1
 Single slack coil|-21 310 1.8 2
 Tight long tank|-19 310 3 -2
 Narrow warm tank|-20 290 .9 -1
 Quick twang|-19 350 .36 0
 Dark late coil|-20 320 2.6 -4
stereo-detune|-20 290 .025 0
 Classic|-20 290 .025 0
 Soft halo|-20 290 .03 0
 Doubled|-20 290 .055 -1
 Piano haze|-20 280 .035 -1
 Wider|-20 290 .035 0
 Spiral|-20 290 .5 -1
 Cloud|-20 290 .16 0
 Seasick|-20 280 .05 -1
 Thickener|-20 290 .03 0
 Faint width|-20 290 .025 0
 Top only|-20 280 .015 0
 Shadow|-21 280 .16 -3
 Late copy|-20 290 .09 0
 Drifting|-20 290 .045 0
 Melting|-20 310 .46 -2
 Wet only|-20 280 .035 -1
stops|-21 310 .025 -1
 Principal chorus|-21 310 .025 -1
 Pedal under|-21 270 .03 -1
 Octave above|-20 320 .025 0
 Open fifths|-21 300 .025 0
 Full organ|-22 420 .03 4
 Flute stops|-21 290 .02 0
 Slow bloom|-20 300 .025 0
 Only the pipes|-23 410 .035 -4
 Glass on top|-20 420 .025 8
 Nearly dry|-20 290 .01 0
 Old pipes|-21 330 .025 -1
 Breath first|-21 290 .025 -1
 Shutters closed|-20 290 .02 0
 Sub and silver|-21 390 .03 7
 Hollow fifths|-22 370 .03 -1
 Drone to organ|-22 290 .03 0
stretch|-20 240 4.1 -1
 Slow cloud|-20 240 4.1 -1
 Half time haze|-20 290 2.6 0
 Glass|-20 230 3.9 -2
 Distant memory|-19 210 8 -3
 Near shadow|-20 280 1.4 0
 Faint halo|-20 280 3.7 0
 Hundred times|-17 140 8 -13
 Dark drift|-20 240 3.9 -5
 Bright mist|-21 310 4.4 1
 Grainy trail|-20 310 3 0
 Catching up|-20 260 .44 0
 Narrow column|-21 260 4.1 0
 Cloud alone|-20 220 4.1 -2
 Pure and slow|-19 210 3.6 -3
 Jump cuts|-20 290 .08 0
 Long glass pad|-18 170 8 -9
sustainer|-19 310 3.6 -3
 Sustain pedal|-19 310 3.6 -3
 Slow strings|-22 310 6.1 -1
 Stacked harmony|-19 320 8 -4
 Frozen moment|-25 290 .01 0
 Glass organ|-20 340 8 -1
 Dark bed|-19 240 8 -6
 Quick catch|-19 310 1.2 -2
 Long glide|-19 320 6.5 -3
 Shimmer cloud|-22 360 8 1
 Endless drone|-21 300 8 -8
 Held sound alone|-22 320 3.3 -4
 Thin halo|-20 300 2.9 0
 Brief afterglow|-20 310 .4 -3
 Wavering choir|-21 300 5.3 -3
 High frost|-22 320 5.4 1
 Slow bloom layers|-21 270 8 -5
swarm-reverb|-21 310 3 0
 Cavern|-21 310 3 0
 Pattering|-21 290 .99 0
 Endless|-21 320 8 -1
 Bending|-21 310 5.1 0
 Intervals|-21 330 4.2 0
 Dark well|-21 280 6.8 -2
 Tight swarm|-21 290 .33 1
 Slow stretch|-20 330 7.9 -1
 Runaway|-20 300 8 -3
 Long scatter|-20 300 1.2 0
 Vast hollow|-21 320 8 -1
 Metal pipe|-20 290 .33 1
 Glinting|-21 340 6.1 1
 Mine shaft|-21 300 2.1 0
 Faint scatter|-20 300 .45 0
 Glass rain|-21 310 .16 2
swell|-27 360 .01 -4
 Bowed|-27 360 .01 -4
 Slow attack|-23 360 .01 -1
 Tide|-22 270 0 0
 Soft pick|-21 310 .01 -1
 Piano to pad|-36 360 .01 -3
 Shadow|-22 290 .01 0
 Loud notes only|-22 320 .01 -2
 Volume pedal|-25 380 .01 0
 Backwards|-29 350 .01 -10
 Ghost pick|-26 330 .01 -2
 Glacier|-24 280 .005 1
 First note only|-21 290 .005 1
 String section|-25 360 .01 -3
 Slow bow|-32 350 .01 -3
 Sunrise|-21 290 0 1
 Half bowed|-23 320 .01 -1
sympathetic|-21 330 .61 -1
 Piano pedal|-21 330 .61 -1
 Sitar drone|-19 330 2.1 -3
 Minor strings|-19 330 1.8 -3
 Open triad|-21 300 1.9 -1
 Glass harp|-21 270 3.4 -3
 Long ring|-22 320 3.4 -2
 Follow the tune|-19 370 1.2 -3
 Short halo|-20 330 .24 -1
 Strings alone|-21 390 4.7 -5
 Faint ring|-20 300 .42 -1
 Centre drone|-19 310 4 -2
 Minor wash|-20 340 5.3 -3
 Learn and hold|-20 340 4.1 -1
 Brief pluck|-21 310 .14 -2
 Hammered|-21 330 .49 -2
 Echo the tune|-20 350 .24 -2
tamer|-20 290 .01 0
 Even|-20 290 .01 0
 Gentle|-20 290 .01 0
 Harsh sample|-20 290 .01 0
 Bright tail|-20 290 .01 0
 Master|-20 290 .01 0
 Ringing tones|-20 290 .01 0
 Mud|-20 300 .01 0
 Broad and slow|-20 290 .01 0
 Mic|-20 290 .01 0
 Flatten|-21 290 .01 0
tape|-19 270 .01 -1
 Quarter inch|-19 270 .01 -1
 Mastering deck|-19 280 .01 0
 Cassette four-track|-19 260 .34 -3
 Worn thin|-20 260 .01 -5
 Hot glue|-20 270 .01 0
 Seasick|-19 260 .01 -3
 Old dictation|-19 280 1.2 -5
 Clean transfer|-20 290 .01 0
 Warm thump|-19 230 .01 -6
 Under a blanket|-19 240 .01 -10
 Needles pinned|-21 310 .02 0
 Drifting chorus|-19 250 .01 -2
 Flutter shimmer|-19 270 .01 -3
 Hiss and air|-19 710 1.3 8
 Crumbling oxide|-20 280 .01 -1
 Chewed cassette|-20 260 .97 -5
tape-echo|-21 310 1.5 0
 Warm repeats|-21 310 1.5 0
 Short and soft|-20 270 .48 0
 Three heads|-22 290 1.7 0
 Worn tape|-21 300 3.4 0
 Dub wash|-21 310 8 -1
 Runaway|-17 390 8 -7
 Single slap|-21 300 .1 0
 Wobbly double|-22 270 .045 0
 Clean and steady|-20 290 2.3 0
 Dotted bounce|-21 290 2.6 -1
 Long dark trail|-21 300 8 -1
 Thin and fading|-21 300 1 0
 Faint trace|-20 290 1.1 0
 Two head gallop|-21 310 2.4 0
 Hovering wash|-20 330 8 -2
 Tiny room cluster|-21 290 .44 0
tape-loop|-20 290 8 -2
 Slow fade|-20 290 8 -2
 Two decks|-22 310 8 0
 Long horizon|-24 290 8 0
 Slowed down|-21 230 6 0
 Backwards layers|-21 300 8 -1
 Worn out|-22 290 8 -2
 Endless hold|-23 300 7 0
 One second round|-19 260 6 -1
 Octave up ghosts|-20 390 8 -1
 Slow backwards|-22 240 8 -1
 Fast backwards|-20 380 8 0
 Clean layers|-20 290 8 0
 Crossing sides|-20 300 8 -1
 Thin and distant|-21 300 8 0
 Faint afterimage|-20 300 8 0
 Dark dissolve|-22 260 8 -3
tremolo|-23 290 .01 0
 Amp tremolo|-23 290 .01 0
 Harmonic shimmer|-24 290 .01 0
 Slow pan|-20 290 .01 0
 Chopper|-23 300 0 0
 Sea swell|-24 280 .01 0
 Wide shimmer|-23 290 .01 0
 Pitch wobble|-20 290 .01 0
 Slow chorus|-23 260 .01 -1
 Gentle breath|-21 300 .01 0
 On and off|-23 300 0 0
 Fast shudder|-23 270 .01 -1
 Side to side|-20 280 .01 -2
 Wandering pan|-20 290 .01 0
 Tilting tone|-23 300 .01 0
 Wide wobble|-20 290 .01 0
 Drifting comb|-23 290 .01 0
underwater|-20 300 .01 -10
 Under|-20 300 .01 -10
 Just under|-20 290 .01 -1
 Sunlit shallows|-20 300 .01 2
 Deep water|-19 270 .13 -26
 Sea floor|-21 210 .03 -38
 Diver|-20 310 .01 -12
 Fizz|-20 300 .01 2
 Slow swell|-20 280 .05 -11
 Choppy water|-20 290 .015 -1
 Seasick|-19 300 .02 -15
 Heavy water|-20 280 .01 -31
 Bathtub|-19 330 .01 -11
 Half in|-20 280 .02 -5
 A toe in|-20 290 .015 0
 Big slow bubbles|-19 300 .33 -38
 Far below|-20 240 .05 -2
vessel|-19 330 .075 -4
 Inside a pipe|-19 330 .075 -4
 Blown bottle|-18 190 .42 -4
 Shell to the ear|-20 390 .21 -1
 Wooden body|-19 290 .025 -4
 Drum head|-19 210 .095 -5
 Cistern|-19 250 .36 -2
 Thimble|-20 350 .28 -1
 Glass tube|-20 370 .9 -1
 Clay pot|-19 170 .01 -7
 Hint of wood|-20 300 .01 -1
 Metal drone|-19 240 .93 -2
 Whispering shell|-20 440 .44 6
 Kettle|-19 190 .05 -4
 Small tin|-20 340 .29 0
 Wind in the pipe|-17 160 .41 -8
 Deep well|-20 270 .79 -2
vintage-digital|-20 260 .01 -7
 Sampler|-20 260 .01 -7
 Glaze|-20 270 .01 -3
 Toy|-20 260 .01 -8
 Dusty|-20 250 .01 -8
 Glassy|-20 290 .01 -1
 Metallic|-20 260 .01 -6
 Phone|-20 250 .01 -9
 Worn|-20 260 .01 -5
 Crushed|-19 270 .01 -3
 Coarse|-20 320 .01 1
 Jittery|-20 250 .01 -11
 Sunken|-20 240 .01 -38
 Grit bed|-20 280 .01 -1
 Flat tops|-19 310 .01 1
 Rasp|-20 310 .01 3
 Clang|-20 390 .01 7
vinyl|-20 280 .01 -2
 New pressing|-20 290 7.1 0
 Charity shop find|-20 250 8 -5
 Ballroom 78|-22 380 8 1
 Jukebox single|-21 340 5.2 2
 Warped|-20 280 .015 -1
 Dust and scratches|-20 290 7.8 -1
 Inner groove|-20 270 .01 -7
 Locked scratch|-20 260 7.7 -4
 Slow platter|-19 240 .01 -5
 Parlour 78|-22 400 8 1
 Bright needle|-21 510 .01 7
 Dull stylus|-18 210 .01 -11
 Crackle bed|-20 340 8 2
 Surface and rumble|-20 400 8 5
 Warp chorus|-23 310 .01 0
 Ruined record|-19 280 8 0
vowel-reverb|-22 320 1.7 0
 Choir of ah|-22 320 1.7 0
 Low monks|-21 320 3.8 -2
 High ee|-21 300 1.6 0
 Vowel drift|-21 310 2.9 -1
 Whispering|-21 300 1.7 0
 Oo behind|-20 300 1.9 -1
 Cathedral|-21 360 8 -2
 Chapel|-20 330 .46 -1
 Plain hall|-21 310 1.9 0
 Choir alone|-21 470 5.1 -10
 Faint voices|-20 300 .73 0
 Lone voice|-20 320 .87 -1
 High choir|-22 300 4.2 0
 Endless oo|-21 310 8 -2
 Late basses|-21 300 2.6 -1
 Humming|-21 300 4.8 -2
warp|-20 290 .01 -1
 Bell metal|-20 290 .01 -1
 Stiff string|-20 290 .01 -1
 Soft chime|-20 280 .01 -2
 Glass bar|-20 360 .01 3
 Tight hum|-20 360 .01 4
 Slow breath|-20 290 .01 -1
 Sunken gong|-22 180 .015 -11
 Thin glow|-20 290 .01 0
 Wide drone|-20 240 .015 -2
 Close cluster|-20 290 .01 -1
 Beating cluster|-20 290 .015 -3
 Toy bells|-21 400 .015 -8
 Fifth shadow|-20 340 .01 0
 Bell below|-21 170 .015 -5
 Dark bowl|-20 250 .01 -16
 Bright spray|-20 490 .01 6
weather|-21 290 5.3 0
 Breezy day|-21 290 5.3 0
 Gale|-23 630 8 7
 Whistling gap|-20 990 8 15
 Dry gusts|-22 280 .01 -1
 Passing clouds|-21 280 5.5 -1
 Overcast|-22 250 5.4 -3
 Light rain|-20 350 8 4
 Downpour|-20 1700 8 17
 Slow drips|-20 690 8 10
 Slow surf|-21 420 8 7
 Breakers|-21 1600 8 16
 Far shore|-20 290 2.2 0
 Storm front|-22 720 8 10
 Far thunder|-20 380 8 5
 Dappled shade|-21 290 .01 0
 Hail on glass|-19 3000 8 18
winding-down|-24 290 .01 0
 Four slowing|-24 290 .01 0
 Three slowing|-24 280 .005 0
 Five layers|-24 280 .01 -1
 Two minute slide|-25 260 .005 -2
 Losing pace|-23 280 .01 1
 Soft losing pace|-23 270 .01 -1
 Ever slower|-25 280 .01 0
 Ever quicker|-25 250 .005 0
 Four quickening|-24 280 .01 1
 Quick slide|-24 310 .005 1
 Three, deep|-25 310 .01 1
 Six a second|-23 290 .01 0
 Six, ear to ear|-24 300 .01 -1
 Eight, woven|-23 290 .01 0
 Eight quickening|-23 300 .01 1
 One a second|-24 330 .01 1
 Five a second|-24 310 .01 2
 Two and a half|-24 270 .005 0
 Ears take turns|-24 280 .01 -1
 Quarter apart|-24 290 .01 -1
 Hard chop|-25 280 .01 0
 Soft swell|-24 310 .01 0
 Faint slowing|-22 290 .01 0
 Two crossing|-24 280 .01 0
filter|-20 250 .01 -23
 Low-pass gentle|-20 250 .01 -8
 High-pass rumble|-21 340 .01 1
 Band-pass telephone|-38 580 .01 6
 Presence peak|-20 310 .01 2
eq3|-20 290 .01 0
 Warm|-19 240 .01 -2
 Air|-20 300 .01 1
 Voice clarity|-21 340 .01 2
 Under voice|-20 270 .01 -2
parametric-eq|-20 290 .01 0
 Voice bed|-20 300 .01 -1
 Mud cut|-22 300 .01 1
 Sparkle|-20 320 .01 2
compressor|-21 310 .01 0
 Gentle|-15 310 .01 0
 Voice|-11 330 .01 0
 Glue|-18 300 .01 0
 Limit|-17 300 .01 0
delay|-22 290 1.1 0
 Slapback|-22 290 .1 0
 Quarter|-22 290 2 0
 Long tail|-22 290 6.6 -1
 Wash|-22 270 8 -3
convolver-reverb|-40 280 1.9 1
 Hall|-40 280 1.9 1
 Whisper|-47 280 1.9 1
 Wash|-35 280 1.9 1
utility|-20 290 .01 0
 Unity|-20 290 .01 0
 Mono|-20 290 .01 0
 Bass mono|-20 290 .01 0
 Invert polarity|-20 290 .01 0
long-plate|-20 270 7.3 -1
breathing-hall|-22 290 3.9 0
infinite-space|-21 310 8 -4
frozen-room|-17 260 6.6 1
spring-tank|-19 290 2.3 -2
backwards-cloud|-22 300 2.2 -1
singing-hall|-21 310 1.6 0
wandering-choir|-22 300 3.2 -1
amp-down-the-hall|-23 330 1.7 -2
swarm-cavern|-21 310 3 0
close-chamber|-20 290 .3 0
long-low-hall|-19 240 1.8 -5
slap-into-plate|-22 260 3.7 0
chapel-into-nave|-20 310 2.6 -1
bright-upper-air|-21 300 1.4 1
driven-gated-room|-21 470 .5 5
trembling-hall|-19 250 5 0
slow-phased-hall|-21 250 4 2
opening-haze|-19 270 5.4 -8
dripping-dark-hall|-19 350 1.2 0
ringing-strings-room|-22 330 1.2 0
sinking-cathedral|-19 240 7.4 -3
far-wall-slap|-21 310 .61 -1
concrete-culvert|-22 310 2.8 0
empty-stairwell|-19 310 2 -1
drifting-in-a-plate|-21 280 3.9 -1
dissolve-and-hold|-19 250 8 -4
squashed-room|-25 310 1.1 0
across-the-valley|-21 280 4.6 -2
behind-the-door|-20 220 2.6 -31
smooth-long-tail|-18 240 4.4 0
notes-out-of-fog|-22 300 .84 -3
lost-in-fog|-21 290 2.5 -11
far-shore|-20 270 3.8 -8
walking-the-nave|-22 290 3.3 -2
mist-rising|-21 320 3.5 -3
tail-comes-forward|-20 350 .81 4
glowing-wall|-20 280 3 -2
tail-that-never-lands|-20 280 3.2 -1
climbing-into-haze|-20 270 4.1 -3
held-sinking-tail|-20 270 5.2 -2
silent-keys-long-bass|-17 240 8 -11
silent-keys-wide-ninth|-19 380 4.3 -6
buzzing-bridge-next-door|-20 310 .25 0
tape-echo-wash|-22 300 4.6 -1
backwards-repeats|-21 310 6.9 -1
grain-crystals|-21 380 2 3
three-head-echo|-22 290 1.8 0
echoes-remembered|-22 270 8 -1
half-remembered-hall|-21 250 8 -2
murky-analog-echo|-22 290 5.3 -1
memory-bed|-21 280 8 -1
slapback-combo|-22 260 .23 -1
clean-ping-pong|-20 290 1.9 0
dotted-and-wide|-21 280 1.6 0
warm-valve-echo|-20 270 2 -5
swept-echoes|-21 250 3.1 -7
phased-trail|-20 280 8 -1
spinning-repeats|-19 230 3.2 -5
gallop-and-tremolo|-21 290 1.7 1
three-against-four|-20 280 2.8 -2
far-thin-echoes|-21 310 6.2 0
dub-spring-echo|-20 340 4.3 -1
crumbling-repeats|-20 230 2.5 -3
reversed-glass|-19 370 8 4
crossing-tape-loop|-20 270 8 -1
echoes-going-sharp|-21 290 4.2 -1
echoes-into-mist|-19 230 4.5 -1
hovering-repeats|-20 310 8 -2
swell-into-echoes|-23 380 4.2 -3
echo-on-open-strings|-20 300 2.5 -2
sung-repeats|-20 300 2.7 -2
scattered-stars|-21 280 8 -1
stars-in-fog|-21 270 5.1 -3
stone-over-water|-21 290 1.5 0
sinking-stones|-21 280 2.9 0
turning-loops|-19 250 8 -2
sparks-in-orbit|-20 270 8 -1
round-of-three|-20 260 4.5 -2
bowed-procession|-25 340 8 -6
chord-through-a-prism|-20 300 .92 0
colours-in-fog|-21 290 5.1 0
glittering-fan|-20 290 8 0
strikes-come-back|-22 300 4.8 1
colours-melting|-19 270 7.9 -1
music-box-unfolding|-20 400 .93 2
buzzing-bridge-seeds|-20 400 1.8 7
worn-cassette|-19 260 .34 -3
crumbling-loop|-18 270 8 -8
sound-on-sound|-18 260 8 -9
tape-dropouts|-20 250 .01 -6
reel-flange|-19 200 .01 -2
worn-tape-wash|-20 260 6.3 -1
bedside-cassette|-19 510 .08 -5
breathing-recorder|-19 850 8 11
half-speed-shadow|-21 260 8 -1
iron-and-plate|-20 320 1.8 -2
dark-fuzz-bed|-21 290 1.5 -5
old-sampler|-22 250 1.4 -8
eight-bit-hall|-21 250 1.5 -9
behind-glass|-21 270 1.6 -3
drowned-hall|-21 260 1.4 -14
empty-ballroom|-23 380 8 0
charity-shop-record|-20 250 8 -5
dusty-record|-21 300 8 0
night-shortwave|-25 860 8 11
reel-warmth|-20 220 .01 -8
tape-slapback|-21 280 .25 0
hot-console|-23 410 .01 3
old-valve-combo|-22 270 .63 -4
third-generation|-20 240 .01 -7
jukebox-next-door|-21 210 7.1 -38
parlour-horn|-23 550 8 0
warp-and-crackle|-21 290 8 -1
worn-videotape|-20 260 8 -4
lost-packets|-21 290 1.6 -2
torn-speaker|-22 570 .06 2
overloaded-room|-22 340 .84 1
static-halo|-19 590 5.4 9
alias-bells|-20 280 .55 0
double-speed-ghosts|-18 400 8 -1
backwards-reel|-19 300 8 -3
flat-batteries|-21 220 .07 -6
drifting-reels|-20 250 2.4 -2
glass-fold|-20 1600 1.1 15
dark-tape-trail|-20 260 8 -3
copy-of-a-copy|-20 320 8 -1
down-a-long-pipe|-21 310 .42 -7
dust-rings-in-the-key|-22 410 7.8 -3
buzzing-bridge-strap|-19 280 .01 -1
slow-chorus|-23 290 .035 0
phaser-sweep|-23 350 .01 2
rotary-chorale|-20 260 .01 -1
tremolo-and-pan|-23 290 .01 -1
filter-tide|-20 230 .01 -37
breathing-pulses|-22 300 8 -1
twin-rate-ensemble|-21 280 .04 0
spring-then-tremolo|-22 290 1.2 -1
fast-rotary-room|-20 290 .33 1
soft-keys-phaser|-20 200 .41 -3
drifting-double|-20 290 .12 -1
touch-wah-echo|-20 270 1.7 -19
sweeping-hall|-20 330 1.2 2
filter-fed-echo|-21 230 2.2 -10
swelling-nave|-20 330 8 -1
opening-notes|-21 290 1.6 -38
bow-and-vibrato|-22 350 1.2 -2
overtone-sweep|-22 410 .77 5
chorus-phase-wash|-19 260 8 -1
undersea-sway|-19 240 8 -38
bright-air-flange|-23 880 .69 11
photocell-throb|-20 260 .43 2
barber-pole-hall|-20 300 2.2 0
random-step-grit|-20 340 .03 2
three-against-two|-21 250 .11 -3
singing-comb|-22 430 1.7 2
loops-near-and-far|-20 300 8 -2
slow-currents|-20 280 .01 0
pad-in-the-current|-22 280 4.8 -2
bells-in-the-current|-21 310 .74 -1
slow-breath|-22 270 .01 -1
loops-breathing-apart|-21 250 8 -3
drifting-pulses|-21 220 .01 -5
phasing-pulses|-22 270 8 -6
ripples-in-fog|-21 240 .25 -4
vibrato-arrives-late|-20 290 .01 0
bowed-in-fog|-23 300 1.9 -3
evening-flock|-20 280 .03 -1
shoal-turning|-20 280 .04 1
birds-before-sunrise|-22 320 .71 4
light-on-water|-20 300 .01 0
glittering-nave|-20 290 2.6 -1
sunlight-from-below|-20 310 .01 2
circling-the-listener|-23 280 .025 -1
bass-stays-top-circles|-21 290 .02 0
cloud-going-round|-25 290 .84 -3
bowls-carried-round|-23 300 4.9 -2
slow-wave-in-a-nave|-22 280 2.8 1
four-a-second-apart|-22 300 .015 2
six-a-second-plate|-21 260 1.5 1
ten-a-second-room|-22 260 .25 1
fourteen-on-strings|-22 290 6 0
eighteen-in-a-hall|-22 260 .8 1
forty-smooth-warm|-19 210 .54 -3
forty-ticks-over-bass|-19 220 .01 1
sixteenths-in-time|-21 250 1.9 0
sixty-six-a-minute|-22 380 3.3 2
hall-a-hertz-apart|-22 300 .81 2
pad-six-apart|-23 310 6.1 -1
second-rank|-21 330 2.2 2
spring-ten-a-second|-20 340 1.1 2
two-beats-an-echo|-20 280 2.1 -1
dull-and-three-apart|-21 260 .015 -38
pad-pulsing-at-four|-21 300 2.1 1
beat-into-a-plate|-20 280 8 0
eight-half-in-the-air|-20 280 .015 -2
bowed-half-a-hertz|-27 370 .015 -2
four-slowing-in-a-hall|-21 280 .75 0
five-layers-on-strings|-23 300 6.1 -2
losing-pace-held|-21 310 3.6 -3
three-a-second-sliding|-21 320 .01 2
six-a-second-slowing|-21 300 .16 0
eight-a-second-rising|-20 290 .32 1
eighths-slowing-in-time|-21 260 3 -2
slowing-without-end|-22 260 1.9 -1
quickening-without-end|-20 260 .34 0
two-crossing-in-a-cloud|-22 280 .035 0
silent-keys-walk-of-four|-18 340 2.1 -6
silent-keys-quick-walk|-19 370 2.5 -8
silent-keys-blurred-walk|-18 330 6.6 -8
buzzing-bridge-moth|-21 520 .03 7
soft-grain-cloud|-21 270 3 -2
spectral-smear|-13 190 5.7 -4
sympathetic-strings|-20 320 1.7 -1
bowed-swells|-23 350 7 -5
scattered-drift|-21 290 2.1 -2
soft-stumbles|-21 280 1.5 0
skipping-disc|-23 280 1.4 -1
stacked-loops|-22 320 2.3 2
drawn-drone|-21 270 8 -3
sideband-ghosts|-24 620 8 4
section-behind|-23 300 2 -1
strings-above|-23 320 2.4 -1
sustain-pedal|-20 290 3.5 -3
held-strings|-22 280 7.2 -2
fine-grain-veil|-20 290 .42 0
attacks-dissolved|-20 280 .32 0
grain-struck-strings|-20 340 5.5 -2
notes-into-pad|-22 520 4.5 3
blurred-low-bed|-16 140 7.9 -8
octave-grain-rain|-21 380 3.1 0
glitter-after-notes|-20 360 1.1 3
airy-octave-blur|-21 1100 3.9 12
low-tide-grains|-21 210 8 -2
backwards-undertow|-22 280 3.4 -2
granulated-hall|-20 290 4.2 -1
stepped-filter-haze|-19 220 4.9 -1
bell-metal-grains|-20 410 3.2 -1
residue-ghost|-21 750 2.3 11
shards-into-cloud|-19 210 3.4 -6
gathering-drone|-17 230 8 -1
chords-piling-up|-21 310 8 -3
backward-grain-bloom|-20 300 3.3 -1
fogged-string-pad|-21 320 8 -2
phrase-turned-pad|-20 330 8 0
into-the-room|-20 300 8 -3
room-tone-pad|-16 230 8 -5
falling-leaves|-19 270 1.2 -1
sighing-choir|-21 310 1.6 -1
first-glints|-21 300 .7 1
sparks-without-notes|-23 1200 3 11
wind-off-the-keys|-21 410 6.6 4
rain-from-below|-20 830 8 13
surf-beyond-the-dunes|-21 510 8 10
held-under-water|-20 300 .01 -10
beneath-lake-ice|-20 310 2.6 -21
a-year-turning|-21 350 .29 3
wind-across-snow|-19 1100 8 16
loops-through-a-year|-18 240 8 -2
slow-cloud-behind|-20 240 4.1 -1
cloud-catching-light|-19 240 3.8 -4
glass-pad-from-a-phrase|-18 160 8 -8
halo-brought-forward|-20 360 3.7 3
felt-on-the-hammers|-21 320 1.2 -1
bowed-not-struck|-20 300 2.6 -3
held-notes-hang-on|-21 270 4.8 0
hall-for-held-notes|-26 270 1.7 -7
sines-for-what-stays|-24 270 6.4 -8
sines-behind-the-notes|-19 310 1.5 -1
sines-learn-to-sing|-23 340 4.2 -18
overtones-in-sines|-20 350 .93 3
outline-catching-light|-22 340 5.6 -19
pressed-into-a-vowel|-20 330 .015 4
inside-a-pipe|-19 330 .075 -4
wind-sings-in-the-pipe|-20 240 5.2 -1
stones-down-a-pipe|-20 260 1.6 -4
howl-in-a-glass-tube|-21 450 1.7 -4
silent-keys-under-drums|-19 360 2.1 -8
silent-keys-in-the-rain|-17 500 8 6
silent-keys-crackle|-20 350 8 -7
silent-keys-staccato|-18 390 1.9 -6
silent-keys-speech|-21 390 2 -5
buzzing-bridge-harp|-20 320 .21 2
buzzing-bridge-marimba|-19 410 .01 8
buzzing-bridge-kalimba|-21 500 1.4 9
buzzing-bridge-choir|-20 290 .63 1
buzzing-bridge-sub|-19 350 .01 3
buzzing-bridge-drone|-19 400 1.3 4
buzzing-bridge-comb|-19 460 .01 9
octave-halo|-21 360 3 2
harmony-in-thirds|-18 290 .28 0
octave-cascade|-21 300 1.8 1
shifter-drift|-21 270 .18 1
rising-fifths|-22 290 4.4 -2
hopping-echoes|-21 300 1.9 -1
wide-halo|-22 270 1.4 -1
detune-spiral|-21 290 1.5 -1
slowed-under|-22 260 1.7 -1
half-time-chops|-20 130 .35 -2
octave-above|-21 380 1.7 -1
pad-fifth-halo|-21 350 1.8 -2
interval-ghosts|-22 310 4.1 -1
chord-organ|-20 350 1.6 4
octave-swell|-23 610 1.8 7
octave-beneath|-21 260 .49 -1
twelve-string-spring|-21 350 .6 -1
faint-octave-air|-20 300 .59 0
sour-unison|-21 270 .53 0
octave-up-choir|-21 430 4 -1
bass-choir-below|-22 260 3.6 -2
mirror-harmony|-22 340 .71 2
fixed-note-drone|-21 320 7.8 -1
ever-rising-tail|-20 270 6.7 -1
bells-into-strings|-22 480 2.1 -1
sinking-repeats|-21 240 2.7 -2
two-octave-glitter|-21 540 1.2 10
backwards-octaves|-20 450 8 4
held-organ-stops|-20 280 2.4 0
octave-filter-synth|-20 360 .03 -22
bowed-twelfths|-23 400 5.2 -4
snap-to-key|-20 290 2.2 0
octave-staircase|-20 320 2.3 -1
sagging-echoes|-20 280 4.1 -2
quarter-speed-floor|-21 240 4.4 -1
slow-melt|-20 280 3.3 -1
sparks-evaporating|-21 320 2 2
drooping-strings|-22 300 3.3 -2
octave-round-in-fog|-21 290 2.4 -4
sung-overtones|-21 350 .025 -1
chant-with-breath|-21 260 2.2 -3
singers-vibrato|-22 370 .01 -1
whistles-scattered|-20 310 4.9 -2
bell-in-the-key|-21 340 .01 1
bell-under-water|-21 280 .13 -25
frost-bells|-21 510 2.3 5
melting-bells|-21 300 2.2 -3
strings-to-bells|-20 290 .01 -1
pedal-down-bells|-19 300 2.9 -1
sunken-gong|-22 180 1.4 -11
pipes-on-every-note|-22 310 .025 0
pipes-blooming-late|-20 300 2.5 0
singing-pipes|-20 300 .02 0
silver-ranks-glimmering|-21 380 .025 6
pipes-cast-in-bronze|-21 320 .025 -2
giant-body|-20 270 .01 3
music-box-among-stars|-20 390 5 2
giant-with-a-voice|-20 270 .02 3
glass-tuned-to-the-key|-20 370 5.7 -9
wind-in-the-key|-22 470 4.9 9
slowed-into-a-chord|-22 340 5.6 -7
singing-bowls-in-key|-21 300 4.2 0
feedback-bloom|-21 370 3 -1
howl-wakes-the-bowls|-21 420 8 -5
bowls-that-linger|-21 320 8 -1
feedback-into-the-wall|-22 340 3.1 -3
gentle-glue|-22 300 .01 -1
wide-and-safe|-21 300 .01 0
tape-master|-21 290 .01 0
ambient-master|-20 290 .01 0
subsonic-guard|-20 290 .01 0
streaming-ready|-19 290 .01 0
clear-the-stack|-20 290 .01 2
slow-fader-ride|-20 290 .01 0
open-top|-21 310 .01 2
clip-and-catch|-19 290 .01 0
console-presence|-20 310 .01 1
iron-weight|-21 280 .01 -2
harmonic-edge|-20 310 .01 2
evening-shade|-21 230 .01 -4
slow-reel-print|-19 280 .01 -1
cassette-copy|-20 300 .01 -2
fresh-pressing|-20 290 .01 0
old-converter|-20 270 .01 -2
air-and-width|-20 300 .02 1
one-room|-20 290 .035 0
phone-speaker-check|-21 520 .01 4
late-night-level|-23 280 .01 0
parallel-lift|-19 280 .01 0
swells-soften|-20 290 .01 0
ringing-eased|-20 290 .01 0
quiet-detail-lifted|-20 300 .01 0
firm-low-wide-air|-20 300 .015 1
tails-brought-up|-19 320 .01 1
closer-and-wider|-19 320 .015 1
tails-open-outward|-20 370 .055 4
`,
  recipe: `
ui-click|-20 3500 0 .16 .16
ui-tick|-23 3200 0 .095 .095
ui-hover|-23 870 0 .07 .07
ui-confirm|-9 870 0 .53 .64
ui-cancel|-7 520 0 .82 .94 33 81
ui-error|-12 1100 0 .38 .4
ui-open|-11 1700 .04 .17 .27
ui-close|-13 1400 .03 .1 .28
notification|-6 1300 0 1.1 1.4 36 84
message-sent|-10 3200 .24 .21 .48
typing-key|-21 3200 0 .16 .17
coin|-6 1900 0 .68 .77 67 115
pickup|-9 820 0 .075 .23
power-up|-6 1000 .005 .64 1.2
power-down|-11 1200 0 1.2 1.4
level-up|-8 1100 0 1.2 1.5 24 72
game-over|-10 700 0 1.2 2.5 33 81
laser|-5 1700 0 .24 .29
jump|-11 430 0 .2 .2
pause|-7 1100 0 .04 .21
countdown-beep|-2 1600 0 3.4 3.5
alarm-beep|-4 2100 1
phone-ring|-8 2200 0 1.5 2.9
timer-done|-10 2400 0 .99 3.2
elevator-ding|-8 1400 0 1.5 1.5 52 100
scanner-beep|-1 3000 0 .12 .13 74 122
cash-register|-10 2800 0 1.2 1.2
low-battery|-6 1700 0 .29 .78 38 86
sonar-ping|-3 940 0 5.4 5.4 58 106
modem-handshake|-10 1400 0 5 6.4
door-close|-11 420 0 .29 .29
door-open|-10 1600 .16 1.2 1.4
door-creak|-9 2400 .04 1.1 1.5
iron-hinge|-12 2600 .43 .5 2.2
door-knock|-11 210 0 .47 .72
drawer|-11 550 .47 .38 .85
switch-flick|-13 2900 0 .13 .13
lock-turn|-11 1100 .55 .3 .86
keys-jingle|-6 6700 .35 .56 1.5
zipper|-9 2700 .01 .24 .48
glass-clink|-7 2400 0 .58 .58 67 115
glass-break|-14 3600 0 1.2 1.2
plate-set-down|-10 1400 0 .52 .52 61 109
page-turn|-9 6300 .67 .55 1.3
paper-rustle|-10 6000 .25 1.4 1.7
paper-tear|-10 7500 .75 .76 1.5
cork-pop|-11 760 0 .21 .21 54 102
can-open|-9 7900 .14 1 1.3
coin-drop|-8 6400 0 1.6 1.6 20 68
dice-roll|-17 3800 0 1.7 1.7
bell-small|-4 2500 0 1.9 2 72 120
box-drop|-11 230 0 .44 .47
wood-knock|-13 310 0 .35 .35
metal-clang|-10 1700 0 .71 .71
chain-rattle|-7 2200 0 1.5 2.8 69 117
wind-chimes|-8 5900 .17 3.1 3.7
sleigh-bells|-6 6000 .07 .53 2
ball-bounce|-15 500 0 3.6 3.6
saw|-10 5200 .14 1.1 3.1
hammer-nail|-19 1500 0 1.3 1.3
sandpaper|-5 6900 .13 1.5 2.5
ship-timbers|-10 1900 12
footstep-gravel|-10 1600 0 .58 .58
footstep-wood|-13 480 0 .18 .18
footstep-stone|-12 390 0 .21 .21
footstep-grass|-9 4600 .07 .43 .65
footstep-snow|-13 3700 .16 .34 .57
footstep-mud|-11 560 0 .17 .52
footstep-metal|-8 2500 0 .33 .36
footstep-leaves|-16 3500 .045 .48 .69
footstep-water|-9 2500 .035 .85 .93
cloth-rustle|-12 5600 .12 1.2 1.5
hand-clap|-7 3500 0 .29 .29
applause|-6 3000 1.3 6.3 8
finger-snap|-18 4400 .04 .24 .3
heartbeat|-14 80 12
punch|-9 1500 0 .34 .34
slap|-13 3800 0 .21 .21
body-fall|-10 200 0 .53 .53
bone-crack|-18 4800 0 .34 .34
bite|-12 5000 .06 .41 .62
chew-crisps|-15 5700 .07 3.4 3.6
breathing|-9 920 1.1 .88 5
swallow|-13 740 .01 .3 .45
march|-13 590 12
frog|-18 1300 .015 1.1 2.5
cat-purr|-19 490 12
dog-bark|-5 1200 .005 .79 .81
horse-gallop|-21 750 0 2.7 3.9
snake-hiss|-13 6200 .06 .72 2
cat-meow|-9 2200 .03 .99 1.1
wolf-howl|-8 560 .34 2.6 3.5
cow-moo|-7 210 .095 1.7 1.9
pig-grunt|-9 730 .025 1.5 2
whale-song|-11 180 .79 2.6 7.7
crickets|-18 5200 12
bees|-22 1000 12
fly|-19 470 .67 2 3.1 35 83
mosquito|-16 1100 1.1 2 3.4 51 99
bird-chirp|-8 4700 0 .63 .85
birdsong|-14 3300 12
owl|-10 330 .045 .66 1.9 38 86
crow-caw|-10 1800 .015 1.7 1.8
duck-quack|-7 1900 0 1.3 1.4
seagull|-7 2600 .025 2.8 3.2
rooster|-8 2000 .55 1.8 2.4
monster-growl|-10 540 .14 3.3 3.6
monster-roar|-6 370 .07 2.7 3.3
ghost|-11 1100 .92 2.2 3.6
zombie-groan|-11 810 .14 .95 1.5
dragon-breath|-16 2100 1 1.9 4.3
wind-soft|-19 290 12
wind-howling|-15 450 12
wind-leaves|-19 6300 12
rain-light|-24 3700 12
rain-steady|-22 3500 12
rain-heavy|-16 3600 12
rain-on-roof|-22 1900 12
thunder-close|-7 590 0 8.9 8.9
thunder-distant|-18 73 .37 8.6 9.8
hail|-23 2900 12
snowstorm|-14 400 12
sandstorm|-13 250 12
ice-lake|-16 2600 .095 8 10
sea-calm|-17 330 18
sea-rough|-15 860 14
stream|-18 1400 12
river|-17 1500 12
waterfall|-14 1600 12
drip|-15 1000 0 .29 .3 59 107
splash-small|-9 2200 0 .74 .88
splash-big|-9 1500 0 1.3 1.4
bubbles|-18 950 12
underwater|-18 590 12
lava|-18 550 12
pour-glass|-13 1800 .085 1.3 3
boil|-16 670 12
sink-drain|-13 1300 .59 1.2 3.9
bottle-glug|-16 660 0 2.7 3
soda-fizz|-15 5100 .03 3 3.7
tap-running|-18 2300 12
toilet-flush|-14 2700 .82 5.3 6.4
fire-crackle|-20 2100 12
fire-large|-17 1400 12
match-strike|-20 5200 .03 .9 1.2
torch|-17 1600 12
sizzle|-13 4600 12
fuse|-18 5700 .17 1.2 3.1
firework|-8 630 .18 2.8 4.2
motor-small|-20 2800 12
fan|-19 200 12
hum-electric|-22 300 12
clock-tick|-27 2800 12
gears|-19 3000 12
steam-hiss|-10 8500 .02 1.8 1.9
server-room|-22 760 12
spaceship-hum|-16 100 12
computer-bleeps|-13 2000 0 .85 2.9 59 107
radio-static|-21 2900 12
drill|-13 3100 .03 .16 3
chainsaw|-13 2600 .83 2.4 4
vacuum-cleaner|-18 1300 12
sewing-machine|-19 2800 12
kettle-whistle|-7 2600 2.2 1.1 5
film-projector|-18 4800 12
geiger-counter|-30 7800 1 1.3 4.8
electric-arc|-17 2700 0 3 3
engine-idle|-17 1100 12
engine-start|-14 1000 1 2.6 4.1
car-pass|-13 660 2 2.3 4.8
helicopter|-17 370 12
train-pass|-14 510 1.3 3.8 7.9
propeller-plane|-17 310 12
motorbike-pass|-13 580 1.8 2.1 4.2
train-horn|-10 800 .05 1.9 2.5 39 87
foghorn|-10 190 .1 7.3 7.7 23 71
siren|-7 1700 .085 1.5 6
impact-heavy|-9 190 0 .56 .58
impact-metal|-10 2000 0 .78 .79 50 98
impact-wood|-14 1300 0 .42 .42
stone-fall|-13 1700 0 2.9 2.9
debris|-16 2200 0 2.4 2.4
car-skid|-9 1300 .07 1 2.5 57 105
car-crash|-10 1300 1.2 1.5 2.7
ice-crack|-17 2500 0 .58 .58
sword-clash|-12 1900 0 .6 .6
arrow-hit|-9 2800 .19 .29 .55
whip-crack|-7 3100 .29 .72 1
whoosh|-7 2600 .39 .46 1
whoosh-fast|-8 2600 .14 .28 .57
riser|-8 4300 3.4 .095 4
downer|-8 2300 .35 1.1 1.7
swell|-13 290 1.8 2.3 5 33 81
reverse-swell|-9 2800 1.3 .08 1.6
glitch|-11 2900 .12 .4 1
sub-drop|-8 78 0 2.8 2.8
boom|-9 93 0 7.1 7.1
explosion|-7 270 0 6.6 6.6
explosion-distant|-13 99 .17 8.3 8.8
gunshot|-8 850 0 1.9 1.9
cannon|-8 340 0 5.3 5.3
sparkle|-12 2700 0 2.7 3.1
magic-cast|-9 1600 .34 2.3 2.7
teleport|-8 3200 .5 1.5 2.4
freeze|-20 4300 .28 1.4 2.2
shield-up|-12 270 .32 .6 2 21 69
portal-open|-12 2600 .43 3.2 4.4
heal|-12 910 0 2.7 3.1
time-stop|-18 2800 .005 .29 3.7
curse|-13 870 .17 1.8 3.9
city-distant|-24 250 14
crowd-murmur|-17 740 12
harbour|-18 830 14
stadium|-15 1300 12
battlefield-distant|-17 290 14
farm-morning|-16 1400 12
room-tone|-39 340 12
cellar|-27 910 14
haunted-house|-18 760 14
factory|-20 3100 12
airplane-cabin|-20 420 12
submarine|-13 1300 15
forest-day|-13 3200 14
night|-20 4400 12
cave-drips|-21 1100 14
jungle|-18 3300 14
beach|-18 1200 14
swamp|-23 1300 12
volcano|-14 240 12
ride-cymbal|-13 3500 0 2.4 2.4
ride-bell|-11 3600 0 2.7 2.7
crash-cymbal|-8 2500 0 3.7 3.7
crash-choke|-8 2400 0 .61 .61
cymbal-swell|-8 2900 2.5 3.8 6.9
flat-ride|-13 4200 0 1.7 1.7
splash-cymbal|-9 3000 0 2.1 2.1
`,
}
