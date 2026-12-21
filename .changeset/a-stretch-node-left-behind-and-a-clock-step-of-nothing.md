---
'@kieranklaassen/live-mix': patch
---

`renderOffline`, `renderStems` and `scheduleAhead` refuse a `tickSec` of 0 or less, which hung the page, and one that is not a number, which gave a silent render. A stretch node that could not take its configuration or the channels of its sample drops what it had taken, where a stretch track left another one holding it with every try.

- `StretchSource.create`: a node that could not take its configuration or the sample's channels was left holding what it had taken, with nobody to let it go; a stretch track asks again on every tick, so each try left another. The node's buffers are dropped before the failure is thrown on.
- `renderOffline`, `renderStems`, `scheduleAhead`: a `tickSec` of 0 or less stepped the virtual clock without end and hung the page, and one that was not a number made no tick, so the render came back silent. Both are refused, as a duration of 0 already is.
