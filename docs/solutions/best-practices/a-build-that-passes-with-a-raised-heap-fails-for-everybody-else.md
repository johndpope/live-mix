---
title: A build that passes in a shell with a raised heap fails for everybody else
date: 2026-12-16
category: best-practices
module: package build (scripts/build.mjs)
problem_type: best_practice
component: tooling
severity: high
applies_when:
  - A build, a typecheck or an install is tried in a container or a cloud workspace that sets NODE_OPTIONS
  - The package is installed from git, so that everybody who installs it builds it
  - Declarations of many entries are bundled
tags: [build, install, memory, node-options, declarations, ci]
---

# A build that passes in a shell with a raised heap fails for everybody else

## Context

Every install of this package from git builds it. On 16 December 2026 a commit went to `main` whose build had passed many times where it was written. Eleven minutes later GitHub's own run of it had ended with "JavaScript heap out of memory", and so would every install.

The shell it was written in had `NODE_OPTIONS=--max-old-space-size=8192`, set by the workspace and by nobody in the repository. Node gives a process on such a machine about 2 GB. Bundling the declarations had grown from 5.3 GB to 7.3 GB with three new entries, and nothing in that shell could show it.

Two more things came out in the same hour, both hidden in the same way. Node's package manager ran the build twice for one install from git, and its next major version refused the documented install line altogether.

## Guidance

**Ask Node what it allows before believing a pass.** The limit is one line:

```sh
node -p "Math.round(require('v8').getHeapStatistics().heap_size_limit / 2 ** 20) + ' MB'"
```

Then run what other people run with the options that they have: `env -u NODE_OPTIONS npm install …`, in an empty folder, from the address in the README, with the version of npm that is current and not only the one that came with Node.

**A script that needs more heap gives it to itself.** A setting in a shell is no part of a package. `scripts/build.mjs` starts the writer of declarations as a process of its own with `--max-old-space-size`, and `typecheck` in `package.json` does the same for each of its five projects. With more given to the first alone, a later one ended at Node's own limit.

**Better, need less.** The bundler of declarations type-checked all of the sources once for each of fourteen entries. TypeScript itself writes the same declarations file by file, with `emitDeclarationOnly` and `noCheck`, in half a minute and 1.4 GB. The names of the relative imports are then written out to the files they mean, since `nodenext` wants them whole. An install went from 7.3 GB to 1.9 GB, and from a copy of the repository on the same disk it takes 90 s. What was compared before it went in: every exported name and its kind in all entries, the printed type of 4,393 names under two ways of resolving modules, the bytes that a page loads first, and the three apps that use the package.

**Count all of its processes together.** The first figure for the new build was 1.5 GB, the peak of its largest process, and where 2 GB were to be had it was ended by the system. The bundler of scripts runs as a process of its own for as long as the script does, and it kept 1 GB while TypeScript took 1.4 GB. `scripts/build.mjs` now ends it before the declarations begin. A peak that is written in the docs comes from a run in a memory group with that limit, which passes or is ended.

**A build that checks no types must not be the only check.** The bundler of declarations had stopped at a type error, so the release scripts had needed nothing else. They begin with `pnpm typecheck` now.

**Look at what `main` does on a machine that is not yours, right after each push to it.** The failure stood there within minutes. Nothing else would have told us before the first person who installed it.
