---
'@kieranklaassen/live-mix': patch
---

`Workers.run` of `./headless` is told which samples of a job nobody needs afterwards: `gives`, in its
third argument, which is a `JobAsked` now. The `Pool` of `./node` hands their memory to the thread that
does the job, where it made a copy. Workers of your own can leave `gives` alone.
