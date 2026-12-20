# The command line and the MCP server

The program `live-mix` has two doors. A person or a script types a tool and its
arguments. A program that has a language model in it starts the same tools as a
server of the Model Context Protocol (MCP) and lets the model call them. Both get
the same answer in the same words.

[Music and sound effects without a browser](./headless.md) says how the program is
installed, what each tool does and what is kept of its work. This page says how it
is called.

The shortest thing that works, in a terminal:

```sh
live-mix make-sound from=owl
```

```
owl@1 is made.
file: /home/you/songs/live-mix/owl/owl@1.wav
picture: /home/you/songs/live-mix/owl/owl@1.png
layers: call (voiced), answer (voiced), air (blown)

Owl: no problem found. 2.3 s, 2 channels, 48 kHz

whole: -14.5 LUFS, loudest moment -9.6 LUFS over 50 ms, -11.5 over 400 ms, peak -6.0 dBTP, sides 16.7 dB under the middle
balance, in dB beside an even mix that is as loud: sub -41.1, bass -23.7, low mids +9.2, mids -5.4, upper mids -31.4, highs -41.7, air -58.2
over time, in LUFS: 0:00 -15.4, 0:01 -16.2

This was measured, and nobody has heard it. Ask the person to listen before you change more.
A change to it is sent as {"from": "owl@1", "change": {…}}.
```

And for a client of the protocol, the command it starts:

```sh
live-mix mcp
```

The places of files are shortened on this page. All else is as it was printed.

## The command line

| Command                       | What it does                                                         |
| ----------------------------- | -------------------------------------------------------------------- |
| `live-mix <tool> <arguments>` | Calls a tool. Its name is written with dashes or with underscores    |
| `live-mix help`               | Says what the program is, which tools it has and how they are called |
| `live-mix help <tool>`        | Says what a tool does and what each of its arguments is              |
| `live-mix mcp`                | Serves the tools to a client over the standard input and output      |
| `live-mix --version`          | Prints the version, and after a plus sign which build of it this is  |

`live-mix` alone prints the help as well. So does `live-mix tool help`: the word `tool`
in front of a command says nothing and is passed over, and `help` can stand behind the
name of a tool as well as in front of it.

### Arguments

They can be written in four ways, all of which make the same call here:

| How                                       | Example                                                       |
| ----------------------------------------- | ------------------------------------------------------------- |
| Each by itself, as `name=value`           | `live-mix make-sound from=owl change='{"seconds":3}'`         |
| One JSON object                           | `live-mix make-sound '{"from":"owl","change":{"seconds":3}}'` |
| The path of a file with that object in it | `live-mix make-sound longer.json`                             |
| The object over the standard input        | `cat longer.json \| live-mix make-sound -`                    |

The four are not mixed. An object, a file or `-` holds all the arguments, and only
options can stand beside it. Where it is a piece, a sound recipe or a bank by itself, that is
read as the `piece`, the `sound` or the `bank` of the call, and the answer says so.

Where a tool asks for one text, or for a list of texts, that can stand in front by itself, as
what the tool is asked about: `live-mix measure-audio kick.wav`, `live-mix music-guide movement`,
`live-mix describe-sounds owl`. Others can follow it by their names:
`live-mix measure-audio kick.wav to=4`. A name that ends in `.json`, and a file that begins as
JSON does, are read as the arguments all the same.

With `name=value` the tool says what a value is read as:

- A text stays as it is. Between quotes it can have spaces: `text="soft kick"`.
- A number, `true` and `false` are read where the tool takes one.
- An object or a list is JSON, or the path of a file with nothing but that in it:
  `change=shorter.json`, where the file has `{"seconds":1.5}`. One word is a list of one:
  `sounds=owl`. Several are written as a list: `sounds='["owl","kick"]'`.
- A name alone is `true`: `live-mix make-sound from=owl change='{"seconds":3}' check`.
- `null` is null: `live-mix label-sound "Closed hat" rejected=null person` says for you
  that a sound called "Closed hat" can be used again after it was turned down. It has to be
  a sound of [your own library](./sound-library.md), and a new library has none.

In a message a link ends at its question mark: what follows is often what opens it.

A path starts from the folder you are in, and `~` is your home folder.

### Options

They can stand anywhere in the command.

| Option           | What it does                                                                                                           | When left out                                      |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `--out <folder>` | Says where what is made is kept. `--out=<folder>` is the same                                                          | `./live-mix` for a command, `~/live-mix` for `mcp` |
| `--threads <n>`  | How many threads work at once at most, 1 to 999. Fewer take less memory. The sound is the same with any number of them | One for each core of the computer                  |
| `--help`, `-h`   | The help, or that of the tool in the same command                                                                      |                                                    |
| `--version`      | The version                                                                                                            |                                                    |

### What comes out

The answer goes to the standard output and nothing else does, so it can be handed
to another program. How far the call is goes to the standard error: one line that
is written over in a terminal, and one line every five seconds at most in a log.

| It exits with | When                                                                             |
| ------------- | -------------------------------------------------------------------------------- |
| 0             | The tool did what was asked                                                      |
| 1             | It did not. Why, and what to send instead, stands in the answer                  |
| 2             | The command could not be read. Why is on the standard error, and nothing was run |
| 129           | The terminal it ran in was closed                                                |
| 130           | Ctrl-C ended it                                                                  |
| 143           | It was told to end, as `timeout` tells a program                                 |

A command waits for its work for as long as it takes, and a long piece takes minutes:
one of 2:24 with 14 parts out of recordings took [one to
three](./headless.md#speed-and-memory). A script or an agent that gives a command less
than that ends it on its way, so give it more, or let it run in the background.

When the program ends, so does all it had running. What was written for a piece, a
sound effect or a rehearsal is not lost with it: it is kept as a draft before anything
is made of it, the first line on the standard error says so, and
`live-mix make-music from=first-light@draft` goes on from it. A change that is sent while
another draft of its title was never made is not kept, and no line says that it is. A
bake keeps no draft and needs none: what it had made by then is in the folder of the
game, and the same command makes the rest.

### When a command is wrong

```sh
live-mix make-sound form=owl
live-mix make-musik
live-mix make-sound '{"from":"owl"'
live-mix make-sound from=owl --outt songs
```

```
make_sound was not run:
- "form" is not a known property. Was "from" meant?
live-mix: There is no tool "make-musik". Was "make-music" meant? "live-mix help" names all there are.
live-mix: What was given is no JSON: Expected ',' or '}' after property value in JSON at position 13 (line 1 column 14). In a shell JSON stands between single quotes. With an apostrophe in it, it is best put in a file.
live-mix: There is no option "--outt". Was "--out" meant? The arguments of a tool are written without dashes, as name=value.
```

The first exits with 1 and the others with 2. A word that is near the name of no tool, as
in `live-mix sing`, is answered with all the tools, each with what it is for.

## The server

It is a program that the client starts on the same computer and talks to over its
standard input and output. It opens no port, needs no account and serves the one
client that started it. It runs for as long as its input is open.

Give the client this:

| What            | Value                                                                                                                 |
| --------------- | --------------------------------------------------------------------------------------------------------------------- |
| The transport   | stdio                                                                                                                 |
| The command     | `live-mix`, or its whole path: `/home/you/live-mix-program/node_modules/.bin/live-mix`                                |
| Its arguments   | `mcp`, and `--out` with a folder where `~/live-mix` is not where you want the files: `mcp --out ~/songs`              |
| Its environment | Nothing. `LIVE_MIX_HOME` moves the library of your own sounds, and what is kept of your word, away from `~/.live-mix` |

Two things go wrong at this step. A client that was not started from a terminal may
not find `live-mix`, because the `PATH` of your terminal is not its own: then give
the whole path. And the official client libraries hand on `HOME`, `PATH` and a few
more variables and nothing else, so `LIVE_MIX_HOME` has to stand in the client's own
settings.

It was tried with the two official client libraries of the protocol, as below. Of
other clients only the first step was tried: Claude Code takes the line in the
[README](../README.md#let-an-agent-make-it), and nobody has seen it start the server.
Where a client asks for a command and its arguments, these are they.

### From TypeScript

`npm install @modelcontextprotocol/sdk@1.32.2` in a folder gets the library, and this
runs there as an `.mjs` file:

```js
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

const client = new Client({ name: 'my-program', version: '1.0.0' })
await client.connect(
  new StdioClientTransport({ command: 'live-mix', args: ['mcp', '--out', './made'] }),
)
const { tools } = await client.listTools()
console.log(tools.map(({ name }) => name).join(', '))

const answer = await client.callTool(
  { name: 'make_sound', arguments: { from: 'owl', picture: true } },
  undefined,
  { onprogress: ({ progress, message }) => console.log(`${Math.round(progress * 100)}%`, message) },
)
for (const part of answer.content) {
  console.log(part.type === 'text' ? part.text : `a picture, ${part.mimeType}`)
}
await client.close()
```

It prints this, with the report of the owl in place of the dots:

```
music_guide, find_sounds, sound_folders, describe_sounds, try_sounds, add_sounds, fetch_sounds, label_sound, make_instrument, make_music, make_sound, rehearse_game_audio, bake_game_audio, measure_audio, read_notes, make_profile, make_reel, keep_verdict
0% 0 of 1 variations are made
97% drawing
owl@1 is made.
…
a picture, image/png
```

With the newer library, `@modelcontextprotocol/client` 2.5.0, the same program ran
with three changes: it imports from `@modelcontextprotocol/client` and
`@modelcontextprotocol/client/stdio`, and `callTool` has no `undefined` in the
middle.

### From Python

`pip install mcp==2.3.0` gets the library:

```python
import anyio
from mcp import StdioServerParameters
from mcp.client.client import Client
from mcp.client.stdio import stdio_client

SERVER = StdioServerParameters(command="live-mix", args=["mcp", "--out", "./made"])


async def how_far(done, total, said):
    print(f"{done:.0%} {said}")


async def main():
    async with Client(stdio_client(SERVER)) as client:
        tools = (await client.list_tools()).tools
        print(", ".join(tool.name for tool in tools))
        asked = {"from": "owl", "picture": True}
        answer = await client.call_tool("make_sound", asked, progress_callback=how_far)
        for part in answer.content:
            print(part.text if part.type == "text" else f"a picture, {part.mime_type}")


anyio.run(main)
```

### By hand

One JSON message stands on each line. This is a whole session:

```sh
cat > ask.jsonl <<'EOF'
{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"by-hand","version":"1"}}}
{"jsonrpc":"2.0","method":"notifications/initialized"}
{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"find_sounds","arguments":{"text":"owl","kind":"recipe","limit":1}}}
EOF
(cat ask.jsonl; sleep 6) | live-mix mcp
```

The second line that comes back is:

```json
{
  "jsonrpc": "2.0",
  "id": 2,
  "result": {
    "content": [
      {
        "type": "text",
        "text": "What comes with Live Mix:\n- owl: sound effect (creatures), 1.9 s, plays D2 to D6. An owl hoots twice in a forest at night.\n\nA part plays one with {\"sound\":\"owl\"}. make_sound makes another of a sound effect: {\"from\":\"owl\"}. describe_sounds has all that is known of any."
      }
    ],
    "isError": false
  }
}
```

`sleep` holds the input open for as long as the answer takes. Without it the server
ends with its input, and what was still running is ended with it and not answered. The
1.9 s are how long the owl is heard, until it is 40 dB under its loudest. Its file runs
until it is 60 dB under, which is the 2.3 s at the top of this page.

### What it answers

A client gets tools and nothing else: no resources and no prompts. With the first
answer it gets `instructions`, a few sentences on what the tools are for, which a
client hands to its model. They send it to `music_guide` first, which has the
pages of [skills/](https://github.com/kieranklaassen/live-mix/tree/main/skills): how a
piece gets its idea, how it is written, mixed and checked, what each kind of a sound
effect takes, and how the sound of a whole game is made.

- **A tool** has a `name`, a `title`, a `description` and an `inputSchema`. Its
  annotations are `readOnlyHint`, true for `music_guide`, `find_sounds`, `sound_folders`
  and `describe_sounds`, `destructiveHint`, true for the two that can take away what was
  kept, and `openWorldHint`, true for the one that goes to the network, `fetch_sounds`.
  The two are `make_profile`, which deletes what was measured, and `bake_game_audio`,
  which writes over what a bake made before under the same title. That a sound is offered
  again, after a no that was kept, is not counted as deleting. All of them as a model is
  given them, each with its name, its description and its inputs, come to about 29,600
  characters of JSON, and a test keeps them under 30,000.
- **An answer** has a text first. With `"picture": true` a PNG picture follows it,
  as `image/png` in base64.
- **`isError`** is true when a tool did not do what was asked. The text says why, and
  what to send instead, so that a model puts it right with its next call.
- **What code gets as `data`** is not sent. A client could show its model that alone,
  in place of the words and the picture.

What a person thinks is kept through tools as well. `keep_verdict` takes what they said
of a piece, of a reel or of sounds side by side, and keeps it beside what the report had
said ([more on that](./report.md#what-a-person-said)). A sound that is named in its
`reject` is offered by no search from then on. For a sound of the library `label_sound`
with `"rejected": "a click in it"` is the same no. With `"person": true` it is the
person's, which no later word of a model changes.

What a tool answers can have the names of your files and folders in it. The server
sends that to the client and to nobody else. What the client does with it, such as
handing it to a model that runs somewhere else, is up to the client. Where `make_profile`
is given a folder, it names those folders in it that have a sound file, in themselves or up
to two levels further in, since it measures only what lies in the folder itself. Where
nothing does, it also says how many others there are, and not what they are called. It looks
into 400 folders at most, and into none that the system does not let it open. How many of the
others were not looked into to the end it says then too, since there can be sound files in
those all the same.

### How far a call is

A call that is sent with a `progressToken` is told of on its way:

```json
{
  "jsonrpc": "2.0",
  "method": "notifications/progress",
  "params": { "progressToken": "a", "progress": 0.97, "total": 1, "message": "drawing" }
}
```

`progress` goes from 0 to 1 and rises each time, and one comes every quarter of a
second at most. The client libraries send the token when they are given a function to
hear it with. The last one before an answer often does not reach that function: both
libraries drop what comes right before the answer.

### Cancelling

`notifications/cancelled` with the `requestId` of a call ends the call and what it
has running, and it is not answered. The client libraries send that when a call is
aborted, and when their own time for it is up.

There is one exception. A call that was already told that its work goes on, as in the
next section, has been answered, and its work goes on whatever becomes of the call. A
piece, a sound effect, a rehearsal, a bake or a download is then ended with `"stop": true`,
a folder that is read or a profile that is measured with `"forget": true`. A trial, a reel
and an instrument run to their end.

### Calls that take longer than a client waits

A client gives up on a call after a while, both TypeScript libraries after 60
seconds. A long piece takes longer, and so does a large folder, an archive or an
instrument out of a long recording. So `make_music`, `make_sound`, `rehearse_game_audio`,
`bake_game_audio`, `try_sounds`, `make_reel`, `make_profile`, `add_sounds`, `fetch_sounds`
and `make_instrument` wait 40 seconds for their work and then answer how far it is, while
the work goes on:

```
a-long-evening is being made: 90% is done, measuring.
Call make_music again with {"from":"a-long-evening@draft"} and nothing else: that waits for it, and answers with its report. {"from":"a-long-evening","stop":true} ends it.
What was sent is kept as a-long-evening@draft, so that call makes it where the server was ended in between.
```

| The next call                                                                    | What it does                                                                                                                                    |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `{"from": "a-long-evening@draft"}`                                               | Waits for up to 40 seconds more, and answers with the report or with how far it is. Where the server was ended in between, it makes it anew     |
| `{"from": "a-long-evening", "stop": true}`                                       | Ends it. What was made before under that name is as it was, and what was sent is there to go on from as `a-long-evening@draft`                  |
| `{"from": "a-long-evening", "change": {…}}`                                      | Is refused until the first is done: `a-long-evening is being made. Wait for it with {"from":"a-long-evening@draft"}, and then send the change.` |
| `bake_game_audio`, or one of the six after it, with exactly what was sent before | Waits for the rest and answers with what came of it. Nothing is made, read or fetched twice, and a link that has run out since does no harm     |
| `fetch_sounds` as it was sent, with `"stop": true`                               | Ends the download. Nothing of it is kept, unless all of it had come                                                                             |
| `add_sounds` with that folder and `"forget": true`                               | Ends the reading and takes the folder out of the library                                                                                        |
| `make_profile` with that name and `"forget": true`                               | Ends the measuring and deletes the profile                                                                                                      |

A rehearsal and a bake are waited for and ended by the name of the game, as a piece is by
its own: `{"from": "mountain-hut"}` to `bake_game_audio` waits for the bake. Its answer still
asks for the same call again: where the server was ended in between, the call as it was sent
makes the rest. Of a bank that was sent whole the name alone only tells then that its bake was
ended before it was done. What a bake had made when it was ended stays. What is done by the
time that `"stop"` comes is not ended: the answer says so, and `from` alone has what came of
it. What had failed by then is told as failed, with the reason, except of a download, where that
can have the link in it. What `make_profile` did for a call, and what was undone since, it does
once more when that call is sent again.

Other tools can be called meanwhile, and so can the same tool for something else.
When the client closes the server, what is being made ends with it. The draft of a
piece, a sound effect or a rehearsal stays, and the next server makes it by that name.
A change that is sent while another draft of its title was never made is kept nowhere,
and its answer says so.

`read_notes`, `measure_audio` and `make_music` with `"check": true` make no sound, and
answer only when they are done. Reading the notes of a piece and checking them both listen
to its recordings and to a few keys of each of its instruments. What was heard for the one
is held for the other for as long as the server runs, so the second call answers sooner.

A command in a terminal waits as long as its work takes and never answers this way.
Code can choose: `waitMs` of [`nodeHost`](./headless.md#the-tools-as-functions).

### Where files go

What is made is kept in `~/live-mix`, or in the folder of `--out`, and every answer
has the whole path of each file ([what is kept](./headless.md#what-is-kept-and-where)).
A client starts its servers in a folder of its own choosing, so a path that starts
from the current folder means little here. Give `--out` a whole path, and name files
in calls by their whole paths or from `~`.

### Versions of the protocol

| Version                    | How a client begins                                                                                         | What it can ask                                  |
| -------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `2025-06-18`, `2025-11-25` | With `initialize`. An older or unknown version is answered with `2025-11-25`                                | `initialize`, `ping`, `tools/list`, `tools/call` |
| `2026-07-28`               | With nothing. Each request has its version and what the client can do in `_meta`, and is answered by itself | `server/discover`, `tools/list`, `tools/call`    |

Both are served at once. The Python library and the newer TypeScript library can
speak either. The newer TypeScript library speaks `2025-11-25` unless it is given
`{ versionNegotiation: { mode: 'auto' } }`.

A request of the third version looks like this:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "server/discover",
  "params": {
    "_meta": {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientCapabilities": {}
    }
  }
}
```

### Errors

What a tool cannot do is an answer with `isError`. What the server cannot read is an
error of the protocol:

| Code   | When                                                                                                                                                         |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| -32700 | A line was no JSON                                                                                                                                           |
| -32600 | It was JSON and no message: no `"jsonrpc": "2.0"`, no method, an id that is no text and no whole number, the id of a call that still runs, a line over 32 MB |
| -32601 | There is no such method                                                                                                                                      |
| -32602 | There is no such tool, or the request is not put as it should be                                                                                             |
| -32603 | The server itself failed                                                                                                                                     |
| -32022 | The version is not spoken here. `data` has the `supported` ones and the one that was `requested`                                                             |

Each has a message in whole sentences. The standard error gets one line for it, with
nothing in it of what the client sent:

```
live-mix: a request was not put as it should be (-32602)
```

### Limits

| What                      | Limit                                                                                                                                                       |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One message to the server | 32 MB                                                                                                                                                       |
| An answer                 | Kept far under 10,485,760 bytes: over that the clients of both languages close the connection. Sound is never in an answer, only the path of its file       |
| Tools in the list         | One page. A request with a `cursor` is refused                                                                                                              |
| How long a call waits     | 40 seconds, then the work goes on                                                                                                                           |
| Servers at once           | Each client starts its own. They can share an output folder and a library: no name is given twice, and one of them reads folders into the library at a time |

## A server of your own

`serveStdio` serves any choice of the tools, over the standard streams unless it is
given others. Save this as `server.ts` in the folder the package is installed in. A
client then starts `node`, 22.18 or later, with the whole path of `server.ts` and that of a
folder for what is made:

<!-- example: examples/headless/server.ts -->

```ts
// A server of its own with a choice of the tools: all but those that go to the
// network, and with everything kept in one folder.

import { HEADLESS_TOOLS, TOOL_INSTRUCTIONS } from '@kieranklaassen/live-mix/headless'
import { nodeHost, serveStdio } from '@kieranklaassen/live-mix/node'

const [, , out = 'live-mix'] = process.argv
const host = await nodeHost({ out })

// Nothing else may be written to the standard output: it carries the protocol.
await serveStdio({
  tools: HEADLESS_TOOLS.filter(({ reach }) => reach !== 'reach'),
  host,
  instructions: TOOL_INSTRUCTIONS,
  version: '1.0.0',
})
await host.close()
```

| Given to it              | What it is                                                                                                                                                 |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tools`                  | Any of `HEADLESS_TOOLS`, and tools of your own of the type `HeadlessTool`                                                                                  |
| `host`                   | What they stand on: [`nodeHost`](./headless.md#the-tools-as-functions)                                                                                     |
| `instructions`           | What a client is told once of all of them                                                                                                                  |
| `version`                | Told to the client beside the name `live-mix`                                                                                                              |
| `input`, `output`, `log` | Together, as a second argument: a stream of bytes to read, one for the protocol alone, and one for a line on each error. The standard streams unless given |

The promise it gives settles when the first of the streams ends. It does not close the
host: that is the last line of the example.

## What was checked, and what was not

Ran while this page was written, on 16 December 2026, on a Linux container with Node
22.23, with the program bundled from the sources of that day: every command, every
message by hand, the programs in TypeScript with both libraries and in Python, the piece
that takes longer than 40 seconds, and the example. The two libraries and their versions
are the ones named above, and the programs are not part of the repository.

The two tools for a game came later. With them the server was asked by hand, over its
standard streams and through neither library: for the list of tools, and for a bake that
took longer than 40 seconds and was waited for by its name. `read_notes` came after those,
and the server was asked in the same way: for the list of tools as it is printed above,
for the notes of a piece that was made, for those of a draft, which it refuses, and for a
check of that piece with a wrong note in it.
The same bake was then begun anew, ended on its way with `"stop": true` and sent once more,
and it found five of its ten things made already.

Before that, a script outside the repository drove the server through both TypeScript
libraries, with tools that were made for the trial. Of 300 calls at once each got its
own answer, and a call that was cancelled, or that the client gave up on, ended what it
had running. Held by tests: `command.test.ts`, `cli.test.ts`, `mcp.test.ts`,
`mcp-calls.test.ts` and `mcp-stdio.test.ts` in `src/node/__tests__/`.

Both libraries drove the program once more on 20 December 2026, when it had all of its 18
tools. `make_instrument` had come after the two for a game. Each listed the tools, got a
sound with its picture and was told on the way how far it was, got a piece, its notes, an
instrument out of a recording and a refusal, sent 60 calls at once and got its own answer
to each, called off a render on its way, and closed the server.

On 19 and 20 December 2026 assistants that had never seen the tools were given the server
and nothing else, with the same requests in a person's plain words: a minute of music for
the end of a film, an old wooden door, the sound of a small browser game, and a groove on
a person's own recordings with a slow tune on their flute. Every request of every one of
them ended in files that open and do not clip, and nothing of the person's was changed.
What was still wrong with them was looked for in the files and the calls, by somebody else
each time:

- **A large language model and two small ones** made 346, 37 and 37 calls, of which 6,
  1 and 1 were refused. The large one's four results hold what was asked for as far as
  files and figures can show it. The small ones' did not: in both of their games the
  music was silent or nearly so in every second section once the storm came, one film
  piece was the guide's own example note for note, neither made an instrument of the
  flute, so there was no tune on it, and no report named any of this. The server names
  each of these now but one: of the groove into which three single notes of the flute
  were cut, with no tune written, it still says nothing.
- **The small one three times more, with those mends,** in 29, 28 and 45 calls, three
  refused. Something played in every section of each game and no film piece was an
  example. Two of the three grooves still only let the flute run, and each game's music
  began again after 13 seconds without a word.
- **And three times more with two of the four requests,** in 34, 31 and 29 calls, six
  refused. One of the three wrote a tune on an instrument made of the flute. In all
  three games the music still began again after 10 to 14 seconds, named by then with a
  figure two to three times too long, and the storm was no louder than the calm. What
  stood as a numbered problem with its change beside it was answered every time, and
  what stood in prose under "worth a look" once in the whole trial, so the server says
  these as a numbered list now.
- **And four times more, each with a game and a short piece,** in 21, 31, 26 and 22
  calls, six refused. Of twelve different things that the server had numbered as to be
  put right, the five whose change goes into the call that was just made were each sent
  as they stood, and were gone in the next answer. Of the six whose change is a call of
  another tool none was sent. So two of the four games still begin again after 9 to 15
  seconds, and two of the four flutes only run as they were recorded. Two faults were
  handed over without a word: in one game the music of the danger falls away for 7 of
  every 20 seconds, which the server did not see, and two games carry the tune of the
  guide's own example.
- **And four times more once these had a line,** in 114 calls, nine refused. All nine
  things that were numbered were answered and gone in the end, and the seven that had a
  change ready were sent just as they stood. What went wrong had no line: a drum loop
  that stops after a third of a piece, a game with 13 seconds of music that was said to
  go on for 53, a flute cut into stretches that make no tune, and again the guide's own
  tune in two games.
- **And four times more with a line for each of those four,** once with two other
  requests, a game and a song of a minute and a half. In 133 calls, ten refused, fifteen
  things were numbered, and nine of them were gone in the end. One game was handed over
  with three standing, each with its change beside it, and with the words that nothing
  was left unfinished. So what a bake says for the person names now what is still to be
  put right. A game with 13 seconds of music was said to go on for 33, a flute was cut
  into its single notes in the order of the recording, and a tune that is heard once
  stood in the music, which a game plays round and round. The server has a line for each
  of these three now, and one for notes in the music of a bank that do not go together,
  which until then only `make_music` told of a piece by itself. It has none for a danger
  that a dial brings in and that is less than 4 dB over the calm: that stands in the
  table of a rehearsal alone.
- **And four times with a game that somebody else had begun,** each with a fault in its
  music that nobody told it of: a storm that was silent in one of its sections, one that
  was 12 dB down in one, a dial with a stretch in which no layer plays, and a wrong note.
  In 35 calls, one refused, the server numbered all four, each was answered at the first
  try, and in the files that were baked again all four are gone. Four other things were
  wrong with them. The note was changed in a motif that two other sections play as well,
  which set a C against a C sharp in one of them. One music was left 10 dB too soft,
  because the line about it was read the wrong way round. The stretch that was closed
  holds only a low pulse, of which a small speaker plays next to nothing. And one calm
  was given the drums and bows of its storm. With the first two of these lines written
  anew it got two of the games once more, in 28 calls, two refused. Both changes were
  sent as they stood, and no note was wrong in the end. In both of these games the storm
  lifts the music by 4 to 5 dB where 6 are wanted, and no line says so.
- **And the large one once more, with all four requests,** in 256 calls, ten refused. Its
  results hold what was asked for as far as files can show it: a piece of 1:05 with one
  high place and a tune of its own, a door in four takes that creaks and then falls shut,
  a game with 60 seconds of music and a storm 7.5 dB over its calm, and half a minute in
  which the person's own loop lies on the beat under a tune on an instrument made of their
  flute. No last report named a problem. Two things were still wrong, both with the game.
  The person was told that the storm comes in within about 4 seconds, where it can take
  more than 5: what a bake gives to pass on names that time now. And music that begins with
  the dial just under the mark of the storm has only a low pulse and a thin high string, by
  a change that the server had written out, and beside that change it says so now. Three of
  the six notes of the recorded flute stand far to the left. The assistant found that only
  by measuring them one by one and put them in the middle, and the server says it of such a
  recording by itself now. The bell of the game is written as a D and rings on E and F about
  as strongly. Its preset is built that way, and the server says nothing of it.

The large one had the program of 19 December the first time and one of 20 December the
second time, each without the lines that came of that trial. In between, the small ones
went on with others, mended from one trial to the next, and none of them had the finished
one.

Nobody has listened to any of it, no game was loaded in a browser, and no person was
there to answer a question or to ask for a change.

Not tried: whether any other client starts the server, Windows, a client on another
computer, and a client that was started from a desktop and not from a terminal.
