---
'@kieranklaassen/live-mix': minor
---

A change that names an effect keeps what it does not say of it, also where that effect stands alone in a list: `"effects": {"device": "tape", "params": {"drive": 0.4}}` turns one knob, where the preset and the other knobs were lost before. **Breaking:** the id of an effect in the place of a sound, such as `"sound": "tape"`, is refused unless a sound is called that too. Before, a sound with that word in it was played. Name a sound there, and write the effect in `"effects"`.

An effect mostly stands alone in its list. `"effects": {"device": "tape", "params": {"drive": 0.4}}` over `[{"device": "tape", "preset": "Hot glue", "params": {"drive": 0.7, "hiss": 0}}]` turns the one knob, where the preset and `hiss` went without a word before. Another device takes both with it, and so does one that takes the place of several effects: either is told. A slip in its name, such as `taep`, takes nothing with it. It is the same for a part, a group, a space, a mix, a sound effect and a layer of one.

A name with a dash in it that is one letter from the id of something that ships is that one, whatever its words say: `fluttering-times` plays `fluttering-tines`, and `trainn-horn` plays `train-horn`, where both were refused before. Of two words the one with that letter has to be nothing that sounds by itself, so a `metal-bass` is no `metal-bars`. The id of an effect in the place of a sound, such as `tape`, is refused and said to be an effect, where a sound with that word in it was played before. One that something that sounds is called as well, such as `swell`, is still played. A piece that names a sound the library no longer has is told what helps: `find_sounds` finds one by words, and `add_sounds` with its folder takes it in again.

`describe_sounds` tells every figure that was measured of what ships and what it was counted from: how loud it is, on what pitch it is centred, how soon it is there and how long it goes on.

`fetch_sounds` says whom it asks: the host of the link, and whichever that sends it on to. The pages say when the first music of a game begins, how much memory a sound takes that is the same on both sides, how soon each kind of layer comes in, how much silence a compressor of the browser needs before the first sound of a render, and that an automation line on a setting of a WebAssembly device stands still in one.

The name of something that was made here is answered with what there is where it is like none of that: `There is nothing named "blorptangle". There is: harbour-at-six.` The names of other things were called the nearest before.

Moves that stand as an object under what they are of, as in `"keys": {"level": [-6, 0]}`, are refused with the names that would do: `"keys.level": …`. A loop whose key nobody knows is said to keep its pitch also where it is played as it is. A game is told `music over` once for each piece, where one that was let go of a second time, and sooner, was told of twice.
