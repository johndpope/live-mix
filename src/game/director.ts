// When the music changes. A game says which music it wishes for, and says it
// the moment somebody steps over a threshold, and again when they step back.
// Music that did as it was told would stop and start with every step. So a
// wish counts only once it has held for a moment. Then the music that plays may
// finish its phrase, since that is where it can end, and after a short silence
// the next one begins. There is a limit to that: a phrase may be long, and a
// player need not know where its phrases end.
//
// A sting is a short piece laid over all that. The music steps back under it
// and goes on where it would have been: it is never stopped for one.
//
// Nothing here plays. `step` says what to do and at what time, far enough
// ahead to be put on a timeline.

/** The times of a change of music, in seconds. */
export const MUSIC = {
  /** A wish counts once it is so old. One that went back before that changes nothing. */
  dwell: 0.8,
  /** So long the change then waits at most. After that it comes in the middle of a phrase. */
  wait: 22,
  /** In the last seconds of a phrase there is no way back: by then the change is on its way. */
  fixed: 2.5,
  /** The rest between two pieces of music, counted from where the first begins to fade. */
  gap: 1.2,
  /** How the old one fades and the new one comes in, each a time constant. */
  fadeOut: 0.45,
  fadeIn: 0.6,
  /** What begins now is put this far ahead of now. */
  lead: 0.05,
} as const

/** Two times this close are one. */
const HAIR = 1e-6

/** Something to do with the music, and when. */
export type MusicStep =
  | { readonly do: 'begin'; readonly name: string; readonly at: number }
  /** It begins to fade at `at`, and nothing of it begins after that. */
  | { readonly do: 'end'; readonly name: string; readonly at: number }
  /** A sting begins at `at`, and whatever music plays is put back for it until `until`. */
  | { readonly do: 'step back'; readonly name: string; readonly at: number; readonly until: number }

/** How the music stands at a time. */
export interface MusicState {
  /**
   * `wished`: one plays and another is wished for, which can still be taken
   * back. `ending`: the change is fixed and the old one still plays. `gap`: it
   * is gone and the new one has not begun.
   */
  readonly phase: 'silent' | 'playing' | 'wished' | 'ending' | 'gap'
  readonly playing: string | null
  readonly wished: string | null
  readonly sting: string | null
}

/** Decides when music begins, ends and steps back. */
export interface Director {
  /** The music the game wishes for, or null for none. The same wish said again changes nothing. */
  wish(name: string | null, now: number): void
  /** A sting of so many seconds. It begins with the next step. */
  sting(name: string, seconds: number): void
  /**
   * Music could not be had, or broke. Where it was to play it is silent then, and
   * stays so until something else is wished for: that begins at once.
   */
  gone(name: string): void
  /**
   * What to do now. Asked often, every tenth of a second or so. `phraseEnd` is
   * where the phrase that sounds at `now` ends, or null while nobody knows.
   */
  step(now: number, phraseEnd: number | null): MusicStep[]
  state(now: number): MusicState
}

/** Makes the director of a game's music. It begins with silence and no wish. */
export function createDirector(): Director {
  /** What plays, or is fixed to begin at `from`. */
  let plays: { readonly name: string; readonly from: number } | null = null
  /** The one before it, which ends at `at`. */
  let before: { readonly name: string; readonly at: number } | null = null
  let wish: { readonly name: string | null; readonly since: number } = { name: null, since: 0 }
  /** What is wished for cannot be had. */
  let lost = false
  let asked: { readonly name: string; readonly seconds: number }[] = []
  let stings: { readonly name: string; readonly until: number }[] = []

  /** Where what plays is to end for the wish, or null while that is not fixed. */
  const changeAt = (now: number, phraseEnd: number | null): number | null => {
    const held = now - wish.since + HAIR
    if (held < MUSIC.dwell) return null
    // Before it has begun, the phrase that sounds is still one of the music before it.
    const begun = plays !== null && now >= plays.from
    const left = begun && phraseEnd !== null ? phraseEnd - now : Infinity
    if (left > MUSIC.lead && left <= MUSIC.fixed) return phraseEnd
    return held < MUSIC.dwell + MUSIC.wait ? null : now + MUSIC.lead
  }

  return {
    wish(name, now) {
      if (name === wish.name) return
      wish = { name, since: now }
      lost = false
    },
    sting(name, seconds) {
      asked.push({ name, seconds })
    },
    gone(name) {
      if (plays?.name === name) plays = null
      if (wish.name === name) lost = true
    },
    step(now, phraseEnd) {
      const steps: MusicStep[] = []
      for (const { name, seconds } of asked) {
        const at = now + MUSIC.lead
        stings = [...stings.filter((each) => each.until > at), { name, until: at + seconds }]
        // The music stays back for the longest of those that sound.
        const until = Math.max(...stings.map((each) => each.until))
        steps.push({ do: 'step back', name, at, until })
      }
      asked = []

      const next = lost ? null : wish.name
      if (plays && plays.name !== next) {
        const at = changeAt(now, phraseEnd)
        if (at === null) return steps
        steps.push({ do: 'end', name: plays.name, at })
        before = { name: plays.name, at }
        plays = next === null ? null : { name: next, from: at + MUSIC.gap }
        if (plays) steps.push({ do: 'begin', name: plays.name, at: plays.from })
      } else if (!plays && next !== null) {
        const from = now + MUSIC.lead
        // What ended a moment ago still has its gap, and until that is over the wish can change.
        if (before && from < before.at + MUSIC.gap) return steps
        plays = { name: next, from }
        steps.push({ do: 'begin', name: next, at: from })
      }
      return steps
    },
    state(now) {
      const ending = before !== null && now < before.at
      const begun = plays !== null && now >= plays.from
      const changes = plays?.name !== wish.name
      return {
        phase: ending
          ? 'ending'
          : begun
            ? changes
              ? 'wished'
              : 'playing'
            : plays !== null && before !== null
              ? 'gap'
              : 'silent',
        playing: ending ? (before?.name ?? null) : begun ? (plays?.name ?? null) : null,
        wished: wish.name,
        sting: stings.filter((each) => now < each.until).at(-1)?.name ?? null,
      }
    },
  }
}
