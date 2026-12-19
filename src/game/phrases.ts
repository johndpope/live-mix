// Plays music that was baked to files. A piece is cut into phrases, and each
// phrase has a file for what is always there and one for each layer that comes
// and goes. The files of a phrase begin together, on one sample. A file is
// longer than its phrase: it holds what still rings when the next one begins,
// and that rings on under it. So what is heard is the piece as it was made, and
// it can still change wherever a phrase ends.

import { ParamRamper } from '../core/automation/scheduled-param'
import { MUSIC } from './director'
import { LINEUP, MAIN, swellOf } from './layers'
import { createPhraseClock, HAIR, type PhraseTime } from './phrase-clock'
import { type BankFile, type MusicMoment, type MusicPlayer, type MusicStage } from './types'
import { playVoice, type Voice } from './voices'

/** The ramp of a file that comes in somewhere in its middle, in seconds. Without one it would click. */
const RAMP = 0.005

/**
 * What became of a file: its sound, null when it cannot be had, or nothing while it is on its way.
 * One that nobody asked for yet is asked for, at once or when it is its turn.
 */
export type FileHad = (file: BankFile, when: 'now' | 'ahead') => AudioBuffer | null | undefined

/** A player that can say which section of its piece is heard. */
export interface SectionPlayer extends MusicPlayer {
  section(time: number): string | null
}

interface Playing {
  readonly voice: Voice
  readonly start: number
}

interface Layer {
  readonly gain: GainNode
  readonly ramp: ParamRamper
  isIn: boolean
}

/** Makes the player of baked phrases. A phrase whose files are not there is left out, and the next one comes. */
export function createPhrasePlayer(stage: MusicStage, had: FileHad): SectionPlayer {
  const { context } = stage.engine
  const phrases = stage.music.phrases ?? []
  const layers = new Map<string, Layer>()
  let playing: Playing[] = []
  /** Everything that begins before this is on the timeline. */
  let reach = Infinity
  let over = Infinity
  let isFirst = true

  const isThere = (index: number, when: 'now' | 'ahead'): boolean => {
    const files = Object.values(phrases[index].files ?? {}).map((file) => had(file, when))
    return !files.includes(undefined) && files.some((file) => file !== null)
  }
  const clock = createPhraseClock(
    phrases.map(({ seconds }) => seconds),
    (index) => {
      // The last one tried is the one that sounds: it can always come again.
      for (let step = 1; step <= phrases.length; step += 1) {
        const next = (index + step) % phrases.length
        // Those after the next one keep their turn: all at once they would share the line with it.
        if (isThere(next, step === 1 ? 'now' : 'ahead')) return next
      }
      return null
    },
  )

  const layerOf = (name: string): Layer => {
    const known = layers.get(name)
    if (known) return known
    const gain = context.createGain()
    gain.gain.value = 0
    gain.connect(stage.out)
    const ramp = new ParamRamper(gain.gain)
    ramp.set(0, context.currentTime)
    const made = { gain, ramp, isIn: false }
    layers.set(name, made)
    return made
  }

  const play = (file: BankFile, to: AudioNode, start: number): void => {
    const buffer = had(file, 'now')
    if (!buffer) return
    // A page can stand still for longer than it plans ahead. What should have begun meanwhile comes in
    // where it would be by now: from its beginning it would run on under the phrase after it.
    const now = context.currentTime
    const late = start < now ? now + MUSIC.lead - start : 0
    // Nor does it come in where its piece is over by then.
    if (late >= buffer.duration || start + late >= over - HAIR) return
    const voice = playVoice(context, {
      ...{ buffer, to: { out: to, room: to }, gainDb: 0, place: null },
      ...{ at: start + late, from: late, fadeIn: late > 0 ? RAMP : 0 },
    })
    playing.push({ voice, start })
  }

  const put = ({ index, start }: PhraseTime, wanted: MusicMoment['layers']): void => {
    for (const [name, file] of Object.entries(phrases[index].files ?? {})) {
      if (name === MAIN) {
        play(file, stage.out, start)
        continue
      }
      const layer = layerOf(name)
      // One that leaves is heard going: the beginning of what it would have played.
      if (wanted.has(name) || layer.isIn) play(file, layer.gain, start)
    }
    for (const name of wanted) layerOf(name)
    for (const [name, layer] of layers) {
      const comes = wanted.has(name)
      const swell = comes ? swellOf(stage.music.layers?.[name]) : LINEUP.swell
      if (comes !== layer.isIn) layer.ramp.rampTo(comes ? 1 : 0, start, isFirst ? 0 : swell)
      layer.isIn = comes
    }
    isFirst = false
  }

  const takeDown = (which: (each: Playing) => boolean): void => {
    for (const { voice } of playing.filter(which)) voice.dispose()
    playing = playing.filter((each) => !which(each))
  }

  return {
    begin(at) {
      clock.begin(at)
      reach = at
    },
    schedule(until, moment) {
      takeDown(({ voice }) => voice.until < context.currentTime)
      while (reach < Math.min(until, over) - HAIR) {
        const phrase = clock.at(reach)
        if (!phrase) return
        put(phrase, moment.layers)
        reach = phrase.end
      }
    },
    phraseEnd(time) {
      return clock.at(time)?.end ?? null
    },
    section(time) {
      const phrase = time < over ? clock.at(time) : null
      return phrase && phrases[phrase.index].section
    },
    end(at) {
      over = at
      takeDown(({ start }) => start >= at - HAIR)
    },
    dispose() {
      takeDown(() => true)
      for (const { gain } of layers.values()) gain.disconnect()
    },
  }
}
