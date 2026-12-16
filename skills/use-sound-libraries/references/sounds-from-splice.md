# Sounds from Splice

How to find a sound on Splice, and get it once the person says yes.

Splice has its own server for agents. The person signs in with their own account, and you never ask for a password.

## Look at what they have first

What they got from Splice before lies on their computer: in `~/Splice` on a Mac, and in `Documents\Splice` on Windows. They have paid for it, so look there first. `sound_folders` names the folder if it is there, `add_sounds` reads it like any other, and `find_sounds` searches it.

## See whether you can search there

Look for `describe_a_sound` among your tools. Its name can have more in front of it. If it is not there, ask the person whether they want to connect it: they add the server `https://mcp.splice.com/mcp` to the program that you run in, and it opens a page on which they sign in. It is new and still a trial of Splice's own.

## Search, which costs nothing

`describe_a_sound` takes plain words: the instrument, how it is played, how it sounds, and what it is for. Add whether you want a loop or a single sound, the tempo from and to, and the key. Then:

- `find_similar_sounds` finds more like one of them. It can leave out what they have already.
- `find_compatible_sounds` finds what goes with one of them, and says how far each has to be moved in pitch.
- Look at the length of each. A file of three minutes can be called a single sound.
- You hear nothing, and no result says how good it is. So show the person all of them, as they are numbered and each with its link: the server asks that of you, and they can listen there. Say which three to five you would take, and why.

## Ask before every download

A download costs one credit the first time, and nothing after that. It needs a paid membership. Show what you want to get, and what it costs:

> These three, for 3 credits:
>
> 1. Dusty break, 84 BPM, 11 seconds
> 2. Felt chords, 84 BPM, D minor, 11 seconds
> 3. Open hat, 0.6 seconds
>
> Shall I get them?

Wait for a yes. It is a yes to this list and to no other. No tool tells you what they own already, so say that one of them may cost nothing.

## Fetch it at once

`download_asset` answers with a link that works for a short time. Give it to `fetch_sounds` before you do anything else:

```json fetch_sounds
{ "link": "https://example.org/the-link-it-gave-you", "name": "Felt chords 84bpm Dm" }
```

- Keep the tempo and the key in the name, as Splice says them. The library reads them there.
- Get one, fetch it, and then the next.
- The link opens the recording for whoever has it. Write it into no file, and tell the person the name of what came and where it lies.

It is now a sound of the library. In a piece, use the id that the answer gives.

## What is allowed

They may use what they got in music, films and games, also in what they sell, and may go on doing so when their membership ends. They may not hand a sound on alone or as a sample, and nobody may train a model on it. The terms are Splice's, and can change.

`share_stack` makes a page that everybody can open. Do that only when the person asks for it.
