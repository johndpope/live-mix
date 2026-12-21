---
'@kieranklaassen/live-mix': minor
---

The report of a piece says when it stands in too much room: `wet` is said where its rooms, half a second after something is played, are less than 27.5 dB softer than what is played by then, and it names the part and the room that give most of that. **Breaking:** `reportPiece` raises an error for a piece that `renderPiece` made with `onlySound` and that sends a part to a space. Leave `onlySound` out where a report is wanted.

Rooms that are still so loud half a second later let one note ring on into the next. `wet` says how loud they still are, in which section most, and which part in which room gives most of it, and is told ahead of every other remark but those of what is heard at once. An echo is no room: where one carries more so late, it is named and not counted. What a room gives back of a chord that strings or an organ still hold is not counted either. A piece and each of its sections have the figure as `rooms`, with `all` that the rooms give back and the `late` part of it. When a room gives back what it is sent is heard from a knock on it, a tenth of a second of noise, so the figure holds for a part that never rests as well. The remark finds a piece that drowns, and is silent about rooms that are only longer than somebody likes: of five finished pieces whose owner had called the rooms too much it names one. Every sample of a piece and every other figure of its report are as they were.

The remark comes with a change that takes it away: a smaller room, and not none. The room is made shorter where its device says how long it rings, and that is tried before it is named. Where half as long is not enough, or two tries still come short, its `level` goes down as well, by what is still missing. Where nothing says how long it rings only the `level` does, and where one room alone is not enough, all of them go down alike. `compareReports` says by how much the late part moved.

`renderPiece` with `onlySound` knocks on no space, so `reportPiece` raises an error for a piece made so that sends a part to one.

Three remarks say less:

- `one_bar` is not said of a drum that goes round, since that is what a groove is. It is said once of all drums where nothing changes in any of them from the first bar of a piece to its last.
- `dark` is not said of a piece in which all that plays is one kind of sound and no drum, such as a piano by itself.
- `one_touch` is not said of a bass that plays with drums, which is meant to be as even as they are.

A report is in format 9 now. One that was kept before is read as it was, and `wet` is not told as new beside it. What those three said in it and say no more is told as no longer worth a look, though nothing was changed in the piece.
