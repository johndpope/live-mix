---
'@kieranklaassen/live-mix': minor
---

A control moves over a whole piece, and by an LFO. `"moves"` stands on a part, a group, a
space and the mix as it does in a section, and goes from the first beat to the last there. A
way between two values is straight or bends (`"ease-in"`, `"ease-out"`, `"ease"`) or goes in
steps, and it bends as it is heard: in octaves where the control is a frequency, in decibels
where it is a level. An LFO is written `{"lfo": "sine", "every": 8, "from": 400, "to": 2000}`,
with seven waves, among them `"random"` and `"drift"`; its speed is in beats and follows the
tempo, or in rounds a second (`"hz"`). Its two ends may move as well, so a filter opens over
a minute while it breathes. Where that makes a section louder one time than another, the
report has both: `-22.0 to -14.5`. Where it leaves a section silent, the report names what
does. Moves written before go through the same samples as they did.
