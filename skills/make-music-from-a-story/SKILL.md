---
name: make-music-from-a-story
description: Makes a piece of music that tells something from its first note to its last, for one piano, a few players or a beat with recordings, as a WAV file. Use it when someone wants music that tells a story, the score of a film that does not exist, or a memory, a person or a place in music, when a piece is to have a beginning and an end, and when they say of one that it sounds mechanical or goes nowhere. Not for a track that keeps a floor moving, a sound logo, a bed under speech or a loop for a game. The skill make-music has pages for those.
license: MIT
compatibility: Needs the tools of Live Mix, as an MCP server or as the command live-mix, which runs on Node 22 or newer.
---

# Make music from a story

A story first, then one tune that lives through it.

<!-- getting the tools -->

## Get the tools

Look for `music_guide` among your tools. Its name can have more in front of it. If it is there, so are all the others, and you go on below.

If it is not, try the command. It has every tool by its name, and prints what the tool answers, or with `help` what it takes:

```sh
live-mix --version
live-mix find-sounds text="rain on a roof"
live-mix help make-music
```

What is too long for a line goes into a file as JSON: `live-mix make-music piece.json`, where the file holds `{"piece": {…}}`.

A long piece or a whole game takes minutes to make, so give such a command ten of them, or let it run in the background. Where it is ended before it is done, nothing that you wrote is lost: `live-mix make-music from=first-light@draft` goes on from a piece called "First light", and the same bake sent again makes only the rest.

If neither is there, ask the person whether you may install it, and where. It runs on their computer and needs Node 22. The second line builds it from its repository, which takes a minute or two and 2 GB of memory. Give it a folder of its own, outside of any project:

```sh install
mkdir live-mix-program && cd live-mix-program && npm init -y
npm install --allow-git=root github:kieranklaassen/live-mix
./node_modules/.bin/live-mix --version
```

If npm says that a script of it was blocked, leave that so: it has run by then. From then on type the command with its place, as in the last line, and not `npx live-mix`, which asks npm for a name that is not this program's. If they would rather not, say that you cannot make any sound without it, and stop there.

<!-- /getting the tools -->

Nobody who listens gets to read the story. They hear one song, and each time it comes back it is sung differently, for a reason that only you know. So what happens in the story happens to the tune. A new sound for every scene is a row of pictures and not a piece.

## The way

1. **What it is for**, how long, what plays it, and what the person said of earlier pieces: `keep_verdict` with `{}`, and a `taste.md` beside their music: nothing in its last line comes again. If it is about somebody or some place of theirs, ask for one small thing that happened there, and what could be heard. If nobody answers, make one up and say so at the end.
2. **A story**, ten sentences or a page, the best of eight situations ([story-scenes](references/story-scenes.md)), and under it one line: what one hears happen. If recordings carry the piece, find a phrase in them that somebody plays and one can hum: `read_notes` shows its line ([recordings](../make-music/references/recordings.md)). Then the story comes out of what that phrase does: it waits, it breaks off. Go on when one can hear with eyes shut where it turns.
3. **A table of its scenes**, with the columns of [story-scenes](references/story-scenes.md). Go on when each line says what happens to the tune there and what one waits for, and the last one what is different for good. Draw how loud the scenes are as one line: not soft, loud, soft, unless the story has no other.
4. **A tune**, the best of three or the phrase that you found. It lies where the instrument sings, so play all its keys first: [notation](../make-music/references/notation.md), also for how to write it. Then **the whole piece as two lines**: the tune, and the one thing that turns (a pulse, a figure, a low note). Each scene is a section with these two in it, their rests, and nothing else: [document](../make-music/references/document.md). Go on when four notes are enough to know the tune, the sections are as long as your table says, and the turn is there in these two alone.
5. **The first verse and its return**, 30 to 60 s, made at `"loudness": -24` and measured: [story-for-piano](references/story-for-piano.md), [story-with-a-beat](references/story-with-a-beat.md), or [orchestra](../make-music/references/orchestra.md) for other players. Go on when no two notes rub and the report has the sections in the order of your table, from soft to loud. How to read it: [checking](../make-music/references/checking.md).
6. **All of it**, roughly. Read table and notes side by side: what a line promises stands in the notes. Go on after the third version, ready or not. What a listener will miss is missing in the first one already: polish does not bring it.
7. **Ten answers of a stranger**: [story-listeners](references/story-listeners.md). Go on when they can hum it, say what turned and where, and that it ended.
8. **The scenes that lost them, written anew.** What held them stays note for note. Then another stranger, once.
9. **The same notes, played**: strengths, time and pedal ([performing](../make-music/references/performing.md)), then [mixing](../make-music/references/mixing.md) and a ready chain on the whole ([mastering](../make-music/references/mastering.md)), for one piano what its page names.
10. **The file with the person.** Say that it has a story, and ask what they heard happen before you tell it. Keep a line in `taste.md`: who, what was done to the tune, key, meter, turn, end, where it was loudest.

If you can start other agents, one is the stranger, who has seen neither story nor table, one says which of the eight situations can be heard, and two write steps 4 and 5: keep the better.

## Steps 2 to 4, once

> This morning the tent opened by itself, in one second, and everybody clapped. All day it was the biggest on the beach. Now the beach is empty, and it has to go back into a bag no bigger than a pillow. He folds it in half. He folds it again and puts a knee on it, and it is small enough. With one hand he feels for the bag, and it opens. The second time it opens with the zip half shut. He sits down and reads the label. Three moves later the bag is full, and nobody speaks until they are on the motorway. Then, behind the back seat, it opens, as far as the roof lets it.

The line under it: something is made smaller and smaller, and does not stay so. What turns is the flight, which stood alone at the start. Four columns of the table:

| Scene, seconds | What happens to the tune                 | What one waits for | Loud  |
| -------------- | ---------------------------------------- | ------------------ | ----- |
| morning, 4     | it flies up: twelve notes in one second  | what that was      | more  |
| beach, 33      | sung twice; the low hand ends the second | that it flies up   | most  |
| empty, 8       | its first line, alone and dry            | the other hand     | less  |
| fold, 8        | its second line lies on its first        | how small it gets  | less  |
| again, 5       | its four quarters at once                | the same           | least |
| knee, 5        | the notes of its first line in one chord | that it flies up   | less  |
| opens, 4       | it flies up, two steps higher            | who gets it in     | more  |
| zip, 13        | low and in a hurry, until it flies up    | that it stays shut | more  |
| label, 10      | soft strokes: five notes, three, one     | that it flies up   | less  |
| road, 24       | whole once more, by the low hand, tired  | the same           | less  |
| behind, 12     | it flies up five notes and stays there   | nothing more       | more  |

```notes
A3:.5 C#5:2.5 B4:1 A4:.5 F#4:1 E4:.5 F#4:1.5 E4:1 C#4:.5 B3:1.5 A3:1 r:.5
C#4:.5 E5:2.5 D5:1 C#5:.5 A4:1 G#4:.5 A4:1.5 G#4:1 E4:.5 D4:1.5 C#4:1 r:.5
```

A major, 12/8, tempo 100. One knows it by its reach, a tenth, as wide as the tent. The second line is the first one two steps higher, so both can sound at once.

In yours nothing is folded, in another key and meter. Six ideas come first to whoever writes here: a last note held back until the end or changed for another, a stranger who comes to help, the first scene or the first sound once more as the last, something done for years that once goes otherwise, a question that nobody answers, a door that lets the music out. Have one of them at most.
