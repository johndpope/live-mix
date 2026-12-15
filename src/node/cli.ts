#!/usr/bin/env node
// The program `live-mix`. What it does is in `command.ts`. It ends by itself
// once nothing goes on any more, so that what was begun is put away.

import { command } from './command'

process.exitCode = await command()
