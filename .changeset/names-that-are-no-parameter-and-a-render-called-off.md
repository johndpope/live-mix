---
'@kieranklaassen/live-mix': patch
---

`limitRendered` and the registry's `ducker` take only their own parameters from what was saved. A value named `constructor` or `toString` was used as the limiter's ceiling, and one named `windowSize`, `reportHz`, `createNode` or `processorUrl` among the ducker's `params` as that option of its host. `renderPatch` looks at its abort signal before the first block as well, so a short render that was called off is no longer rendered to the end.

- `limitRendered`: a value under a name every object has (`constructor`, `toString`) was taken for the limiter's first parameter, so a saved limiter that carried one had its file limited to that value in place of its ceiling. Only the limiter's own parameters are set.
- The registry's `ducker`: a value in `params` under a name that is an option of its host took that option's place: `windowSize` set the key's window, `reportHz: 0` took the meters away, `createNode` or `processorUrl` made the device fail to build. Only the ducker's own parameters are taken from `params`.
- `renderPatch`: the abort signal was looked at only after a slice of rendering, so a render shorter than a slice, or one asked for in one go (`sliceMs: 0`), was rendered to the end for a signal that had aborted before the call or while the modules were compiled. It is looked at before the first block as well.
