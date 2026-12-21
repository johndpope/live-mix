---
'@kieranklaassen/live-mix': minor
---

Beside a host's preset picker a plate's tools stand in a row of their own just
above the foot (`lm-plate__tools--above`) instead of over the end of the name.
The name stays whole while the plate is pointed at or in hand; with the tools
over it, most names went blank. **Breaking:** the class `lm-plate__lead` is gone. The name,
`lm-plate__name`, stands in `lm-plate__foot` itself, and the tools beside a preset picker have the
class `lm-plate__tools--above`.
