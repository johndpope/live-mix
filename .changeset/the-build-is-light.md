---
'@kieranklaassen/live-mix': patch
---

An install from git takes a minute or two and 2 GB of memory. It took over five minutes and 7.3 GB,
which is more than Node gives a process on an ordinary machine. esbuild writes the scripts and
TypeScript writes the types of each source as they are. So `dist/` has a declaration for each source
that an entry's types lead to, and not one large one for each entry. Every name of every entry is
there as it was, with the type that it had.
