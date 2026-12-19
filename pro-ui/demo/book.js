// The book of this page: what each thing on it does, once, by an id. A thing says which
// entry it is with `data-pro-help="split"`, and all help on the page is read from here.
// A part, such as `clip.trim`, is what can be done with the thing its entry stands for.

// Where some entries are, and what brings that view on the page when another one is there.
const views = (...names) => () => { if (!names.includes(document.body.dataset.scene)) window.pro.scene(names[0]); };
const place = (at, all) => Object.fromEntries(Object.entries(all).map(([id, it]) => [id, { ...at, ...it, ...(it.parts && { parts: place(at, it.parts) }) }]));
const video = views('editor'), voice = views('sound'), room = views('ambient'), list = views('controls'), times = views('editor', 'ambient'), sounds = views('sound', 'ambient');

export default {
  ...place({ where: 'The top of the window' }, {
    view: { label: 'View', how: 'Changes what the page shows: a video editor, the sound of a voice, a room of ambient sounds, or every control there is. What you did in a view is still there when you come back.', words: ['page', 'screen', 'switch'] },
    undo: { label: 'Undo and redo', how: 'Takes back the last change. The button beside it brings that change back. Both work for all the views together.', words: ['back', 'mistake', 'revert', 'history'], parts: {
      undo: { label: 'Undo', how: 'Takes back the last change, and at each further press the one before it.', keys: 'mod+z', words: ['go back', 'put it back', 'mistake', 'back'] },
      redo: { label: 'Redo', how: 'Brings back the change that Undo took away last.', keys: 'mod+shift+z, mod+y', words: ['again', 'forward'] },
    } },
    find: { label: 'Find a command', how: 'Lists every command of the page and runs the one you choose. Type a few letters of its name.', keys: 'mod+k', words: ['palette', 'search', 'menu', 'run'] },
    ask: { label: 'How do I…?', how: 'Finds how something is done here. Type what you want to do, in your own words.', keys: 'mod+shift+/', after: 'Press Show me at an answer to see where it is.', words: ['help', 'learn', 'manual', 'question'] },
    'help-mode': { label: 'Help mode', how: 'Explains each thing as you point at it, while every press still works. With a finger, a tap explains a thing and does not press it.', keys: 'mod+/', words: ['learn', 'explain', 'what'] },
    size: { label: 'Size of the page', how: 'Makes everything on the page larger or smaller, the words too.', words: ['scale', 'text', 'bigger', 'smaller'] },
    colours: { label: 'Dark or light', how: 'Shows the page in dark or in light colours.', words: ['theme', 'mode', 'colour', 'colours', 'scheme', 'night'] },
  }),

  // The video editor.
  ...place({ where: 'Video, the panel at the left', open: video }, {
    project: { label: 'Layers, media, words', how: 'Changes what this panel shows: what is on the picture, the files of the project, or what is said in it.', words: ['tabs', 'panel'] },
    'open-project': { label: 'Media panel', how: 'Opens the layers, the media and the words in a panel at the left.', where: 'Video, the bar over the timeline, in a narrow window', first: 'Make the window narrow first. In a wide one the panel is always there.' },
    layers: { label: 'Layers', how: 'Lists what is on the picture. Press a name to choose it, and the eye beside it to hide it or show it.', after: 'Drag what you chose on the picture, or set its numbers in the panel at the right.', words: ['hide', 'show', 'visible', 'eye'] },
    'find-media': { label: 'Search the media', how: 'Shows only the files that have what you type in their name.', words: ['find', 'filter', 'files'] },
    media: { label: 'Media', how: 'Lists the files the video is made of: recordings, pictures and sounds. A line also says when its file is still being made ready, or cannot be found.', words: ['files', 'footage', 'recordings', 'assets'] },
    words: { label: 'What is said', how: 'Shows what is said, word by word, in time with the video. Press a word to go to the moment it is said.', words: ['transcript', 'text', 'speech', 'captions'] },
  }),
  ...place({ where: 'Video, the picture in the middle', open: video }, {
    picture: { label: 'The picture', how: 'Shows the video as it is at the playhead. Press something on it to choose it.', after: 'Drag what you chose to move it.', words: ['preview', 'canvas', 'viewer', 'image'] },
    box: { label: 'Move, size and turn', how: 'Puts a thing where you want it on the picture. Drag it to move it, a corner to size it, and the round handle over it to turn it.', after: 'Position, Size and Turn in the panel at the right show the same in numbers.', picture: 'box', words: ['rotate', 'resize', 'scale', 'position', 'place'], parts: {
      corners: { label: 'Round corners', how: 'Makes the corners of a thing round. Drag the small dot inside its corner towards the middle.', first: 'Choose the thing on the picture first.', words: ['radius', 'rounded'] },
    } },
    title: { label: 'Title on the picture', how: 'Puts words on the picture. Drag them to move them, and press them twice to change what they say.', words: ['text', 'type', 'caption', 'lettering'] },
  }),
  ...place({ where: 'Video, the panel at the right', open: video }, {
    adjust: { label: 'Camera and project', how: 'Changes what this panel shows: the place, the look and the speed of the camera, or the settings of the whole video.', words: ['tabs', 'inspector', 'settings'] },
    'open-adjust': { label: 'Settings panel', how: 'Opens the place, the look and the speed of the camera in a panel at the right.', where: 'Video, the bar over the timeline, in a narrow window', first: 'Make the window narrow first. In a wide one the panel is always there.' },
    place: { label: 'Place', how: 'Holds where a thing is on the picture and how large it is. Press the heading to fold it away.', words: ['fold', 'inspector'] },
    position: { label: 'Position', how: 'Sets where on the picture a thing begins, in percent. X counts from the left and Y from the top.', words: ['x', 'y', 'move', 'place', 'coordinates'] },
    measure: { label: 'Size', how: 'Sets how wide and how high a thing is, in percent of the picture.', words: ['width', 'height', 'scale', 'resize', 'larger'] },
    turn: { label: 'Turn', how: 'Turns a thing on the picture, in degrees. Above 0 it turns with the clock, and under 0 against it.', words: ['rotate', 'rotation', 'angle', 'tilt'] },
    shape: { label: 'Shape of the camera', how: 'Shows the camera over the whole picture, as a card, or in a circle.', words: ['round', 'circle', 'card', 'full', 'mask'] },
    look: { label: 'Look', how: 'Holds the light and the colours of the camera. Press the power sign beside the heading to see it without them, and again to have them back.', words: ['colour', 'grade', 'grading', 'compare'] },
    opacity: { label: 'Opacity', how: 'Sets how solid the camera is. At 100 it hides what is under it, and at 0 you do not see it.', words: ['see through', 'transparent', 'transparency', 'alpha', 'solid'] },
    exposure: { label: 'Exposure', how: 'Makes the picture of the camera brighter or darker. At 0 it is as it was recorded.', words: ['brightness', 'bright', 'light', 'dark'] },
    warmth: { label: 'Warmth', how: 'Makes the colours warmer, towards orange, or cooler, towards blue. At 0 they are as they were recorded.', words: ['temperature', 'white', 'balance', 'colour'] },
    mirror: { label: 'Mirror', how: 'Swaps left and right, as you see yourself in a mirror.', after: 'Turn it off when there is something to read in the picture.', words: ['flip', 'reverse', 'swap'] },
    blend: { label: 'Blend', how: 'Sets how the camera mixes with what is under it. Normal covers it, Multiply only darkens, Screen only lightens, and Overlay adds contrast.', words: ['mode', 'multiply', 'screen', 'overlay'] },
    timing: { label: 'Timing', how: 'Holds how fast the camera plays. While it is folded, the speed stands beside the heading.', words: ['fold', 'tempo'] },
    speed: { label: 'Speed', how: 'Plays the camera faster or slower. At 1 it is as it was recorded, at 2 twice as fast, and at 0.5 half as fast.', words: ['slow down', 'slower', 'speed up', 'slow', 'fast', 'motion', 'rate'] },
    'video-shape': { label: 'Shape of the video', how: 'Sets how wide the finished video is for its height: wide for a computer, tall for a phone, or square.', words: ['aspect', 'ratio', 'vertical', 'portrait', 'format'] },
    'frame-rate': { label: 'Frame rate', how: 'Sets how many pictures the video shows in a second. Choose the number your camera recorded with.', words: ['fps', 'frames', 'smooth'] },
  }),

  // What the timelines of the two views share.
  ...place({ where: 'The bar over the timeline', open: times }, {
    select: { label: 'Select', how: 'Chooses clips and moves them. Drag a clip to move it, one of its ends to make it shorter or longer, or an empty place to choose several.', keys: 'v', picture: 'move', words: ['pointer', 'arrow', 'choose', 'normal'] },
    transport: { label: 'Playing', how: 'Plays, stops, and goes back to the start. The numbers beside the buttons are where the playhead is and how long the whole is.', words: ['transport', 'preview'], parts: {
      play: { label: 'Play', how: 'Plays from the playhead. A second press stops there.', keys: '{play}', words: ['pause', 'stop', 'listen', 'watch'] },
      start: { label: 'To the start', how: 'Takes the playhead back to the beginning.', keys: '{to-start}', words: ['go to the start', 'start again', 'start over', 'beginning', 'rewind', 'return'] },
      stop: { label: 'Stop', how: 'Stops playing where it is. The button, pressed again, goes back to the start.', keys: '{stop}', where: 'Ambient, the bar over the room', open: room, words: ['halt', 'end'] },
      faster: { label: 'Play faster', how: 'Plays forward, and faster with each further press.', keys: '{faster}', after: 'Press Play to stop.', words: ['speed', 'skim', 'shuttle', 'forward'] },
      back: { label: 'Play backwards', how: 'Plays towards the start, and faster with each further press.', keys: '{back}', words: ['reverse', 'rewind', 'shuttle'] },
      loop: { label: 'Loop', how: 'Plays the same part again and again. The bar over the ruler shows which part.', after: 'Drag an end of that bar to make the part shorter or longer.', picture: 'loop', words: ['repeat', 'cycle', 'again'] },
      time: { label: 'Position', how: 'Says where the playhead is. Press the number and type another to go there.', words: ['time', 'timecode', 'goto', 'jump'] },
      length: { label: 'Length', how: 'Says how long the whole is, from its start to its end.', words: ['duration', 'long'] },
      record: { label: 'Record', how: 'Records what you play or sing as a new sound in the room. A second press ends it.', keys: '{record}', picture: 'record', where: 'Ambient, the bar over the room', open: room, words: ['record my voice', 'voice', 'sing', 'microphone', 'capture', 'take'] },
    } },
  }),
  ...place({ where: 'The timeline', open: times }, {
    clip: { label: 'Clip', how: 'Plays a piece of a recording at its place in time. Press it to choose it, and drag it to move it.', words: ['piece', 'item', 'region', 'recording'], parts: {
      move: { label: 'Move a clip', how: 'Makes a clip play earlier or later. Drag it to the side, or up or down to another lane.', picture: 'move', words: ['drag', 'shift', 'place'] },
      trim: { label: 'Trim a clip', how: 'Makes a clip shorter or longer. Drag one of its ends: what you cut off is kept, and comes back when you drag the end out again.', picture: 'trim', words: ['shorten', 'lengthen', 'extend', 'crop'] },
      'trim-start': { label: 'Start at the playhead', how: 'Cuts off what the chosen clip plays before the playhead.', keys: '{trim-in}', first: 'Choose the clip first, and put the playhead in it.', words: ['trim', 'shorten', 'top'] },
      'trim-end': { label: 'End at the playhead', how: 'Cuts off what the chosen clip plays after the playhead.', keys: '{trim-out}', first: 'Choose the clip first, and put the playhead in it.', words: ['trim', 'shorten', 'tail'] },
      copy: { label: 'Copy a clip', how: 'Puts another one like it right after it.', keys: '{duplicate}', first: 'Choose the clip first.', picture: 'copy', words: ['duplicate', 'double', 'repeat'] },
      remove: { label: 'Delete a clip', how: 'Takes the chosen clip away and leaves its place empty.', keys: '{remove}', first: 'Choose the clip first.', words: ['remove', 'erase', 'clear'] },
      ripple: { label: 'Delete and close up', how: 'Takes the chosen clip away and closes the gap: what comes after it moves earlier.', keys: '{close}', first: 'Choose the clip first.', picture: 'ripple', words: ['ripple', 'gap', 'remove'] },
      fade: { label: 'Fade a clip', how: 'Lets a clip come up slowly at its start, or go away slowly at its end. Drag the round dot at that end towards the middle.', first: 'Choose the clip first, so that its dots are there.', picture: 'fade', words: ['in', 'out', 'smooth', 'dissolve'] },
      level: { label: 'Level of a clip', how: 'Makes one clip louder or softer. Drag the line across it up or down.', picture: 'level', words: ['too loud', 'too quiet', 'turn down', 'voice', 'music', 'volume', 'gain', 'loud', 'louder', 'quiet', 'softer'] },
      mute: { label: 'Mute a clip', how: 'Silences the chosen clip and keeps it in its place. Do it again to hear the clip.', keys: '{mute}', first: 'Choose the clip first.', words: ['silence', 'disable', 'off'] },
      name: { label: 'Name a clip', how: 'Gives the chosen clip another name.', keys: 'f2', first: 'Choose the clip first.', words: ['rename', 'label', 'title'] },
    } },
  }),
  ...place({ where: 'Video, the bar over the timeline', open: video }, {
    razor: { label: 'Razor', how: 'Cuts a clip in two at the place where you press it.', keys: 'c', after: 'Choose Select again to move the pieces.', picture: 'split', words: ['cut', 'blade', 'knife', 'split', 'divide'] },
    slip: { label: 'Slip', how: 'Changes which part of its recording a clip plays, while the clip stays where it is and as long as it is. Drag inside the clip to the left or to the right.', keys: 'y', after: 'Choose Select again to move clips.', picture: 'slip', words: ['inside', 'content', 'offset'] },
    split: { label: 'Split', how: 'Cuts the chosen clip in two at the playhead. With nothing chosen, it cuts every clip that is there.', keys: '{split}', after: 'Delete a piece, or drag its end.', picture: 'split', words: ['cut', 'divide', 'separate', 'razor'] },
    snap: { label: 'Snap', how: 'Makes edges meet as you drag: a clip jumps to the playhead, to a mark or to the next clip when it comes near.', keys: 'n', words: ['magnet', 'align', 'grid', 'stick'] },
    'zoom-out': { label: 'Zoom out', how: 'Shows more time at once, so that every clip looks shorter.', keys: 'mod+-', words: ['smaller', 'overview', 'wider'] },
    fit: { label: 'Fit in view', how: 'Shows the whole video at once, from its start to its end.', keys: 'shift+z', words: ['all', 'zoom', 'whole', 'everything'] },
    'zoom-in': { label: 'Zoom in', how: 'Shows less time at once, so that every clip looks longer and a small cut is easy to make.', keys: 'mod+=', picture: 'zoom', words: ['closer', 'larger', 'magnify'] },
  }),
  ...place({ where: 'Video, the timeline', open: video }, {
    timeline: { label: 'Timeline', how: 'Shows the whole video from left to right, with a lane for each kind of thing in it. Press the ruler at its top to go to a time.', words: ['tracks', 'sequence', 'arrangement', 'ruler', 'playhead'], parts: {
      'range-start': { label: 'Start a range', how: 'Makes the playhead the start of a range, which is a part of the time you want to work on.', keys: '{range-in}', after: 'Go to where the part ends, and end the range there.', picture: 'range', words: ['in', 'part', 'selection'] },
      'range-end': { label: 'End a range', how: 'Makes the playhead the end of a range.', keys: '{range-out}', words: ['out', 'part', 'selection'] },
      'range-clear': { label: 'Clear the range', how: 'Takes the range away. The clips in it stay as they are.', keys: '{range-clear}', words: ['remove', 'none'] },
      'choose-all': { label: 'Choose all clips', how: 'Chooses every clip on the timeline, to move or delete them together.', keys: '{choose-all}', words: ['select', 'everything'] },
      taller: { label: 'Taller lanes', how: 'Makes every lane taller, to see more of the pictures and the sounds in it.', keys: '{lanes-taller}', words: ['height', 'tracks', 'bigger'] },
      lower: { label: 'Lower lanes', how: 'Makes every lane lower, to have more of them in view.', keys: '{lanes-lower}', words: ['height', 'tracks', 'smaller'] },
    } },
    mark: { label: 'Mark', how: 'Keeps a moment you want to find again; a new one comes at the playhead. Press a mark to go there, drag it to move it, and press it twice to name it.', keys: '{mark}', picture: 'mark', words: ['marker', 'flag', 'cue', 'chapter', 'bookmark'] },
    lane: { label: 'Lane', how: 'Holds one kind of thing, such as the titles or the voice. The buttons beside its name hide it, silence it or play it alone.', words: ['track', 'row', 'layer'], parts: {
      hide: { label: 'Hide a lane', how: 'Takes what is in the lane off the picture. Nothing is deleted: press the eye again to have it back.', words: ['eye', 'show', 'visible', 'track'] },
      mute: { label: 'Mute a lane', how: 'Silences all that is in the lane. Press M again to hear it.', picture: 'mute', words: ['silence', 'quiet', 'off', 'track'] },
      solo: { label: 'Solo a lane', how: 'Plays this lane alone: the others are silent until you press S again.', picture: 'solo', words: ['hear only', 'alone', 'only', 'isolate', 'track'] },
      height: { label: 'Height of a lane', how: 'Makes one lane taller or lower. Drag its lower edge.', words: ['taller', 'bigger', 'track'] },
      fold: { label: 'Fold a lane', how: 'Makes the lane of the chosen clip as low as it goes, to leave room for the others. Do it again to open the lane.', keys: '{lane-fold}', words: ['collapse', 'minimise', 'track'] },
      name: { label: 'Name a lane', how: 'Gives a lane another name. Press its name twice and type.', words: ['rename', 'label', 'track'] },
    } },
  }),

  // The sound of a voice, and the mixer.
  ...place({ where: 'Sound, the effects above the mixer', open: voice }, {
    preset: { label: 'Preset', how: 'Sets all the effects of the voice at once. The arrows at its sides go to the one before and the one after.', after: 'Change any of the effects by hand.', words: ['settings', 'template', 'style'] },
    eq: { label: 'EQ', how: 'Makes some tones louder and others softer, from the low ones at the left to the high ones at the right. Drag a number to the side to choose the tone, and up or down to make it louder or softer.', words: ['equaliser', 'equalizer', 'bass', 'treble', 'frequency', 'tone'], parts: {
      width: { label: 'Width of a tone', how: 'Sets how many tones beside its own a number changes too. Turn the wheel over the number.', words: ['q', 'narrow', 'wide', 'bandwidth'] },
      flat: { label: 'Make a tone flat', how: 'Puts a number back at 0, where it changes nothing. Press the number twice.', words: ['reset', 'zero', 'neutral'] },
    } },
    compressor: { label: 'Compressor', how: 'Makes a voice even, by turning down what is loud. Drag the bend in the line to set how loud that is, and the end of the line to set how much it is turned down.', words: ['dynamics', 'even', 'threshold', 'ratio', 'loudness'] },
    attack: { label: 'Attack', how: 'Sets how fast a loud sound is turned down. A longer time leaves the start of each word clear.', words: ['speed', 'compressor', 'punch'] },
    release: { label: 'Release', how: 'Sets how fast the sound comes back after a loud one. A longer time is calmer.', words: ['speed', 'compressor', 'recover'] },
    'compressor-mix': { label: 'Mix of the compressor', how: 'Sets how much of the evened voice you hear beside the voice as it came in. At 100 you hear only the evened one.', words: ['wet', 'dry', 'parallel', 'amount'] },
    tape: { label: 'Tape', how: 'Makes the voice sound as if it was recorded on tape: fuller, softer at the top, and never quite steady.', words: ['saturation', 'analog', 'warm', 'vintage'] },
    drive: { label: 'Drive', how: 'Sets how hard the sound goes onto the tape. More of it is fuller, and then rough.', words: ['saturation', 'distortion', 'gain'] },
    wow: { label: 'Wow', how: 'Lets the pitch drift up and down slowly, as when a tape does not run evenly.', words: ['flutter', 'wobble', 'pitch', 'drift'] },
    'tape-age': { label: 'Age of the tape', how: 'Sets how worn the tape is. An old one is duller and has more noise.', words: ['wear', 'old', 'worn', 'noise'] },
    space: { label: 'Room', how: 'Lets the voice sound in a room. Drag the dot to the side for a wider room, and up for a deeper one.', words: ['reverb', 'space', 'hall', 'echo'] },
  }),
  ...place({ where: 'Sound, above the mixer. Ambient, Chain under the room', open: sounds }, {
    chain: { label: 'Chain of effects', how: 'Shows what a sound goes through, from left to right. Each effect hears what the one before it made.', words: ['rack', 'devices', 'plugins', 'inserts'], parts: {
      power: { label: 'Effect on or off', how: 'Takes an effect out for a moment, so that you hear the sound with it and without it. Press the power sign beside its name.', picture: 'power', words: ['bypass', 'disable', 'compare', 'light'] },
      order: { label: 'Order of the effects', how: 'Changes which effect the sound meets first. Drag an effect by its name to another place.', words: ['move', 'reorder', 'before', 'after'] },
      fold: { label: 'Fold an effect', how: 'Makes an effect narrow, to leave room for the others. Press the arrow at its right end, and press it again to open it.', words: ['collapse', 'hide', 'minimise'] },
    } },
  }),
  ...place({ where: 'The mixer, in Sound and in Ambient', open: sounds }, {
    mixer: { label: 'Mixer', how: 'Sets how loud each sound is beside the others. Every sound has a strip, and all of them go into the last one at the right.', words: ['mix', 'console', 'balance', 'faders'] },
    strip: { label: 'Strip', how: 'Sets one sound of the mix: between left and right with the round knob, and its level with the fader. Press its name to choose it.', words: ['channel', 'track'], parts: {
      level: { label: 'Level of a strip', how: 'Sets how loud a sound is. Drag the fader up for louder and down for softer; at 0 it is as it was recorded.', picture: 'level', words: ['too loud', 'too quiet', 'turn down', 'voice', 'music', 'volume', 'fader', 'gain', 'loud', 'louder', 'quiet', 'softer'] },
      pan: { label: 'Left and right', how: 'Puts a sound nearer to the left or the right speaker. In the middle it comes from both.', words: ['pan', 'balance', 'stereo', 'side'] },
      mute: { label: 'Mute a strip', how: 'Silences a sound and keeps its level. Press M again to hear it.', picture: 'mute', words: ['silence', 'off', 'quiet'] },
      solo: { label: 'Solo a strip', how: 'Plays a sound alone: the others are silent until you press S again. Press S on more strips to hear those together.', picture: 'solo', words: ['hear only', 'alone', 'only', 'isolate'] },
      record: { label: 'Ready to record', how: 'Says that the next recording goes onto this strip. Press the dot again to take that back.', words: ['arm', 'armed', 'input'] },
      order: { label: 'Order of the strips', how: 'Puts a strip in another place. Drag it by the coloured edge at its top.', words: ['move', 'reorder'] },
      name: { label: 'Name a strip', how: 'Gives the chosen strip another name.', keys: 'f2', first: 'Press the name of the strip first.', words: ['rename', 'label'] },
    } },
    main: { label: 'The whole mix', how: 'Takes in every strip, last of all. Its fader sets how loud all of it is together.', words: ['main', 'master', 'output', 'volume', 'loudness'] },
  }),
  ...place({ where: 'Sound, the mixer', open: voice }, {
    inserts: { label: 'Effects of a strip', how: 'Lists what the sound of a strip goes through, from the top down. Press a power sign to hear the sound without that effect.', picture: 'power', words: ['inserts', 'plugins', 'chain'] },
    send: { label: 'Send to the room', how: 'Sets how much of a sound also goes to the strip Room, where several sounds share one room.', first: 'Make the mixer higher first: drag the line above it up.', words: ['reverb', 'aux', 'bus', 'space'] },
    'room-strip': { label: 'Room for all strips', how: 'Holds the room that the strips share. Its fader sets how loud that room is, for all of them at once.', after: 'Set how much each sound sends to it, with Room on its own strip.', words: ['reverb', 'return', 'bus', 'space'] },
  }),

  ...place({ where: 'Sound, beside the mixer. Ambient, under the list at the left', open: sounds }, {
    info: { label: 'Info', how: 'Explains what you point at or press, always in the same place.', words: ['help', 'explain', 'what'] },
  }),

  // The room of ambient sounds.
  ...place({ where: 'Ambient, the list at the left', open: room }, {
    browse: { label: 'Samples, chains, effects', how: 'Changes what the list shows: single sounds, effects that belong together, or single effects.', words: ['tabs', 'browser', 'library'] },
    'open-sounds': { label: 'Open the sounds', how: 'Opens the list of sounds in a panel at the left.', where: 'Ambient, the bar over the room, in a narrow window', first: 'Make the window narrow first. In a wide one the list is always there.' },
    origin: { label: 'Where sounds come from', how: 'Shows the sounds that came with the app, the ones you made, or what you recorded.', words: ['factory', 'made', 'takes', 'own'] },
    'find-sound': { label: 'Search the sounds', how: 'Shows only the sounds that have every word you type in their name.', keys: 'mod+f', words: ['find', 'filter', 'samples'] },
    kinds: { label: 'Kinds of sounds', how: 'Shows only one kind of sound, such as the drones. Press more of them to see those too, and press one again to leave it out.', words: ['filter', 'drone', 'pad', 'texture', 'hit', 'melodic'] },
    sounds: { label: 'Sounds', how: 'Lists the sounds you can lay in the room. Paint lays the one you choose here.', after: 'Choose Paint, and drag over an empty place in the room.', words: ['samples', 'library', 'instruments', 'brush'], parts: {
      star: { label: 'Star a sound', how: 'Marks a sound you like, so that you see it at once in the list. Press the star at the end of its line.', words: ['favourite', 'favorite', 'like', 'keep'] },
    } },
    chains: { label: 'Chains', how: 'Lists effects that belong together, each set under one name.', words: ['presets', 'sets', 'racks'] },
    effects: { label: 'Effects', how: 'Lists every effect by itself.', words: ['devices', 'plugins', 'echo'] },
  }),
  ...place({ where: 'Ambient, the bars over the room', open: room }, {
    key: { label: 'Key', how: 'Sets which notes belong to the piece. The chords and the keyboard keep to them.', words: ['scale', 'notes', 'tuning', 'minor', 'major'] },
    agent: { label: 'Agent', how: 'Opens a place to ask for sounds and changes in words. It works with the same controls as you do.', words: ['assistant', 'ai', 'chat', 'ask'] },
    export: { label: 'Export', how: 'Makes a sound file of the piece, to keep or to send.', words: ['render', 'save', 'bounce', 'download', 'share'] },
    paint: { label: 'Paint', how: 'Lays the chosen sound in the room. Drag over an empty place for as long as you want to hear it: higher up is near, and lower down is far away.', keys: 'b', picture: 'paint', words: ['draw', 'brush', 'add', 'pencil', 'lay'] },
    erase: { label: 'Erase', how: 'Takes sounds out of the room. Press one, or drag across several.', keys: 'e', picture: 'erase', words: ['delete', 'remove', 'rubber', 'clear'] },
    automate: { label: 'Automate', how: 'Changes only the level lines in the clips, so that no clip moves by mistake. Press a line and pull it up or down, and a point stays there.', keys: 'a', after: 'Press a point twice to take it away.', picture: 'key', words: ['automation', 'keyframe', 'envelope', 'line', 'volume'] },
    length: { label: 'Length', how: 'Sets how long the piece is, in seconds. After that it begins again.', words: ['duration', 'seconds', 'loop'] },
    depth: { label: 'Depth', how: 'Sets how much you hear that a sound is far away. At 100 the lower rows are softer and duller, and at 0 all rows sound the same.', words: ['distance', 'far', 'near', 'space'] },
    vibe: { label: 'Vibe', how: 'Sets how much room, wear and noise there is over the whole piece. At 0 it is clean.', words: ['mood', 'character', 'amount', 'atmosphere'] },
    age: { label: 'Age', how: 'Lets a sound you do not touch sink away, by this many rows each time the piece begins again. With Keep, every sound stays where you put it.', words: ['fade', 'decay', 'sink', 'evolve'] },
    seed: { label: 'Seed', how: 'Sets the number that everything left to chance comes from. The same number gives the same piece each time; the die takes another one for you.', words: ['random', 'chance', 'dice', 'variation'] },
  }),
  ...place({ where: 'Ambient, the room', open: room }, {
    room: { label: 'The room', how: 'Shows every sound in time from left to right, and how near it is: what is at the top is close to you.', after: 'Drag a sound up or down to bring it nearer or take it further away.', words: ['timeline', 'field', 'arrangement', 'canvas'], parts: {
      loop: { label: 'Part that repeats', how: 'Sets which part of the piece plays again and again. Drag the bar over the ruler, or one of its ends.', picture: 'loop', words: ['loop', 'cycle', 'length'] },
    } },
    line: { label: 'Level line', how: 'Makes a sound louder and softer while it plays. Press the line and pull it up or down, and a point stays there.', after: 'Drag a point to move it, or press it twice to take it away.', picture: 'key', words: ['volume', 'automation', 'envelope', 'curve', 'point'] },
    row: { label: 'Row of the room', how: 'Holds the sounds that are equally far away. Near is at the top, and each row under it is softer.', words: ['lane', 'depth', 'distance', 'track'] },
  }),
  ...place({ where: 'Ambient, under the room', open: room }, {
    under: { label: 'Mix, chain, keys', how: 'Changes what stands under the room: the mixer, the effects of one sound, or a keyboard to play on.', words: ['tabs', 'panel'] },
    mic: { label: 'Microphone', how: 'Brings what a microphone hears into the mix. It works once a microphone is connected.', words: ['mic', 'input', 'voice', 'sing'] },
    echo: { label: 'Tape echo', how: 'Repeats a sound, softer each time, as a loop of tape does.', words: ['delay', 'repeat'] },
    'echo-time': { label: 'Time of the echo', how: 'Sets how long it takes before a sound comes back. Turn it while you listen, and the pitch of the repeats bends.', words: ['delay', 'gap', 'speed'] },
    repeats: { label: 'Repeats', how: 'Sets how much of each echo comes back once more. Near 100 it goes on for very long.', words: ['feedback', 'echo', 'delay'] },
    wobble: { label: 'Wobble', how: 'Lets the pitch of the echoes drift, as on a worn tape.', words: ['wow', 'flutter', 'pitch', 'echo'] },
    'echo-mix': { label: 'Mix of the echo', how: 'Sets how loud the echoes are beside the sound itself.', words: ['wet', 'dry', 'amount'] },
    shimmer: { label: 'Shimmer', how: 'Puts a sound in a very long room where it comes back higher each time.', words: ['reverb', 'octave', 'hall', 'space'] },
    up: { label: 'Up', how: 'Sets how much higher the sound comes back each time, in semitones. At 12 it is an octave.', words: ['pitch', 'interval', 'shimmer', 'transpose'] },
    tail: { label: 'Tail', how: 'Sets how long the room goes on after the sound has stopped.', words: ['decay', 'length', 'reverb', 'shimmer'] },
    glow: { label: 'Glow', how: 'Sets how much of the higher sound there is. At 0 it is an ordinary room.', words: ['amount', 'mix', 'shimmer'] },
    drift: { label: 'Drift', how: 'Goes up and down slowly by itself, so that a sound keeps changing. Press one of the shapes to choose how it moves.', words: ['lfo', 'modulation', 'wave', 'movement'], parts: {
      rate: { label: 'Rate of the drift', how: 'Sets how fast it goes up and down.', words: ['speed', 'lfo', 'frequency'] },
      depth: { label: 'Depth of the drift', how: 'Sets how far it goes up and down.', words: ['amount', 'lfo', 'range'] },
      sync: { label: 'Sync to the beat', how: 'Ties the drift to the beat, so that it goes up and down in time with the piece.', words: ['tempo', 'bpm', 'lfo'] },
    } },
    vinyl: { label: 'Vinyl', how: 'Makes a sound as if it came from an old record.', words: ['lp', 'crackle', 'turntable', 'vintage'] },
    dust: { label: 'Dust', how: 'Sets how much the record crackles.', words: ['crackle', 'pops', 'noise', 'vinyl'] },
    wear: { label: 'Wear', how: 'Sets how worn the record is. A worn one is duller.', words: ['old', 'dull', 'vinyl'] },
    hum: { label: 'Hum', how: 'Sets how loud the low hum of the record player is.', words: ['rumble', 'noise', 'vinyl'] },
    keyboard: { label: 'Keyboard', how: 'Plays notes, with the pointer, with your fingers, or with the letters that stand on it. The lower you press, the louder the note.', words: ['piano', 'notes', 'midi'] },
  }),

  // The controls themselves. What each of them does there, it says of itself.
  ...place({ where: 'Controls, the list at the left', open: list }, {
    'find-control': { label: 'Find a control', how: 'Shows only the controls that have what you type in their name.', words: ['search', 'filter', 'component'] },
    controls: { label: 'All controls', how: 'Lists every control there is, by what it is for. Press one to try it at the right.', words: ['components', 'elements', 'gallery', 'catalogue'] },
    'open-controls': { label: 'Open the list', how: 'Opens the list of controls in a panel at the left.', where: 'Controls, the bar at the top, in a narrow window', first: 'Make the window narrow first. In a wide one the list is always there.', words: ['controls', 'panel'] },
  }),
};
