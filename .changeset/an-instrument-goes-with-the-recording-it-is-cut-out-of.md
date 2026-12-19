---
'@kieranklaassen/live-mix': patch
---

A recording that was turned down takes along what is cut out of it. An instrument whose keys or
drums are stretches of one longer recording was still offered after that was rejected, since each
stretch is a sound of its own to the library. It is left out now, whether the recording was rejected
by itself or with its folder, its series or an instrument, and `allow` brings back either. One that
plays other recordings too is still offered, and whoever plays it is told once which recording was
rejected, however many stretches of it are played. A stretch that was rejected by itself leaves the
recording and its other stretches on offer. A library of your own tells which stretch is of which
recording with `known`, as `DiskLibrary` does, and one without it goes on as it is.
