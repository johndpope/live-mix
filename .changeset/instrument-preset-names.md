---
'@kieranklaassen/live-mix': patch
---

Two presets and one mode have new names. The first preset of `string-machine` is now "Ensemble strings", the first of `bowed-string` is "Sustained swell", and the value 1 of that instrument's Mode reads "Sustain". A saved piece or patch that names a preset as it was called before still loads the same sound, since the devices list the old names in `formerPresets`.

- `string-machine`: the preset "Solina" is now "Ensemble strings".
- `bowed-string`: the preset "Ebow swell" is now "Sustained swell", the mode "Ebow" reads "Sustain", and the descriptions speak of a sustainer. The mode keeps its value, 1.
- Both old preset names are in the devices' `formerPresets`, so a saved piece or patch that names one still loads the same sound. The bank and the two pack presets that loaded them name the new ones.
