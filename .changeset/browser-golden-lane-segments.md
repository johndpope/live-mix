---
'@kieranklaassen/live-mix': minor
---

An automation ramp no longer jumps in a browser. A ramp that is handed to the graph after its
segment has begun is rendered as a jump to the interpolated value, so `LaneWriter` and
`ClockLaneWriter` now hand a segment over whole as soon as the write window reaches into it. The
events are the same and come earlier, and `writtenUntilSec` stands at the end of a segment, which
can lie past the write window.

A new test in a browser found this (`browser-tests/`, `pnpm test:browser`,
`scripts/ci-local.sh --browser`, the CI job `browser`). Headless Chrome renders a scripted session
through the real engine, its worklets and its WASM on an `OfflineAudioContext`, then plays it live
and takes the master down through the recorder worklet. The real schedule has to equal the one that
the tests in Node hold, and what was played live has to match the render in loudness and spectrum.
The playground is opened there as well.

`segmentEndAfter(lane, sec)` is exported from `ParamLane`.
