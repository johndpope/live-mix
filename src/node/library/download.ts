// One file from the public internet, for the two that touch the network: a link
// to a sound, and a link to a whole library in an archive.
//
// A link may come from a stranger, or from a model that read a page. So it may
// lead to the public internet alone: not to this computer, and not to another
// one on the same network. Every address that the name of a host has is held to
// that, and the connection goes to those that were, so that a name cannot lead
// somewhere else a moment later.
//
// A link is often a key: whoever has it has the file. So it is in no file, in no
// log and in no message. What is said here names the host and nothing more, and
// carries no `cause`, since Node's own errors hold the address they are about.

import { type LookupAddress } from 'node:dns'
import { lookup } from 'node:dns/promises'
import { type FileHandle } from 'node:fs/promises'
import { type ClientRequest, type IncomingMessage, type RequestOptions } from 'node:http'
import { request as overHttps } from 'node:https'
import { BlockList, isIP, type LookupFunction } from 'node:net'
import { addAbortSignal } from 'node:stream'

// --- What the public internet is ------------------------------------------------------------

type Network = readonly [start: string, bits: number]

/** The networks of IPv4 that are not the public internet. */
const CLOSED: readonly Network[] = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
]
/** What of IPv6 is given out to hosts, and the two forms that stand for an address of IPv4. */
const OPEN_6: readonly Network[] = [
  ['2000::', 3],
  ['::ffff:0.0.0.0', 96],
  ['64:ff9b::', 96],
]
/** What in the first of these is for protocols and for examples. */
const CLOSED_6: readonly Network[] = [
  ['2001::', 23],
  ['2001:db8::', 32],
  ['3fff::', 20],
]

function lists(): { open: BlockList; closed: BlockList } {
  const open = new BlockList()
  const closed = new BlockList()
  for (const [start, bits] of OPEN_6) open.addSubnet(start, bits, 'ipv6')
  for (const [start, bits] of CLOSED_6) closed.addSubnet(start, bits, 'ipv6')
  for (const [start, bits] of CLOSED) {
    // An address inside one of IPv6 is judged as what it stands for. The form
    // that begins with ::ffff: is known to the list already.
    const [a, b, c, d] = start.split('.').map(Number)
    const inside = `${(a * 256 + b).toString(16)}:${(c * 256 + d).toString(16)}`
    closed.addSubnet(start, bits, 'ipv4')
    closed.addSubnet(`64:ff9b::${inside}`, 96 + bits, 'ipv6')
    closed.addSubnet(`2002:${inside}::`, 16 + bits, 'ipv6')
  }
  return { open, closed }
}

const { open, closed } = lists()

/** Whether an address is of the public internet. Whatever is no address is not. */
export function isPublic(address: string): boolean {
  switch (isIP(address)) {
    case 4:
      return !closed.check(address, 'ipv4')
    case 6:
      return open.check(address, 'ipv6') && !closed.check(address, 'ipv6')
    default:
      return false
  }
}

// --- Asking ------------------------------------------------------------------------------------

/** `request` of `node:https`, as far as it is used here. */
export type Request = (
  options: RequestOptions,
  answered: (answer: IncomingMessage) => void,
) => ClientRequest

/** How a host is found and which addresses may be connected to. Only a test hands in another. */
export interface Internet {
  lookup(host: string): Promise<LookupAddress[]>
  allows(address: string): boolean
}

const THE_INTERNET: Internet = {
  lookup: (host) => lookup(host, { all: true }),
  allows: isPublic,
}

/** How much is taken, and what goes on beside it. */
export interface DownloadOptions {
  /** More than this is not taken, whatever the server says of the size. */
  readonly maxBytes: number
  readonly request?: Request
  readonly signal?: AbortSignal
  /** Is told how many bytes there are so far, and how many the server says it sends: 0 when it does not say. */
  readonly onBytes?: (bytes: number, all: number) => void
}

const MOST_SENT_ON = 5
const SILENCE_SEC = 30
/**
 * The least that has to come in so long. A server that sends a byte now and then
 * is never silent, and at a pace under this the most that is taken needs days.
 */
const LEAST_BYTES = 60_000
const PACE_SEC = 60

/** The host of an address, with an IPv6 address as it is and not in brackets. */
const hostOf = (url: URL) => url.hostname.replace(/^\[|\]$/g, '')

/** A size as a person would say it. */
const inWords = (bytes: number) =>
  bytes >= 2 ** 20
    ? `${Math.round(bytes / 2 ** 20).toLocaleString('en')} MB`
    : `${bytes.toLocaleString('en')} bytes`

/**
 * No proxy is used: it would look the name up by itself, and what was checked
 * here would say nothing of where it connects to.
 */
function aboutProxies({ env } = process): string {
  return env.https_proxy || env.HTTPS_PROXY || env.all_proxy || env.ALL_PROXY
    ? ' This computer is set to use a proxy, and live-mix does not go through one.'
    : ''
}

/** An address that may be asked for, whoever gave it: the person, or a server that sends on. */
function linkOf(address: string, from?: URL): URL {
  if (!URL.canParse(address, from)) {
    throw new Error(
      from
        ? `${hostOf(from)} sends this link on to something that is not a link.`
        : 'This is not a link. A link begins with https:// and the name of a host.',
    )
  }
  const url = new URL(address, from)
  const it = from ? `${hostOf(from)} sends this link on to one that` : 'This link'
  if (url.protocol !== 'https:') {
    throw new Error(
      `${it} does not begin with https://. Without that, others could read or change the file on its way.`,
    )
  }
  if (url.username !== '' || url.password !== '') {
    throw new Error(`${it} has a name or a password in it. A link that needs neither is taken.`)
  }
  return url
}

/** A promise that is not waited for any longer than a signal allows. */
function until<T>(signal: AbortSignal, made: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const end = () => {
      reject(new Error('It was not waited for.'))
    }
    if (signal.aborted) end()
    signal.addEventListener('abort', end, { once: true })
    made.then(resolve, reject).finally(() => {
      signal.removeEventListener('abort', end)
    })
  })
}

/** The addresses of a host, each of which is checked: one that is not public is enough to refuse it. */
async function addressesOf(
  host: string,
  internet: Internet,
  signal: AbortSignal,
): Promise<LookupAddress[]> {
  const family = isIP(host)
  const found =
    family > 0
      ? [{ address: host, family }]
      : await until(signal, internet.lookup(host)).catch(() => {
          throw new Error(
            `There is no host with the name ${host}. Look at how the link is written, and whether this computer is online.${aboutProxies()}`,
          )
        })
  if (!found.every(({ address }) => internet.allows(address))) {
    throw new Error(
      `${host} is not on the public internet: it leads to this computer or to another on its network. Nothing was asked of it.`,
    )
  }
  return found
}

/** Asks for an address, at one of those its host was found to have. */
function ask(
  url: URL,
  found: LookupAddress[],
  request: Request,
  signal: AbortSignal,
): Promise<IncomingMessage> {
  const given: LookupFunction = (_host, { all }, done) => {
    if (all) done(null, found)
    else done(null, found[0].address, found[0].family)
  }
  const asking = new Promise<IncomingMessage>((answered, failed) => {
    const asked = request(
      {
        host: hostOf(url),
        port: url.port || 443,
        path: url.pathname + url.search,
        headers: { 'User-Agent': 'live-mix', Accept: '*/*' },
        // A connection of its own: one that is kept could be to another address.
        agent: false,
        lookup: given,
        signal,
      },
      answered,
    )
    asked.on('error', failed)
    asked.end()
  })
  return until(signal, asking).catch((error: unknown) => {
    const code = error instanceof Error && 'code' in error ? String(error.code) : 'no more'
    throw new Error(
      `${hostOf(url)} could not be reached: the system says ${code}.${aboutProxies()}`,
    )
  })
}

/** What to make of an answer that holds no file. */
function unanswered(host: string, status: number): string {
  return [401, 403, 404, 410].includes(status)
    ? `${host} answered ${status}: there is no file at this link, or it is not handed out. One that was made for you may work for a short time only: make a new one.`
    : `${host} answered ${status} and sent no file. Try it again later.`
}

/** The bytes of an answer as they come. */
async function* received(
  answer: IncomingMessage,
  host: string,
  signal: AbortSignal,
): AsyncGenerator<Uint8Array> {
  try {
    yield* addAbortSignal(signal, answer) as AsyncIterable<Uint8Array>
  } catch {
    throw new Error(`${host} ended the connection before all of the file had come.`)
  }
}

/**
 * Writes the file that a link leads to into an open one, and gives its size and
 * the host it came from. Every error is a sentence that can be shown: it has no
 * part of the link but its host.
 */
export async function download(
  address: string,
  to: FileHandle,
  { maxBytes, request = overHttps, signal, onBytes }: DownloadOptions,
  internet = THE_INTERNET,
): Promise<{ bytes: number; host: string }> {
  let url = linkOf(address)
  const silence = new AbortController()
  const timer = setTimeout(() => {
    silence.abort()
  }, SILENCE_SEC * 1000)
  const stop = signal ? AbortSignal.any([signal, silence.signal]) : silence.signal
  try {
    for (let sentOn = 0; ; sentOn++) {
      const host = hostOf(url)
      const answer = await ask(url, await addressesOf(host, internet, stop), request, stop)
      timer.refresh()
      try {
        const { statusCode = 0, headers } = answer
        if ([301, 302, 303, 307, 308].includes(statusCode) && headers.location !== undefined) {
          if (sentOn === MOST_SENT_ON) {
            throw new Error(
              `This link is sent on from one place to another more than ${MOST_SENT_ON} times.`,
            )
          }
          // Letters in it may come as they are, and Node gives a sign for each of their bytes.
          const asLink = headers.location.replace(
            /[\x80-\xff]/g,
            (byte) => `%${byte.charCodeAt(0).toString(16).toUpperCase()}`,
          )
          url = linkOf(asLink, url)
          continue
        }
        if (statusCode !== 200) throw new Error(unanswered(host, statusCode))
        const tooLarge = `The file at ${host} is larger than ${inWords(maxBytes)}, which is the most that is taken.`
        const all = Number(headers['content-length']) || 0
        if (all > maxBytes) throw new Error(tooLarge)
        let bytes = 0
        let since = { ms: performance.now(), bytes }
        for await (const chunk of received(answer, host, stop)) {
          timer.refresh()
          bytes += chunk.length
          if (bytes > maxBytes) throw new Error(tooLarge)
          await to.writeFile(chunk)
          onBytes?.(bytes, all)
          const now = { ms: performance.now(), bytes }
          if (now.ms - since.ms < PACE_SEC * 1000 || bytes === all) continue
          if (now.bytes - since.bytes < LEAST_BYTES) {
            throw new Error(
              `${host} sends less than ${inWords(LEAST_BYTES)} in ${PACE_SEC} seconds, which is too slow to be waited for. Try it again later.`,
            )
          }
          since = now
        }
        return { bytes, host }
      } finally {
        answer.destroy()
      }
    }
  } catch (error) {
    signal?.throwIfAborted()
    if (!silence.signal.aborted) throw error
    throw new Error(`${hostOf(url)} sent nothing for ${SILENCE_SEC} seconds.${aboutProxies()}`)
  } finally {
    clearTimeout(timer)
  }
}
