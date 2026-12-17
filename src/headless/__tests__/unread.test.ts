// The one line on what was kept and cannot be read: how much of it does not
// count, where the first lies, why it cannot be read and what there is to do.

import { describe, expect, it } from 'vitest'

import { type Unread } from '../tools/records'
import { asRead, noneRead, reelsUnread, unreadSaid } from '../tools/unread'

const newer: Unread = { path: '/home/me/.live-mix/rejections/a-b.json', why: 'newer' }
const broken: Unread = { path: '/home/me/.live-mix/verdicts/c-d.json', why: 'broken' }
const closed: Unread = { path: '/home/me/.live-mix/profiles/e-f.json', why: 'closed' }

const BY_NEWER =
  '"/home/me/.live-mix/rejections/a-b.json" was written by a newer live-mix, and this one would not understand it. Update this one, or name another folder in LIVE_MIX_HOME.'
const BROKEN =
  '"/home/me/.live-mix/verdicts/c-d.json" cannot be understood: it is no record of live-mix, or was cut off. Take it away or mend it, then ask again.'
const CLOSED =
  '"/home/me/.live-mix/profiles/e-f.json" cannot be read: the system does not allow it. See that this program may read it, then ask again.'

describe('what is said of something that was kept and cannot be read', () => {
  it('is how much of it there is, where the first lies, why, and what to do', () => {
    expect(unreadSaid('rejections', [newer])).toEqual([
      `1 rejection does not count here, so what was turned down may come up again: ${BY_NEWER}`,
    ])
    expect(unreadSaid('rejections', [broken, newer, closed])).toEqual([
      `3 rejections do not count here, so what was turned down may come up again. The first: ${BROKEN}`,
    ])
    expect(unreadSaid('verdicts', [broken])).toEqual([
      `1 thing they said does not count here: ${BROKEN}`,
    ])
    expect(unreadSaid('verdicts', [newer, broken])).toEqual([
      `2 things they said do not count here. The first: ${BY_NEWER}`,
    ])
    expect(unreadSaid('profiles', [closed])).toEqual([`1 profile does not count here: ${CLOSED}`])
    expect(unreadSaid('profiles', [closed, closed])).toEqual([
      `2 profiles do not count here. The first: ${CLOSED}`,
    ])
  })

  it('is the same of blind reels, of each of which it is known why', () => {
    expect(reelsUnread([BROKEN])).toEqual([
      `1 blind reel they answered does not count here: ${BROKEN}`,
    ])
    expect(reelsUnread([CLOSED, BROKEN])).toEqual([
      `2 blind reels they answered do not count here. The first: ${CLOSED}`,
    ])
  })

  it('is nothing where all of it can be read', async () => {
    expect(unreadSaid('verdicts', [])).toEqual([])
    expect(reelsUnread([])).toEqual([])
    const read = () => Promise.resolve([1])
    expect(await asRead('verdicts', read, () => [])).toEqual({ its: [1], unread: [] })
  })
})

describe('what is read as far as it can be', () => {
  it('comes with the line on what is missing', async () => {
    const read = await asRead(
      'verdicts',
      (unread) => {
        unread(broken)
        return Promise.resolve([1, 2])
      },
      () => [],
    )
    expect(read).toEqual({
      its: [1, 2],
      unread: [`1 thing they said does not count here: ${BROKEN}`],
    })
  })

  it.each([
    ['verdicts', 'What they said before does not count here: '],
    [
      'rejections',
      'The rejections that were kept do not count here, so what was turned down may come up again: ',
    ],
  ] as const)('is what stands for all %s where none can be', async (kind, said) => {
    const why = '"/home/me/x" cannot be read: the system says EIO.'
    const none = () => Promise.reject(new Error(why))
    expect(await asRead(kind, none, () => [7])).toEqual({ its: [7], unread: [`${said}${why}`] })
  })

  it('says of a piece that it is read beside an even mix then', () => {
    expect(noneRead('beside', new Error(BROKEN))).toBe(
      `What this was to be read beside does not count here, so it is read beside an even mix: ${BROKEN}`,
    )
  })
})
