// What a word is answered with that names a kind of effect and none of them:
// the effects of that kind, each with what it is, and not the names that are
// spelled most like it.

import { describe, expect, it } from 'vitest'

import { deviceNamed, readEffect } from '../devices'
import { FieldReader } from '../fields'
import { GENERAL_EFFECTS, whichEffect } from '../general-effects'
import { issueLine } from '../issues'
import { checkPiece } from '../piece/check'
import { STOCK_DEVICES } from '../piece/sounds'
import { RENDERED_DEVICES } from '../sound/devices'

/** What a check says of a piece whose one part goes through `effect`, and of one with that for a space. */
async function told(effect: string): Promise<{ inPart: string[]; asSpace: string[] }> {
  const saidOf = async (part: object, more: object): Promise<string[]> => {
    const parts = { keys: { sound: 'tine-piano', ...part } }
    const sections = { A: { bars: 1, play: { keys: 'D4:4' } } }
    const piece = { title: 'A test', tempo: 84, parts, sections, ...more }
    const { issues } = await checkPiece(piece)
    return issues.filter(({ usual }) => !usual).map(issueLine)
  }
  return {
    inPart: await saidOf({ effects: [effect] }, {}),
    asSpace: await saidOf({ send: { room: -12 } }, { spaces: { room: effect } }),
  }
}

describe('a word that is typed first for an effect', () => {
  it.each([
    [
      'reverb',
      'expanse (any size), plate-reverb (metal plate), hall-reverb (large hall) or spring-reverb (coiled springs)',
    ],
    [
      'Echo',
      'delay (plain repeats), tape-echo (wavering tape), analog-delay (dark repeats) or reverse-delay (played backwards)',
    ],
    ['EQ', 'eq3 (three bands), parametric-eq (four bells) or ambient-eq (held sounds)'],
    [
      'distortion',
      'saturator (five curves), analog-drive (five circuits) or re-amp (an amplifier)',
    ],
    ['low-pass', 'filter ("type": "lowpass") or auto-filter ("type": "Lowpass")'],
    ['Highpass', 'filter ("type": "highpass") or auto-filter ("type": "Highpass")'],
    ['band pass', 'filter ("type": "bandpass") or auto-filter ("type": "Bandpass")'],
  ])('%s is answered with what there is of it, for a part and for a space', async (word, all) => {
    const said = `"${word}" is a kind of effect, and each has a name of its own, such as ${all}`
    expect(await told(word)).toEqual({
      inPart: [`parts.keys.effects[0]: ${said}`],
      asSpace: [`spaces.room: ${said}`],
    })
  })

  it('is the name of the effect itself where there is one of that name', async () => {
    for (const word of ['delay', 'Chorus']) {
      expect(await told(word), word).toEqual({ inPart: [], asSpace: [] })
    }
  })

  it('is a filter as soon as that is written which it is answered with', async () => {
    for (const type of ['lowpass', 'highpass', 'bandpass']) {
      const [[plain, written], [moving, named]] = GENERAL_EFFECTS[type]
      for (const [device, setting] of [
        [plain, written],
        [moving, named],
      ]) {
        const params = JSON.parse(`{${setting}}`) as Record<string, string>
        const reader = new FieldReader()
        const read = readEffect({ device, params }, 'effects[0]', STOCK_DEVICES, reader)
        expect(reader.issues, setting).toEqual([])
        const spec = STOCK_DEVICES.describe(device)?.params.type
        const name = spec?.choices?.[read?.params?.type ?? 0] ?? ''
        expect(name.toLowerCase().replace(' ', ''), `${device} ${setting}`).toBe(type)
      }
    }
  })

  it('is answered with effects that are there, and is none itself', () => {
    for (const [word, kinds] of Object.entries(GENERAL_EFFECTS)) {
      expect(deviceNamed(word, STOCK_DEVICES), word).toBeUndefined()
      for (const [id, is] of kinds) {
        expect(STOCK_DEVICES.describe(id)?.id, id).toBe(id)
        expect(is.split(' '), id).toHaveLength(2)
      }
    }
  })

  it('is answered in a sound effect with those that one can have', () => {
    const reader = new FieldReader()
    expect(readEffect('echo', 'effects[0]', RENDERED_DEVICES, reader)).toBeUndefined()
    expect(reader.issues.map(issueLine)).toEqual([
      'effects[0].device: "echo" is a kind of effect, and each has a name of its own, such as tape-echo (wavering tape), analog-delay (dark repeats) or reverse-delay (played backwards)',
    ])
    expect(whichEffect('echo', { describe: () => undefined, ids: [] })).toBeUndefined()
  })
})

describe('a slip of the pen', () => {
  it('is answered with the names that are spelled most like it, as ever', async () => {
    for (const [word, near] of [
      ['plate-reveb', 'plate-reverb'],
      ['tape-ecko', 'tape-echo'],
      ['satturator', 'saturator'],
    ]) {
      const { inPart, asSpace } = await told(word)
      const said = `there is no effect "${word}". Nearest: ${near}`
      expect(inPart[0]).toContain(`parts.keys.effects[0]: ${said}`)
      expect(asSpace[0]).toContain(`spaces.room: ${said}`)
    }
  })
})
