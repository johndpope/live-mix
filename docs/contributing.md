# Contributing: development, layout, CI, releasing

Solo-maintainer library, `0.x`, no support promise: it contains exactly what
its two consumers use (KD8 — every catalogue item is Core, Dream or
Maybe-never, and YAGNI applies to carrying cost, not ambition).

## Commands

```sh
pnpm install          # also builds dist/ (prepare)
pnpm test             # Vitest, Node environment (jsdom per file for React)
pnpm typecheck        # library + the motion entry without the DOM + playground + browser tests + examples; the largest of the five takes nearly 4 GB
pnpm lint             # eslint + prettier --check (docs/*.md included). In four runs, one after the other: the tests of src/headless, its code, src/dsp, and the rest. In one go they need more memory than Node allows itself
pnpm dev              # build, and again after each change in src/: the scripts within seconds, then their types
pnpm build            # the entries and the worklets with esbuild, their types with TypeScript, a copy of the wasm and of styles.css; checks no type: `pnpm typecheck` does
pnpm pack:check       # pack a tarball and verify every export resolves; optional peers stay out of `.`/`./dsp`/`./testing` and none is bundled; `./motion` imports nothing; Node's own modules stay behind `./node`; installed in an empty folder it renders a patch and a score from a script, and with `live-mix` it makes a piece, reads a folder of sounds and asks the server for one of them
pnpm test:native      # C++ device harnesses with the system compiler (CXX=g++ where c++ is a header-less clang)
pnpm build:wasm       # rebuild src/dsp/wasm/*.wasm (needs Emscripten 4.0.15)
pnpm build:faust      # regenerate cpp/faust/generated + src/dsp/devices/faust from *.dsp (builds Faust 2.88.0 into tmp/)
pnpm docs:api         # TypeDoc → docs/api (gitignored)
pnpm playground       # the demo app on http://localhost:5199/
pnpm playground:smoke # build the playground + its Playwright smoke spec in headless Chrome (screenshots)
pnpm test:browser     # the whole browser suite: real-audio render-equals-live golden + the playground smoke
node scripts/readme/shoot.mjs   # the README's pictures (docs/images/) again, with `pnpm playground` running
pnpm host:build       # the plug-in host and its two test plug-ins into tmp/plugin-host (CMake, a C++20 compiler; fetches JUCE 9.0.2)
pnpm test:host        # the host's protocol tests against that build (needs a display: xvfb-run -a on a headless machine)
pnpm check            # typecheck, lint, test, build and pack:check, one after the other: before every merge
bash scripts/ci-local.sh   # what the CI workflow runs, on your own machine; ends with a table of what passed
node scripts/measure-bank.mjs      # measures what ships and has no line in facts.gen.ts yet (below, "What ships is measured")
node scripts/measure-library.mjs   # how often a sound is labelled rightly by its sound alone; about a minute
node scripts/measure-headless.mjs  # how long a piece of three minutes takes with no browser, and how much memory; after `pnpm build`
```

`scripts/ci-local.sh` mirrors `.github/workflows/ci.yml`, but for the plug-in
host, whose two commands stand above, and for the whole browser suite, which it
runs only with `--browser`: typecheck, lint, tests, build, pack check, the API
reference, native C++ tests, Faust regeneration diffed against the committed
sources, the emsdk rebuild diffed against the committed `.wasm`, the playground
smoke spec when Google Chrome is installed (`--skip-playground` leaves it out;
`--browser` runs the whole Playwright suite with the real-audio golden instead),
and the `github:` install path (`GITHUB_TOKEN`, `--skip-git-install`). The
workflow runs on every pull request and on every push to `main`. Do not count on
it to have run: run `pnpm check` yourself.

Where a computer has no `ffmpeg`, `pnpm test` skips twenty tests and passes: the
sixteen of `src/node/__tests__/library-ffmpeg.test.ts` that have it write and read
MP3, Ogg, M4A, FLAC and WebM, and the four of `src/node/__tests__/games.test.ts` on
the sounds that a bake packs. `pnpm test:browser` skips the four of
`browser-tests/specs/baked-bank.spec.ts`, which play such files in a browser. The
machines of the workflow have none and it installs none, so all of them are skipped
there. After a change to what goes through `ffmpeg`, run them where there is one.

## Layout

```
src/
  index.ts            core entry (@module live-mix)
  core/               Engine, tracks, buses, Transport, Scheduler, Clip, SampleStore, OutputRouter, Meter, native devices, stats; wasm-routines.ts puts a few busy loops together as WebAssembly where they run
  core/devices/       Device contract, NodeDevice host + stock node devices, registry, presets, Rack/Chain, Macro maths, pdc
  core/automation/    ParamLane, LaneWriter, Automation loop, modulators, ModMatrix
  core/control/       ControlSurface, mapping table, MIDI/OSC decoders and inputs
  core/analysis/      Meter (analyser), LoudnessAnalyzer (BS.1770-4), LufsMeter (worklet host) + meter protocol
  core/render/        OfflineRenderer (renderOffline, renderStems, scheduleAhead), encode (WAV), Recorder
  core/sources/       ElementSource/ElementTrack (streaming), StretchSource (warping)
  core/time/, music/  TempoMap; Camelot and key matching
  dsp/                WasmDevice host, C ABI typings, asset resolution, device factories + param tables, registry descriptors
  dsp/devices/faust/  generated param tables for the Faust devices
  dsp/worklets/       wasm-device, ducker, meter, recorder processors → dist/worklets/*.js (one file each, no imports)
  dsp/wasm/           committed *.wasm artefacts (CI verifies they reproduce)
  react/              hooks (U24), components (U25), styles.css → dist/react/styles.css
  motion/             motion for layers of a picture, from time alone → its own entry; imports nothing outside its folder (tsconfig.motion.json compiles it without the DOM)
  visuals/            pictures that follow the music: model, styles, desk, rig, stage → its own entry; takes only the JSON types from the rest; shaders/*.glsl are loaded one by one
  score/              Score schema, operations + inverses, OperationLog, History, ScoreDocument, ScoreRenderer, renderScore
  testing/            MockAudioContext + AudioParam recorder
  wam/                WebAudioModules 2.0 host adapter → its own entry
  agent/              AgentController: tools, intents, rails and snapshot over a score; authoring/ compiles a session script to one
  native/             NativeDevice, the client of the plug-in host, Ableton Link → its own entry
  separation/         a finished track taken apart into stems → its own entry
  analysis/           what a stretch of sound measures → its own entry; arithmetic alone
  headless/           the engine with no browser → its own entry
  headless/context/   HeadlessContext: the offline audio context that renders without one of a browser
  headless/music/     the text of notes, steps and chords, read; ways to follow chords; feel
  headless/piece/     a piece: read and checked, laid out, levelled, rendered
  headless/sound/     a sound recipe: read and checked, rendered; kinds/ of layer, the bank/ of recipes that ship
  headless/game/      the sound of a game with no game: a bank made into the files that a game ships, and a script played on one
  headless/catalogue/ what ships, described and found by words; facts.gen.ts is measured (scripts/measure-bank.mjs)
  headless/sheet/     the notes of a piece and of a recording: read, told as text, written as a MIDI file
  headless/report/    what was measured of a render and which of its notes rub, in words, and its picture
  headless/faults/    what is done to a piece to make it worse on purpose, to learn what a report misses and what an ear hears
  headless/listening/ what a person is asked and what comes of the answers: reels, passages for sounds side by side, verdicts
  headless/tools/     the tools a language model is given, the same from a terminal and from a server
  library/            a person's own sounds, on the bytes of their files → its own entry: decode/, formats/ (what samplers write), instruments/ (one made of single strokes and notes), hear/ (what its samples alone tell of a sound), playing/ (which notes it plays); judge.ts weighs what the file, the name and the samples say
  game/               the sound of a game in a page: a bank, and what plays it → its own entry
  node/               what needs Node → its own entry: files, threads (pool), library/ on disk, output/ folder, mcp/ server; cli.ts and command/ are the program live-mix
native/               shell.mjs → ./native/shell; host/ is the plug-in host in C++ (JUCE)
pro-ui/               Pro UI, a copy of a commit of EveryInc/everycut that is not changed here ([pro-ui.md](./pro-ui.md)) → its own entries, by its own build
playground/           Vite demo app (not published): score-driven demo, mixer, devices, agent console, grid, bounce
examples/readme/      the README's code samples as modules, type-checked against src/ (examples/tsconfig.json), and its first piece, pinned to README.md by src/__tests__/readme-examples.test.ts
examples/pieces/, sounds/   the pieces and the sound recipes that their two pages show
examples/library/     calls with a person's own sounds in them, as sound-library.md shows them
examples/headless/    the code that the other pages on music and sound show; banks/ and scripts/ have the bank of a game and what it is rehearsed with
browser-tests/        Playwright real-audio golden (harness over /dist, Web Audio call recorder, fingerprints) + the playground smoke spec + every visual style drawn
cpp/
  common/             device_api.h (the C ABI), dsp_util.h
  devices/*/          one folder per WASM device: DSP sources (origin SHA in device.json) + the ABI shim
  faust/              *.dsp sources, generated/ C++, *.device.cpp shims
  test/               native parity harnesses
scripts/              build.mjs, build-wasm.sh, build-faust.sh, test-native.sh, check-pack.mjs, check-install.mjs (what check-pack.mjs runs where only the tarball is installed), measure-bank.mjs, measure-library.mjs, measure-headless.mjs, ci-local.sh
docs/                 this documentation; docs/api is generated
site/                 the public site (not published with the package): lessons, docs as pages, device pages; its own package.json and lockfile (docs/site.md)
.changeset/           one entry for each change that a user of the package sees
```

## Conventions

- **Entries are boundaries.** `.` and `./dsp` import nothing optional
  (`react`, `@webaudiomodules/*`, `signalsmith-stretch`); `pnpm pack:check`
  fails where one does. New device kinds or hosts with a dependency
  get their own entry (`./wam` is the precedent).
- **`./motion` stands alone.** It imports nothing from outside
  `src/motion/`, names no DOM, Web Audio or WebGL type, reads no clock and
  keeps no value between calls: `src/motion/__tests__/purity.test.ts`,
  `tsconfig.motion.json` (compiled by `pnpm typecheck` with the ES2022
  library alone) and `pnpm pack:check` (its built entry imports nothing)
  hold it to that. `scripts/build.mjs` builds it in a pass of its own, so
  it shares no chunk with the other entries. A preset's numbers are pinned by the golden tables of
  `presets.test.ts` and explained in [motion.md](./motion.md): change the
  table and the page with them.
- **`./pro-ui` stands alone too, and is not changed here.** It is worked on in
  another repository for now: [pro-ui.md](./pro-ui.md) says how a newer one is
  brought and what holds it to that.
- **`./visuals` stands beside the engine.** It imports nothing from outside
  `src/visuals/` but the JSON types, its files that work on plain values name
  no browser type, and loading it touches no `window`:
  `src/visuals/__tests__/boundary.test.ts` and `pnpm pack:check` (its built
  scripts import only each other) hold it to that. `scripts/build.mjs` builds
  it in a pass of its own, with each style's shader a script the entry loads
  when that style is first drawn: the one `import()` in `shader-sources.ts`
  is the exception to the rule below, and a new shader gets its line there.
  A style's id is saved in pieces: it is never renamed and never given
  another picture. The shaders are only made in a browser, so
  `pnpm test:browser` (`browser-tests/specs/visuals.spec.ts`) is what tells
  that a changed one still compiles and draws ([visuals.md](./visuals.md)).
- **Node stays behind `./node`.** Every other entry runs in a page too, so
  nothing they reach imports a module of Node's own: `pnpm pack:check` follows
  the imports of each built entry and fails one that does. What the headless
  half needs of a computer is handed to it, by `nodeHost()` for the tools and
  as `workers` for a render.
- **Import-safe under SSR.** No `window`, `document`, `AudioContext` or
  `import.meta.url` at module load; asset URLs resolve inside factories.
  `src/__tests__/public-entry.test.ts` imports every entry but `./react` in
  Node, and `src/react/__tests__/ssr.test.ts` and `ssr.components.test.tsx`
  import and render that one there.
- **Ramps, never steps.** Every parameter write in the library is a
  `setTargetAtTime`/ramp or an in-device smoother; the recording mocks make a
  bare `.value =` visible in a diff. The one step is a strip's or a bus's
  value given before a render begins, when no sound passes yet: it is written
  for the first sample (`ChannelStrip`, `Bus.setLevel`).
- **Real-time rules.** Nothing allocates in `process()`; WASM memory is
  fixed; denormals are flushed in software in every feedback path; scheduling
  runs on a timer, never `requestAnimationFrame`; every scheduled start is
  idempotent by key.
- **Visual = audio.** A UI that shows a value reads the DSP's own formula
  (exported helpers: `dbToGain`, `gainToDb`, `normalizeParam`, `breathLaw`,
  `renderModulator`, `startsInWindow`).
- **Additive engine changes.** Phase 0 consumers assert recorded node order
  and `AudioParam` events; new stages are opt-in and installed after the
  engine exists (limiter, meters, strips materialise lazily). A behaviour
  change in the default graph is a breaking change.
- **Exports are pinned.** `src/__tests__/public-entry.test.ts` lists every
  public name per entry; adding an export means adding a pin. Descriptor
  tables (`device-contract.test.ts`) enumerate every device kind.
- **What ships is measured.** Each device, each of its presets, each preset and
  chain of the factory bank and each sound recipe has a line in
  `src/headless/catalogue/facts.gen.ts` with how loud, how bright and how long
  it is. The tools search by these figures and tell them. After adding one, run
  `node scripts/measure-bank.mjs`, which measures what has no line yet;
  `pnpm test` fails while a line is missing. After changing how one sounds, name
  it: `node scripts/measure-bank.mjs felt-piano`.
- **What is said of a sound is held to what was played.**
  `node scripts/measure-library.mjs` renders sounds of which it is known what they
  are, gives their files numbers for names, adds them to a library and compares
  what that says of each. It ends with 1 where a floor is not held, and with
  `--misses` it lists what was wrong. Run it after a change to how a sound is
  heard or judged, and write what it prints on
  [the page](./sound-library.md#how-often-it-is-right).
- **A piece of three minutes stays under thirty seconds.** On a machine with four cores that
  does nothing else, `node scripts/measure-headless.mjs --within 30` renders and measures one
  in eight parts with the build in `dist/`, and ends with 1 where it took longer. Run it after
  a change to the render, the voices or the report, and write what it prints in
  [the table](./headless.md#speed-and-memory). It is no test, because a busy machine takes
  many times as long.
- **Style.** Prettier (`semi: false`, single quotes, width 100) and
  typescript-eslint type-checked rules; `switch` over a union ends in a
  `never` check; imports stay at the top (`import()` is an ESLint error —
  `WamDevice` and the visuals' `shader-sources.ts` carry the justified exceptions).
- **How a change gets in.** Work on a branch. Whoever has push access merges it
  into `main` without a pull request, once `pnpm check` passes, and fetches
  `main` just before, to bring it into the branch if it moved. Everybody else
  opens one pull request, for a kind of work that
  [compound.yaml](../compound.yaml) welcomes. The subject of a commit is a plain
  sentence about what the engine does now, with no `feat:` or `fix:` in front. A
  change that a user of the package sees carries a changeset. The rules
  themselves are in [AGENTS.md](../AGENTS.md).

## Adding to the docs

`docs/` is prose and Mermaid; `docs/api/` is generated by TypeDoc from the
fourteen public entries and never committed — CI uploads it as the
`api-reference` artefact per commit, `pnpm docs:api` builds it locally, and
the module pages come from the `@module` doc comments at the top of each
entry file. Reference material for a subsystem lives next to it
(`docs/score.md`, `docs/wam.md`, …); the concept pages explain and link to
it; `docs/README.md` is the map. Prettier checks Markdown, so run
`pnpm format` before pushing. The code samples in the repository README are
files under `examples/readme/`: edit the file, then paste it into the block
that follows its `<!-- example: … -->` marker — `pnpm typecheck` compiles the
files against `src/` and `pnpm test` fails when a block and its file differ. The
first piece there is held as well: it has to be right, and as long as the README says.

The pages on music and sound are held to the code further than that. A table
under a mark such as `<!-- fields: part -->`, and an example under
`<!-- example: … -->`, is read by a test: `pieces.md` and `sound-recipes.md` by
`src/headless/__tests__/docs-examples.test.ts`, and `headless.md`, `mcp.md`,
`sound-library.md` and `game-audio.md` by `src/__tests__/headless-docs.test.ts`.
An example with no mark above it is held to nothing, but for three in
`game-audio.md`: the code that a bake answers with, and two banks, which have to be
read with nothing wrong in them. Of those in JSON or in a programming language
there are 6 in `game-audio.md`: these three, a few lines of code and two
scripts in part. There are 5 in `mcp.md`: two client programs and three
messages. And there are 7 in `report.md`: a remark and six calls.
So a field, a tool or an input of one that is added is written on its page in
the same change, or `pnpm test` fails and names it. On the first two pages the
ranges and what a wrong value is told are held as well. The marks are part of
the tests: leave them where they stand. The first of the two tests also follows
the links between the files here, in `recipes/`, in the README, in
`CONCEPTS.md` and in `examples/README.md`, and fails on one that leads to no file
or to no heading. The calls that name a person's own sounds are
made as well, over made-up sounds of those names, by
`src/node/__tests__/docs-library.test.ts`.

Every file here but `docs/plans/` and `docs/solutions/` is also a page of the
public site, built from the Markdown where it lies; a link between two docs is
a link between their pages there. [site.md](./site.md) covers the site, and
`site/LESSONS.md` how a lesson is written.

## Releasing

Versioning uses [changesets](../.changeset/README.md): add one with each change
that a user of the package sees (`pnpm changeset`). While the package is `0.x`,
a change that breaks something gets a **minor** bump (KTD14), and `**Breaking:**`
stands in the first paragraph of its text, in front of what breaks. A change that
breaks nothing gets a minor or a patch bump. The apps that use it pin one commit or
one release, so a breaking change reaches an app only when somebody moves its pin.

Releases go to the public npm registry, and only releases do. On every push to
`main` the workflow `.github/workflows/release.yml` does two things:

- It opens the pull request "chore: version packages (merging it publishes to npm)", or
  brings it up to date: the next version number, and in `CHANGELOG.md` the first
  paragraph of each changeset, with a link to the whole where more follows
  (`scripts/changelog.mjs`). The link leads to the commit that the version was made from,
  since the changesets are then taken out of `.changeset/`.
- It asks npm whether it has the version that `package.json` names. Where it has not,
  as after that pull request was merged, the package is built, installed in an empty
  folder and played there (`scripts/check-pack.mjs`). Once the run is approved, that very
  file goes to npm, and the commit gets its tag and its release on GitHub.

So a release is the merge of one pull request and the approval of the run after it, and
both are Kieran's. The workflow does not run the tests. The checks of that pull request, CI
and Site, wait on its page until somebody with write access approves them, since a workflow
opened it: let them run, and merge once they have passed. Where many changesets wait, that
page leaves the changelog out. It is in `CHANGELOG.md` on the branch
`changeset-release/main`.

While a run waits for its approval, the run of the newest push waits behind it, and GitHub
cancels those of the pushes between: the newest does their work. A run that nobody approves
within 30 days fails.

Where the job `announce` fails, "Re-run failed jobs" makes the tag and the release that are
missing. "Re-run all jobs" does not: it finds the version at npm and is content. In two
cases no re-run helps, and it is done by hand, with
`gh release create v<version> --target <commit>`:

- npm took the version and its answer was lost on the way. `publish` fails then each time,
  since npm refuses the number the second time.
- `main` changed a file under `.github/workflows` while the run waited. GitHub refuses that
  tag to a workflow, and asks a person for the scope `workflow`
  (`gh auth refresh -s workflow`).

No npm token is stored anywhere. npm is told once that this workflow, in the environment
`npm` of this repository, may publish the package
([trusted publishing](https://docs.npmjs.com/trusted-publishers)), and GitHub gives the
job that publishes a short-lived proof of which workflow it is.

Consumers can pin a release, or a commit of `main` as both apps do today
(`github:kieranklaassen/live-mix#<sha>`). A merge reaches one only when its pin moves.

One repository setting has to be on (Settings → Actions → General): **Allow GitHub
Actions to create and approve pull requests**. Without it the branch
`changeset-release/main` is pushed, and the pull request is opened by hand.

### The first version

npm takes a release from a workflow only for a package that it has already. So the
first version is published by hand, once, in six steps and in this order. Steps 1, 2, 3
and 6 need Kieran's accounts. Steps 4 and 5 can be done by anybody who may push to
`main`. Until npm has the package the workflow publishes nothing and says so. The version
pull request stays unmerged until the sixth step: merged before the third, it makes the
workflow fail.

1. **The account at npm.** Log in at [npmjs.com](https://www.npmjs.com/login) as
   `kieranklaassen`, or sign up under exactly this name where npm has no such account
   yet. See in the settings of the account that two-factor authentication is on. The name
   of the package begins with the name of this account. Where the account is somebody
   else's, stop here: the package needs another name then.

2. **The environment `npm` at GitHub.** It is made in the
   [settings of the repository](https://github.com/kieranklaassen/live-mix/settings/environments/new),
   under the name `npm` and with two rules. Under "Required reviewers" enter
   `kieranklaassen` and press "Save protection rules". ("Prevent self-review" beside it
   stays off, since the run comes from Kieran's own merge.) Under "Deployment branches and
   tags" choose "Selected branches and tags", and add a rule for the branch `main`. npm
   looks at the repository and at the name of the workflow's file, and not at the branch,
   so without these rules whoever can push a branch can publish. Where the environment is
   missing, GitHub makes it at the first release, with no rule at all.

3. **Four lines in one sitting**, for a login at npm lasts two hours. They are typed in a
   folder that is no project. npm 12 needs Node 22 from 22.22.2 on, Node 24 from 24.15 on,
   or Node 26 and later (`node --version` says which one is there). `<commit>` in the third
   is the first ten characters of the newest commit of `main` on which CI has passed. With
   all forty npm 12.2.3 stops: "GitFetcher requires an Arborist constructor to pack a
   tarball".

   ```sh
   npx -y npm@12 config delete @kieranklaassen:registry
   npx -y npm@12 login
   npx -y npm@12 publish --allow-git=all --ignore-scripts=false github:kieranklaassen/live-mix#<commit>
   npx -y npm@12 trust github @kieranklaassen/live-mix --repo kieranklaassen/live-mix --file release.yml --env npm --allow-publish
   ```

   The first takes a line out of `.npmrc` that this package asked for until December 2026,
   and that would send npm to GitHub Packages.

   The third fetches that commit, builds it, which takes a minute or two and 2 GB of
   memory, and publishes the version that `package.json` names there. Before it asks for
   the approval in the browser it prints what goes out: about 3,260 files, 31.2 MB packed.
   Where it counts far fewer, the build did not run: approve nothing and stop it with
   Ctrl-C. With `--dry-run` at its end the line does all of this and publishes nothing, so
   it can be tried first. It warns twice that it found no `dist/node/cli.js`: it looked
   into the repository, where nothing is built yet, and the list has it. Where it stops
   with `ETARGET`, a package that the build needs is just being published at npm: type the
   line again a few minutes later. (With `--allow-git=root`, which is enough for an
   install, npm 12 refuses to publish from a repository.)

   The fourth tells npm which workflow publishes from then on. It prints what it is about
   to enter: the package, `release.yml`, the repository, the environment `npm` and
   `publish`. Then it waits for the approval in the browser, as the third did. Read those
   lines before you approve, since npm does not check the names, and a slip shows only at
   the first release. Ctrl-C at that point enters nothing. (Where npm was told at the first
   approval to ask no more for five minutes, it does not wait. With `--dry-run` at its end
   the line only prints.) "Trust configuration created successfully" says that it went
   through. npm also says there that anyone with write access to the repository can
   publish: the two rules of step 2 are against that. It lets the entry expire when no
   release came through it within two days. Where that is too short for steps 5 and 6, the
   fourth line can wait until step 5 is merged, with a login of its own.

4. **The tag of that commit**, which no workflow makes for this version. npm can take some
   minutes to show what was published. Until then the first line shows an error (`E404`), the
   second says "npm does not show 0.2.1 yet", and nothing is tagged. Type both again a few
   minutes later:

   ```sh
   commit="$(npm view @kieranklaassen/live-mix@0.2.1 gitHead)"
   gh release create v0.2.1 --repo kieranklaassen/live-mix --title v0.2.1 --notes "The first version on npm." --target "${commit:?npm does not show 0.2.1 yet}"
   ```

5. **The install lines**, a change that is merged into `main` as any other. It comes before
   the release of step 6, which brings the README and the skills to npm. Every page that
   installs the program from the repository installs the release from then on, with
   `npm install @kieranklaassen/live-mix@latest`. Without `@latest` npm stays with the
   repository in a folder that has the program from there. What stands beside the lines
   changes too: a release comes built, so it needs neither `--allow-git` nor 2 GB of
   memory, and has no script that npm could block. The places are the README,
   `docs/getting-started.md`, `docs/headless.md`, `docs/game-audio.md`, every `SKILL.md`,
   and two that a test holds together: `src/headless/tools/say-game-code.ts` and
   `skills/make-game-audio/references/game-code.md`. Then run `node scripts/gen-guide.mjs`.

6. **The version pull request.** The push of step 5 brings it up to date, as soon as the run
   `Release` of that push is over. On its page press "Approve workflows to run", which
   starts CI and Site. CI takes about 80 minutes. Nobody pushes to `main` from then until
   the merge, since a push makes the pull request anew and its checks wait again. Merge it
   once both have passed. The merge starts the workflow
   [`Release`](https://github.com/kieranklaassen/live-mix/actions/workflows/release.yml), and
   some minutes later that run asks for a second approval, the one of the environment `npm`
   ("Review deployments", select `npm`, then "Approve and deploy"). With it the release goes
   out, and the package's page at npm shows the new version.

   Where the fourth line of step 3 was typed two days before that approval, or longer ago,
   its entry has expired, and it is made anew first. Log in again with the second line. Then
   `npx -y npm@12 trust list @kieranklaassen/live-mix` shows the entry,
   `npx -y npm@12 trust revoke @kieranklaassen/live-mix --id <id>` takes it away, and the
   fourth line makes it anew. The same helps where the job `publish` has ended with
   `ENEEDAUTH`, which says that npm has no entry for this workflow, or one that has expired
   or names something else: "Re-run failed jobs" goes on then. The entry can also be made
   on the package's page at npm (Settings → Trusted publisher), with the environment `npm`
   and with `npm publish` among what it allows.

The first version is 0.2.1, since a test version with the number 0.2.0 lies at GitHub
Packages. npm takes a number once and never again: what is wrong in a version is mended in
the next.

## Never

From the plan's hand-off: no deploys (`bin/kamal` is Kieran's, from the Mac
mini); no commit made on `main` itself, here or in the apps; no edits to
`tuin`; no secrets in the repository (no `NPM_TOKEN`, no `.npmrc`
with credentials, no token in workflows beyond the default `GITHUB_TOKEN`);
no `file:` dependency or `npm link` residue committed; no `.wasm` built
inside a consumer's install or Docker image; no renumbering of R-, KD-, KTD-
or U-IDs.
