// What each thread of the pool runs.

import { parentPort } from 'node:worker_threads'

import { setAssetReader } from '../dsp/assets'
import { JOBS } from '../headless/jobs'
import { readFromDisk } from './files'
import { doJobs } from './pool-jobs'

setAssetReader(readFromDisk)
if (parentPort) doJobs(parentPort, JOBS)
