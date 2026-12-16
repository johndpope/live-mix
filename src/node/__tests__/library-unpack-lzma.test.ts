// Streams of LZMA and LZMA2 as two other programs write them, taken in pieces
// of any length, and the same streams cut short or with a bit turned over.

import { describe, expect, it } from 'vitest'

import { fromBase64 } from '../../library/__tests__/fixtures/base64'
import { joinBytes } from '../../library/__tests__/fixtures/byte-writer'
import { Incoming } from '../library/unpack/bytes'
import { lzma2Dictionary, LzmaDecoder, lzmaShape, unlzma, unlzma2 } from '../library/unpack/lzma'

const TOO_FAR = 'This archive is damaged: it looks back further than there is anything'

const letters = (text: string): Uint8Array => new TextEncoder().encode(text)

/** A number after `x`, by a rule old enough that another program can follow it as well. */
const after = (x: number): number => (x * 75 + 74) % 65537

/** Words in no order: they pack to an eighth, and look back as far as there is to look. */
function words(length: number): Uint8Array {
  const list = [
    'kick ',
    'snare ',
    'hat ',
    'soft pad\n',
    'bass in D minor, ',
    'a ',
    'and then ',
    'bell',
  ]
  let text = ''
  for (let x = after(1); text.length < length; x = after(x)) text += list[x % 8]
  return letters(text.slice(0, length))
}

/** Bytes that no packing makes shorter. */
function noise(length: number): Uint8Array {
  let x = 1
  return Uint8Array.from({ length }, () => (x = after(x)) >> 4)
}

/**
 * LZMA that spells every byte out and never looks back, by the range coder of
 * the published format. `lc` is 3 and the others are 0, and `before` is the byte
 * in front of the first.
 */
function spelled(bytes: Uint8Array, before = 0): Uint8Array {
  const out: number[] = []
  // The chances of a byte, for each three bits in front of it, and behind them the one of a match.
  const chances = new Uint16Array(8 * 256 + 1).fill(1024)
  let [low, range, held, waits] = [0, 2 ** 32 - 1, 1, 0]
  const shift = (): void => {
    if (low < 0xff000000 || low >= 2 ** 32) {
      const carry = low >= 2 ** 32 ? 1 : 0
      for (let i = 0; i < held; i += 1) out.push(((i === 0 ? waits : 0xff) + carry) & 0xff)
      held = 0
      waits = low >>> 24
    }
    held += 1
    low = (low % 2 ** 24) * 256
  }
  const write = (at: number, bit: number): void => {
    const bound = (range >>> 11) * chances[at]
    if (bit === 0) chances[at] += (2048 - chances[at]) >> 5
    else {
      chances[at] -= chances[at] >> 5
      low += bound
    }
    range = bit === 0 ? bound : range - bound
    for (; range < 2 ** 24; range *= 256) shift()
  }
  let last = before
  for (const byte of bytes) {
    write(8 * 256, 0)
    for (let i = 8; i > 0; i -= 1) {
      write(256 * (last >> 5) + ((256 + byte) >> i), (byte >> (i - 1)) & 1)
    }
    last = byte
  }
  for (let i = 0; i < 5; i += 1) shift()
  return Uint8Array.from(out)
}

/** `bytes` in pieces that all come in the same memory, as those of a stream may. */
async function* inPieces(bytes: Uint8Array, length: number): AsyncGenerator<Uint8Array> {
  const memory = new Uint8Array(length)
  for (let at = 0; at < bytes.length; at += length) {
    const piece = bytes.subarray(at, at + length)
    memory.set(piece)
    yield memory.subarray(0, piece.length)
  }
}

async function gathered(pieces: AsyncIterable<Uint8Array>): Promise<Uint8Array> {
  const all: Uint8Array[] = []
  for await (const piece of pieces) all.push(piece.slice())
  return joinBytes(...all)
}

interface Stream {
  readonly packed: Uint8Array
  readonly shape?: Parameters<typeof unlzma>[2]
  readonly dictionary: number
  readonly size?: number
}

/** Unpacks an LZMA stream when its shape is given, and else an LZMA2 stream, which says its own. */
function unpacked(
  { packed, shape, dictionary, size = 9000 }: Stream,
  length = 700,
): Promise<Uint8Array> {
  const bytes = new Incoming(inPieces(packed, length))
  const decoder = new LzmaDecoder(dictionary)
  return gathered(shape ? unlzma(bytes, decoder, shape, size) : unlzma2(bytes, decoder))
}

// 9,000 letters of `words`, packed by liblzma 5.4.5 (Python's lzma, FORMAT_RAW, preset 9e) or by
// 7z 23.01 (the packed stream of `7z a -mhc=off -m0=LZMA:lc=8:lp=0:pb=0:d=4096b` and so on).
// A window of 4,096 bytes is gone round twice.
const STREAMS: readonly (readonly [how: string, stream: Stream])[] = [
  [
    'LZMA as it mostly is, by liblzma',
    {
      packed: fromBase64(
        'ADCICmcjkiGVEGFrpoSh0pJm/fH5baODlHm4PKunbVIWVMvO8O/nzQTPhuE+Nmj7pRD0M2NrvzXIW5Q923A/HvnaAI/5XLQooU6ngHWKFZzmHcS/bbT1zbEtftqSw9flRYLRUQuaMvhm7+qEdEjLB93c0q6t/XfZqi4eT1ILJxZN0JTEa/e33W7SO+tHdgyxYbUfQ7NOgy2UAP6WJX6l512Q6pKewsiQkC1ssk3OiYQsl6+QMOFom3LdpIQ+aEF5yP2i+M8NNqaSWKa7Oh4fq+Biu93LYR0Zh6M1y+l0ffVLM+xREBnDYXXcfcikCqVJeVdrZiQc2/OWKqcRqp1HqFE1tbqsSS5ETDqGj/QFLlBkTPB09fV4pLdbAYXW2lOqkSLLCmZq6+0gHlVFnfK80J6Ik5sC6ywlFDo2mN5oUT8scNHmsFjsva4hZKrgEqgosrRQ/ZmP/LvjlUC6T9y9wBlOIGOAq+Hu4ING7zoSoAmtx3HfDT/FeFuED7KTo7u4RmTFN4Mdy3057fh9dnZ/unhk0Ra3ThihHamXEXATiHppJKxwFjubnewxmR6XjzamWLOJACx6yVzxu2e8b3OaUiZi6wVW6JWD44sM/mqqcJZk3+EQOkByEBdm7YScRysUkLQOkEZzBy9x6udHfX7T3jd23kEyyQOj625JM1qiD7KxbI3dRnr9WUp4/O5lnSXHnXSYzmSWDTR71pAWA5BvKy3xxBZ/fQtDAdFg/hK6ijewm7zGg3AfHfEzMdfDbw2Zedag4wcFmO04weRYP0yi0yuueKhrivIFuX3yLFdi0JFBSCzNCRglW4SZIjUjMXhDSzSVCyWKNem+Wz6h5uWufpOubqo0tPQT3xmWsjeo58tOLqKUqr24BGUX5cw+G0tC2E/cvWy92GoU8zeQC/nSjSeSFyX4zTLN7+DyRhIg//yTK5/ts42Akm3vz6wWkymCBK8uL+GSNMCUFJA5qx4zNIhaxYH0j4AvpJFE+cxZzs1eO6EtYufihMPyOticnqfKzWsZVuzZnYStDfHtbDJbgSVWKyPyfPh2tvIfytZ5PeSPhjTogHerDfohnGC2Yqjt/cETVjHkVaNQoz5Mx7LhrbUkg16ulewiALlQg+/uhtZhhzLlhTFy7z8zqi3C+oBqLyHzB0vlx7wI9EzbEWZ7keYT5T5Gt2P1hyXV3o3gJFqWOk8yiLfvhmpsaz+BwFh8VSDBQHNwi/qVAQKcXOMCH+5muiUibslGGH4UvxEL7rn6sMOuXONPiXIzRmf0R681wG7MsISLMwnOuij5jNd9K8GTz4ggG3Mh0gwKM5ZTpCfDuOh5VeonVD4gyGf/GAwbU3ph4kLSQpRmkwLQhLCIbl9YL1dJik8QqIvJra98YllR2guOD8yU+szGRP7la6oB0co9tbIbIPk+WzLUibn3Qkkc5SjEEsa+eMuXdzHhKiVC+IZMIiaCtP/2zo/V',
      ),
      shape: { lc: 3, lp: 0, pb: 2 },
      dictionary: 4096,
    },
  ],
  [
    'LZMA with a window that holds all of it, by liblzma',
    {
      packed: fromBase64(
        'ADCICtpTMNe+8X7KdBYvh+Puo9ONLR8uJEe9qDXM9A4eKFS92E0F1x3lWHKxjOkaeZwtPM4hyZBzdxGR74lKIRELm+hpM3Xf/4Rri9uh6TqKjrg1RVZTH3foCQEM5kkBosNsrwCSQHQuTLBnlTNWZiN+/xyc6C7mVlR7fGamKlNudLMIylh5Ppc0I7yhH7wuCd0Ci4AjFWescGuJ1i9yJ0brAwXycilKEd4IBWk2/tlwqNQAHssBgVIKYO7toNAhwlYSCeaXvMCOeW0eFPPcZg75D2UQJyua2GQiipS0jRGyW3XHlMJOzDW1n8uE/Nigm4j9gEqahZDSPs3w4Rdv3a44q19SOt2zyt1nMSe0ltXXl5P0NYTVIa42YPHSCLhDAknNPDpBGvMkj2XKg0q0oCouWsc7C0OuS0hiHfwjQEZws4fCXh2MM29xbr0d+mFiAJ3kq9cbQ4eE7lukT+8TkOSQSie0ITgL1H7S/6HquOeeJqKctCylF3IdcgZg4p7iFq7WT6iHq6lQg3DVV+0zSjiCrbAJ1QR7sAQCVX+yi9MhxNtupqMP+P25xu0YCnaa74+20c+jdNoTk2ADahLjhBUGFNrwHi+rsnHDwE+e1sUtdQDHV00UGNmSsMqMAQ32MyTfzMJi+wEK3Sp0Wyz0/e2EnRyKUS3VbWFElWL2DTHJZm7sa2wrdKxOn+QvJLwQ3Vwys2bevB9HC5OA9n144UH6+xb0cd627FeUe40Sval+Z/mUpSLw3PRO4dGLCyEt47xJpVwv6a1U0kWbdPhK4BL1nna/4OHPIbPWphZXWZzcN+jStsXTvIp9/89DYO7VaqdYOIfMtLlGMsiJ4F5GB9ilr3Wh/zO4gL0iyyU8VK23EGwlNi9JDPyAtjkAyu0snXWI821csGLPUJrqy/yAgJjf1kF/D3i6mPA9COiqUv/NPydiU0LsBe+ZXyeDC7tyPGY20K+MLMqUNpMEX6C1hirpZflBDDROhLw0S848tGBpDkePjO/HH5mnvAVI0c2mNdKG1q59AclWkpjkA7WZ5v0dtY6lvZuaX3Hv1g3nmusXdojFdLqlGujYDm9QWW/ptCw+x29wacLLkXpMYQpdKjnC+IEElxyALrbf5TDwxxB1DL0OMgxOiam15FLq40vM8n/ltoNOsKExyAThfzrE/s+LWRstzxjkWIFC61aIBNT97bjRCMA5gfGelharEvTllE0t76JKkTq+d5pMxjcOGqzhtOBNtm+nw/HJRs/SJCGrYPHrShUqT7559OTBSdOSHUVDL+Arh6Y6RRcLX6RjIikURNF8gk09Gs4RfnKfKCBFsvtWoZjw5vHefbeWUKGvshq7gmmgy3iMg8qbrJ0lYDdEDI+7R/h84p6R9Yub101YbMntRuSNHhQZPoIl4f4KnS1oq0hpNgKghPowY94l7QTvmoTa/jGLQxXdwkq4z/8+7SYA',
      ),
      shape: { lc: 1, lp: 2, pb: 1 },
      dictionary: 1048576,
    },
  ],
  [
    'LZMA that goes by the whole byte before, by 7z',
    {
      packed: fromBase64(
        'ADCIS8SyhdVhKK/1hsgeeKbuxNi2EZQkBE76YQHu2ndimhHmpPd+kbXwdQmGbwUZQE8b/Sa5PanlbjFBnbgtyp2/Xq+KQaKMp0dzsSQGtRSWaNGU8Gr3xfRNVclupTuhv8CrjBJxmiVOVPdtaYHl2mMu19h/xCAldTnsYIgsXxMFkW7CRrp0IVAU+QwesiJFAJ8EI+24JRD0ApztUzFdwxlinjoI/uey1XGMNFbll2x46qrb+EbxzndD6PsOWXAQ65LBidtnxPjN7WxlKdIzjEUVDP+blF8TGByuoxmKGyiqz0ss5FPJAoJ4rvRPfASNSwDVM5Mge2RKLyoiFiTMFRtrDidHlDD9SMI+NOwmtxbubWy34R9w+FuimCnfBXi9+CN79N0jEhFYmGjK3aKvOos7D+FUFXMICXOFOeqy2DqCfEKQqTOPwtUlYTEBqII8RW7j5Rxlwh/Sp6WTw86xBKuod3BH0v+h5JZpSiPjd7pYFjzEg8X/wOufnGcLKQGcriim+v4jFBOBqOYjbRH8YcvKeD0YnAu8790c2ifL/QOG05arM5xqQsXeEu1JILRMAzN9tX64PwVZEOARFrFN/nDFXycfk+zTozCnDXEuSaoS3SmI6X8e38++ZZ6wroaeIe4FU4aGPC+vAzIAt/aSDrtSeT8AW2FiuHwemUqf2d7GVe01Iua5HrZm+4jsL5M5Bx3PB0WLuTtXvACpBdlQybKDJp/K/cB2uIS8sLL060MjSnRKJmbds6ei0d9+6EOh7d3cpQmljKGaqRKLI3RQgol6wL3GklLL03Qi2tl6Cn2MOMbOYDqlHzdcvxJtDTBQIXhKmkRjxQNuzfpSFN9dFABAPHbIPt4PfOThKICOcFb4dQ9rGwUYNZsZN0LYtu0qcD4v9W3MiCSGnFejhpRB/AwrSRguWC5+Jwm+raaGFT/1V9c7JSNDUJBMZz9K5HfZcinBCVfCkmCssQGoA3/Dz9STWDRDRNLGk8fGyURg+TuEkYSB4JsowFbLHyhdTZT5A0/6u18LyXhTo6v7H6/HzcSk9ZNeg4f+RwQ0dKpc6mfKRMgMJuuEccfdI+D/Q6d+1y6UfYFCzb3Lla8FSTEtZ8q4FC84itniaZKFO5T/ec07WQL7+qLurZTFCCq2WjOkwHNaXJwtLlulros4sA0lrWdM9wbYiGmgCIbiy15BzGhSqYMzIG704pgLktUvOupQUx9qtd/5+kZmZ7o8MKd9ZmyudMOJfKEQksPKhfeEUvPpKWKqZGJH4Dq9sccxFgXWaNMFh8mzmxsEbLFNRwe1cjzDeAHxoXU5WpD9ojESxuPwH3z34fyQlXwCf3flx7kmFYsejbwElOtphhEtcS0VgqJK84j0qAcS8N8G1gELUNGfAcNxsSEjb5RJM3+kGJ8SCJF9+7rHUCV7G5rQTjemR6WEU85o7xmgSBmpR4Mm/cfOEvOLZmWs',
      ),
      shape: { lc: 8, lp: 0, pb: 0 },
      dictionary: 4096,
    },
  ],
  [
    'LZMA that goes by the place alone, by 7z',
    {
      packed: fromBase64(
        'ADCICmbjCcjLKJMRhOzi230vFSkzc1G0iGciY+ypaALYzJWTzaCU3+W4xBJqAnMG3lj5/YJGw6kDNAgoQtgNwP+DtoIfDYvgvUL3IIj4dT5JwEJCan36W3gFFh4//2zyKDpBcQAlnAXmwe10GuL7DFOr+0NkWUwxCCzfFbNzXCnu0E9KmQTJ5oNxBWLpkvk0itZsx0YDae9alrau731fBuDuBJNizx8ipyPjER93HMQtAIOkVKxz6jL68Qiuq/yh7KgBFjQH9dF7e6zDEB8Id8MOvrghDdNDaTQ6X0plPJxrxhBmO8Fcpq5JIntmhVZ/JtFc09TDvpw5DYBt6mYvyqNHmruR0HpePDl2j/ciNnRT+k5T6DoY3E702JjeWTmbp+9Gu8bLBjsbMipX8S23sSAciikxIdXyjmDpWDTJYysV4zcP64rXuUOrt2irlsMtldDh7Q78qQ3KVUQEFckwyVaUL9kBtROek/96faI6qw3lX6144frb9W/yxQOV2+YACiX26WTb87/pMUESwpFdLv6vLywZQ+OrYnzuMusDEzUtF1FdeevJYYRPFjyPanrSzrA8MKyXHLqCRhrVflkNzsBVRbDzfWF0x5kobhoVNwrcmUsSBOIg4dQVdeVx2RyV4paH5wsqa1De4052Mq02ShiWvWel8b2LqmJbf7ZJVkBBin/BRreJ71zewtafh5W5ocpazyqjxZYHn0vXqvdyar1GeliuCBFCZHydo4z1cNTayZ6R4mPx32nXGtMvyV6Lunv6pxFn56vkTH8HO2+V+wSBCibIAu7NH36Kk8+RGPpr7ZqtSfjHs1xMz8NS3x3g8mtJO+bcVzs73xtsp6btn9nD9cCyaPM3xCCL8vmQQx1rjk0lNJtieBYsMX5zYSsPhGihF++xFiVg56BmdAASa1rSCspNgaaKLPlyj601eLn/bXj6TiLQbQjYZV3YCAeFZNTOqtMW62W4xp3kcwG71pLgW1MyuP13D9Ays2MndDn6DV7fyWOdifbNEVDwlBAak8NMGemUrMts8QyNacElsX+2dq6h8DyTXcOfHU95vTAVnTO0+fqO2K9C0DL32UWDqEshh13jHIVQzdy0r5OQlrpuT5TxjPCN49tifW/g66g8hFDGWSCx2WPKnV9BRMVmNbtnsdGbkd3QajcX7qCHKXdVGX3r3J70kmFQMrFwB+yGyjg8yVeV6VjuBFxfWkboBi7nIUx5WZo8JJCfvJ5NQBoA45tg7aqE43eiBTBcEL+Z0hNHZHzp89qq31lyMJacJke9FfBBRsIxGohGdPO5kwqN4JO0iYhu6/6LZ1gCn9V3n6craDd4jijnvKxmb0QOWQ//xgZVXaEQvrViTU+FNwWT7ByOa4ZihK9vYKx4nRsVyS06zKTpLFSoaaWQkUtTBCHWvu0fyiEgtftrGm0JURbtyUuj9MZMWNot4P1RygZOjnOn5wIn6CCJhCCXV1C+ng61eCp9pK+/Zk4095qsWjzmX2sFwqCpoK0u3LT24HwjFTw=',
      ),
      shape: { lc: 0, lp: 4, pb: 4 },
      dictionary: 6144,
    },
  ],
  [
    'LZMA with every setting at its highest, by 7z',
    {
      packed: fromBase64(
        'ADCICmbjCcjLKJMRhOZ2qSDZc0m22h/jJET4FoPAju27Lt/oy01vYnEj7YmgvUcj06PSxgZiTdNlLCt1ypgNdEzPuBQ0yo4uqcGLmeQZImcluszOyFmjzdUH1gB8KdkTU/Lh8J1jVrrIABKYK2rb6kZiB+QpM+YmSvkJTvCTJDfz8Srm61M4HS6Nnb0Psj4k7gqmHbOEqUqBpa+ReD9srb1eawUE3x37kJe480gPR0H85zFlqjitCq3EtYWdsd9KBzJI7xKo1dKEJCYgIbuJVod+xZ92P6CIz2wSIu4OuAHhsXr1pba/iHGnXb8miVJBOYIJ3oFSpD0ZxGuyy03vdOcwG15yJYYp57geEYyUT/Sw51rIy4bomKo6XKetawoIoO4WhnBxfZZpG2/5nv4jviuy1TK1o70EZ1TFzRtcSrxUpfItNNlv2nS4KBRL35ipX91dJA7K7+NGl7/IxMeZRZ+MMjF+hu0rvtTMggpqaINiRom3y9wbksm02acAkTqg6pptPkA2jQ/vh5jqoJXO/mGudC9FDvvmCyebEiKbMeS2n0YzrbbMO+0kP9pEOL4Ftt5gQC+RIVFXpV84fd8uobRJEQXDPeV43RiRpbqK4m4+RtmiLDI1l9Dt4TLUnW942QwRkArLY4qLjjl3j2B4QLOCQnMrP1HrOo9oqs0Mp6FmOcu4J+SybjmhMgNasa6W8MZHFf5cLWzHJaaprfac/4/sdK/hIFe/mbnkTEw4M5gG2I+TU/yEl/mnWy2SThZSAGfBiypK8dHoaDduzDSBrFcDiu+yn06pk31bu18IulL5yKDvOo4l8oqBEsYBpyW7Odk4i0pL0Ylhf8Gz2kQDu13VgOyvfv2eh3OzpO9yqrgarHF9+EzxKtGZob/HSE/d27s7EITyjKrp7tjJ80Qq+67Xj0AOYw10bqqSst9cYXXwE6mbjz6UfbD+MF2q0/Tz4r01MQHoOMJU9aeAvVCPaL/7D7vSs4vQBlMzFiamGA+NruvlaVN0juON3CW/Bg2NGVJUmUWqWvCL92oX8cCiv6QWurwIjr9ZGOWnDH1LuTN2ddHzTtCMcsM5lQd0fqVLaFwdZhMaIGbZCEW7Ps2K/fLU4aijASVN4F5WZXsgZ/8TTisr42h99M7X6LUWTpsuQWOMoBuKFbhOwSYUzTE53KC/x0YQcOmsHQ+W4qzFPtNv9sr5EWTFh7KzHl43tSgXfZD++1Wh2fJONaEErtS+lj63Elk5vvTVGMl+e++8t0dhJFeFyxWNeFsgYLwBIpCjlKB0GXQ9iKxUz8u98UTqJs5RaRDWz8w3apHrPsb9T01hd2jsbQuhyG76GCrQPCD5r1VQS18J6Ye7aCI6+PEDMki62ggLXQTUQAFhVIvv8J0FmxBy7lneFu0z1nCNYyUUsUlFElmzXfQd01FOGGn3a0Sqkas+sf+ZWah+aSjWMlpj+0EhdTt4sDtzTanTRIAro3pTkws/a10OPJiiQB9ttVjvHhDS88PoDhi4OjvCEHA=',
      ),
      shape: { lc: 8, lp: 4, pb: 4 },
      dictionary: 4096,
    },
  ],
  [
    'LZMA2 as it mostly is, by liblzma',
    {
      packed: fromBase64(
        '4CMnBEddADCICmcjkiGVEGFrpoSh0pJm/fH5baODlHm4PKunbVIWVMvO8O/nzQTPhuE+Nmj7pRD0M2NrvzXIW5Q923A/HvnaAI/5XLQooU6ngHWKFZzmHcS/bbT1zbEtftqSw9flRYLRUQuaMvhm7+qEdEjLB93c0q6t/XfZqi4eT1ILJxZN0JTEa/e33W7SO+tHdgyxYbUfQ7NOgy2UAP6WJX6l512Q6pKewsiQkC1ssk3OiYQsl6+QMOFom3LdpIQ+aEF5yP2i+M8NNqaSWKa7Oh4fq+Biu93LYR0Zh6M1y+l0ffVLM+xREBnDYXXcfcikCqVJeVdrZiQc2/OWKqcRqp1HqFE1tbqsSS5ETDqGj/QFLlBkTPB09fV4pLdbAYXW2lOqkSLLCmZq6+0gHlVFnfK80J6Ik5sC6ywlFDo2mN5oUT8scNHmsFjsva4hZKrgEqgosrRQ/ZmP/LvjlUC6T9y9wBlOIGOAq+Hu4ING7zoSoAmtx3HfDT/FeFuED7KTo7u4RmTFN4Mdy3057fh9dnZ/unhk0Ra3ThihHamXEXATiHppJKxwFjubnewxmR6XjzamWLOJACx6yVzxu2e8b3OaUiZi6wVW6JWD44sM/mqqcJZk3+EQOkByEBdm7YScRysUkLQOkEZzBy9x6udHfX7T3jd23kEyyQOj625JM1qiD7KxbI3dRnr9WUp4/O5lnSXHnXSYzmSWDTR71pAWA5BvKy3xxBZ/fQtDAdFg/hK6ijewm7zGg3AfHfEzMdfDbw2Zedag4wcFmO04weRYP0yi0yuueKhrivIFuX3yLFdi0JFBSCzNCRglW4SZIjUjMXhDSzSVCyWKNem+Wz6h5uWufpOubqo0tPQT3xmWsjeo58tOLqKUqr24BGUX5cw+G0tC2E/cvWy92GoU8zeQC/nSjSeSFyX4zTLN7+DyRhIg//yTK5/ts42Akm3vz6wWkymCBK8uL+GSNMCUFJA5qx4zNIhaxYH0j4AvpJFE+cxZzs1eO6EtYufihMPyOticnqfKzWsZVuzZnYStDfHtbDJbgSVWKyPyfPh2tvIfytZ5PeSPhjTogHerDfohnGC2Yqjt/cETVjHkVaNQoz5Mx7LhrbUkg16ulewiALlQg+/uhtZhhzLlhTFy7z8zqi3C+oBqLyHzB0vlx7wI9EzbEWZ7keYT5T5Gt2P1hyXV3o3gJFqWOk8yiLfvhmpsaz+BwFh8VSDBQHNwi/qVAQKcXOMCH+5muiUibslGGH4UvxEL7rn6sMOuXONPiXIzRmf0R681wG7MsISLMwnOuij5jNd9K8GTz4ggG3Mh0gwKM5ZTpCfDuOh5VeonVD4gyGf/GAwbU3ph4kLSQpRmkwLQhLCIbl9YL1dJik8QqIvJra98YllR2guOD8yU+szGRP7la6oB0co9tbIbIPk+WzLUibn3Qkkc5SjEEsa+eMuXdzHhKiVC+IZMHYLk4AA=',
      ),
      dictionary: 4096,
    },
  ],
  [
    'LZMA2 that goes by the place, by liblzma',
    {
      packed: fromBase64(
        '4CMnBDEkADCIS8SyhbzJGaQcFMR2QCLZMoSpi+999cpRTmfrfm81vHsk/3C0vclqYv7yU2+Z6HpblN5Fnwu4fgYhOqUYuve37Pfxuc/FwCHsBdIZDGN8bhj5KcRJ3K9LRDXt8AUdKZSU0J/k7/N/MXErvO7CZPTDjwZRYXiV4IjROYQ8vyw4rHblJPUTQ7o4pkWs+XkqKrpthPDF7ZRsbT7EO5RP56gBxxbsni3OQfP2UUgZq1LWKOsDwnQ/2hZoHr93T/f2xsE3/rkkbdIyZFS4n27CDgUE9BWayLFHrWcWE+Jo9uPN7AMrcTiuLGiloKQvKuTRi66JN9T3Rhsr0sr0EcD5iI9tdOMS688nUXhF/yMI+uhr2FRz4u5VypqVK4daSKIBujUor9n9dQx9Qx/OcyikU/pB8wt54U9Su2Xtb3pvWnq0lhQqenEvna59Se0fV3Fj/I2/a00o63IC0TbwnfeH77uni10lHyGrxsX8EcYVrzHph5FyPhgYcz/44hvGoi02hojJ3Xnlms5y+c4fBbiH5DJqB2UFhFw1Autc4vcFt2lnvJw5pPeMP4xQUGrsq5s2mtctWuDeBq+RJdn5KJB0p0pHJM2sBEHvTlNlPS76r5vD///+33OrpIt78949dpz87RR/Ym7l+VVY6V8daV8qZ0xtmpFiM0pPiPvBjjO6Dr79VYqCZYm8LU3w7CpLuNemk8/bugM+OOwX6qHwf+K2M2txACPByfBPyvXlCYWt3XeSsqKUaSTiKyG7pvRtYclLPWHAYD81DNmkbB1CT1VI7je5xaqAlhe439vHrCu+pcb/TOeCVSiYIGvE/5yNb9L15R6HfQ3EDloHyIqhOm8PDrmJGHrD6rsn0M6Zpz8Louc+F9bP+RiufXHPiAx9lX6cVeq0HmAmJAL8cufoJfgR6QRdyy/EjYyiuj5u9kAPXEFLyyUc+kTpeqM1NrfGVNbPOMJYa/EC2t/TqGXImgUT603NozzD4DLMsomT1eg69uX6eYVUUl49Iidz7x7J5BMAG0gA9mPZ8nu2ghDHWy0rfkYgzYdFt00+Q1GmlzklpCemqiAPRrn9AC3UftTnQET6a/0s1dKf29lkJRyOkAnQPEn56Uuepr8C0zThmrapjUtwneU6kYzigFvIryenp+ip7hYPViO/iuOP7bWW9qWSLp4dbL+xppRqOFoHgtc0wep0o4QO63lrousHclAtPck1BO4qhJU9YdB8sDoR1vLJ77XNmNydU2xnNt58UZS1Y+Rqx0YiqIqcvtV13Hj8UwQWU52vWCbR0UUhUTiC85al88wVjWfKhLWK1+HDpopPHSe6EQvpoXHwux8+KUt577A8Qg54/nQdxtOHb5eqfUzuwgRq3ZgewISOlBhXTXMfX++DEYa5fmTECHqloRT5KnObnl+QV7Y6MDnlPlBAGzl5YasOAA==',
      ),
      dictionary: 6144,
    },
  ],
]

/**
 * The end of 60,500 bytes of `noise` and its first 20,000 once more in LZMA2
 * (liblzma, preset 6): what comes after its first chunk, which is 60,475 bytes
 * as they are.
 */
const AFTER_NOISE = fromBase64(
  'wE44AFhdAEKPWU1Caufj4epLZOtxm3vFXeqiTtDnHk83epziw1hgviAJHsHDtoH5+8RfHO4Dv2OAIWHRPwWmLKVZkx0FZVgqTHiba1BqNsqnFnoRbvoqVvpFABKjAAAA',
)

// The letter a and then five bytes from one before, and from two before, by a range coder in
// Python, with the settings of a first byte of 93. Liblzma calls the second corrupt where nothing
// is in front of it, as it does each of the streams below that is made of the two and is refused.
const FROM_ONE_BEFORE = Uint8Array.of(0, 0x30, 0xc5, 0xfc, 0, 0, 0)
const FROM_TWO_BEFORE = Uint8Array.of(0, 0x30, 0xc6, 4, 0, 0, 0)

/**
 * One match in here takes 18 bytes, where most take two or three: each chance it goes by has learnt
 * the opposite before. By an encoder written for this, with all settings at 0. Liblzma reads the same.
 */
const DEAR_MATCH = fromBase64(
  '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',
)

/** Ten million zeros in LZMA2, by liblzma at preset 9e. */
const ZEROS = fromBase64(
  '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',
)

describe.each(STREAMS)('%s', (_how, stream) => {
  it('comes out as it was, whatever the pieces it comes in', async () => {
    for (const length of [1, 64, 5000]) expect(await unpacked(stream, length)).toEqual(words(9000))
  })

  it('is refused in words when it is cut short', async () => {
    for (let length = 0; length < stream.packed.length - 6; length += 13) {
      const packed = stream.packed.subarray(0, length)
      await expect(unpacked({ ...stream, packed })).rejects.toThrow(
        /^This archive .* was cut off\. Download it again\.$/,
      )
    }
  })

  it('ends, and is refused in words or read, with any bit turned over', async () => {
    let refused = 0
    for (let at = 0; at < stream.packed.length; at += 3) {
      const packed = stream.packed.slice()
      packed[at] ^= 1 << (at % 8)
      try {
        expect((await unpacked({ ...stream, packed })).length).toBeLessThan(2 ** 21)
      } catch (error) {
        expect(String(error)).toMatch(/^Error: This archive .*\.$/)
        refused += 1
      }
    }
    expect(refused).toBeGreaterThan(50)
  })
})

describe('LZMA', () => {
  const [, mostly] = STREAMS[0]

  it('gives as much as it is asked for', async () => {
    expect(await unpacked({ ...mostly, size: 5000 })).toEqual(words(5000))
    expect(await unpacked({ ...mostly, size: 0 })).toHaveLength(0)
  })

  it('refuses a stream that says it has ended and is asked for more', async () => {
    await expect(unpacked({ ...mostly, size: 9001 })).rejects.toThrow('This archive is damaged')
  })

  it('reads its settings from one byte, and refuses a byte that stands for none', () => {
    expect(lzmaShape(93)).toEqual({ lc: 3, lp: 0, pb: 2 })
    expect(lzmaShape(224)).toEqual({ lc: 8, lp: 4, pb: 4 })
    expect(() => lzmaShape(225)).toThrow('This archive is damaged')
  })

  it('goes by a window of any length, and of 4,096 bytes where it is said to be shorter', async () => {
    for (const dictionary of [0, 4097, 5001]) {
      expect(await unpacked({ ...mostly, dictionary })).toEqual(words(9000))
    }
  })

  it('comes out of a stream that is longer than what is read of it at a time', async () => {
    const packed = spelled(noise(100_000))
    expect(packed.length).toBeGreaterThan(2 ** 16)
    const shape = { lc: 3, lp: 0, pb: 0 }
    const all = await unpacked({ packed, shape, dictionary: 4096, size: 100_000 })
    expect(Buffer.compare(all, noise(100_000))).toBe(0)
  })

  it('begins no match before all of it is there, however many bytes it takes', async () => {
    const behind = 'and then a few words more, which are there to be read.'
    const all = `${'b'.repeat(93_604)}a${'b'.repeat(52_576)}a${'b'.repeat(102)}${behind}`
    const stream = {
      packed: DEAR_MATCH,
      shape: lzmaShape(0),
      dictionary: 2 ** 17,
      size: all.length,
    }
    expect(Buffer.compare(await unpacked(stream, 1), letters(all))).toBe(0)
  })

  it('refuses a stream that looks back to before its beginning', async () => {
    const read = (packed: Uint8Array) => unpacked({ ...mostly, packed, size: 6 })
    expect(await read(FROM_ONE_BEFORE)).toEqual(letters('aaaaaa'))
    await expect(read(FROM_TWO_BEFORE)).rejects.toThrow(TOO_FAR)
  })

  it('takes no more than 256 MB, whatever an archive asks for', () => {
    expect(() => new LzmaDecoder(2 ** 28 + 1)).toThrow('This archive asks for')
    expect(() => new LzmaDecoder(2 ** 32 - 1)).toThrow('and 256 MB is the most')
  })
})

describe('LZMA2', () => {
  const stored = (kind: number, bytes: Uint8Array) =>
    joinBytes(Uint8Array.of(kind, (bytes.length - 1) >> 8, (bytes.length - 1) & 255), bytes)
  /** A packed chunk that says it holds `size` bytes. Kinds from 0xc0 on bring their settings. */
  const chunk = (kind: number, size: number, packed: Uint8Array, settings = 93) => {
    const numbers = [size - 1, packed.length - 1].flatMap((number) => [number >> 8, number & 255])
    const front = [kind, ...numbers, ...(kind < 0xc0 ? [] : [settings])]
    return joinBytes(Uint8Array.from(front), packed)
  }
  /** One that goes on from the byte `before`. */
  const packed = (bytes: Uint8Array, before: number, kind = 0xc0) =>
    chunk(kind, bytes.length, spelled(bytes, before), 3)
  const read = (...chunks: readonly Uint8Array[]) =>
    unpacked({ packed: joinBytes(...chunks), dictionary: 2 ** 20 })
  const end = Uint8Array.of(0)

  it('says in one byte how far it looks back', () => {
    const KB = 2 ** 10
    expect([0, 1, 2, 3, 39].map(lzma2Dictionary)).toEqual([
      4 * KB,
      6 * KB,
      8 * KB,
      12 * KB,
      3 * KB ** 3,
    ])
  })

  it('goes on from the last byte of a chunk that was not packed', async () => {
    const all = await read(stored(1, words(10)), packed(words(3000), words(10)[9]), end)
    expect(all).toEqual(joinBytes(words(10), words(3000)))
  })

  it('can begin to learn anew with the settings it has', async () => {
    const [first, second] = [words(3000), words(2000)]
    const all = await read(
      stored(1, words(10)),
      packed(first, words(10)[9]),
      packed(second, first[2999], 0xa0),
      end,
    )
    expect(all).toEqual(joinBytes(words(10), first, second))
  })

  it('looks back as far as to where it began anew, and no further', async () => {
    const behindTwo = (kind: number) =>
      read(stored(1, letters('bc')), chunk(kind, 6, FROM_TWO_BEFORE), end)
    expect(await behindTwo(0xc0)).toEqual(letters('bcacacac'))
    await expect(behindTwo(0xe0)).rejects.toThrow(TOO_FAR)
  })

  it('can begin anew in the middle, as it does where several threads packed it', async () => {
    const [, stream] = STREAMS[5]
    const twice = joinBytes(stored(1, words(10)), stream.packed)
    expect(await unpacked({ ...stream, packed: twice })).toEqual(joinBytes(words(10), words(9000)))
  })

  it('hands on in one piece what lies in many chunks, though each of them begins anew', async () => {
    // Each piece is written to the disk by itself, and a chunk can be of a single byte.
    const chunks = Array.from(words(4000), (byte) => stored(1, Uint8Array.of(byte)))
    const packed = new Incoming(inPieces(joinBytes(...chunks, end), 700))
    const lengths: number[] = []
    for await (const piece of unlzma2(packed, new LzmaDecoder(4096))) lengths.push(piece.length)
    expect(lengths).toEqual([4000])
  })

  it('reads packed chunks that look back into one that was not packed', async () => {
    const all = await read(stored(1, noise(60_475)), AFTER_NOISE)
    expect(Buffer.compare(all, joinBytes(noise(60_500), noise(20_000)))).toBe(0)
  })

  it('refuses a stream that looks back further than it says', async () => {
    const packed = joinBytes(stored(1, noise(60_475)), AFTER_NOISE)
    await expect(unpacked({ packed, dictionary: 4096 })).rejects.toThrow(TOO_FAR)
  })

  it('reads chunks as they are, over the end of the window', async () => {
    const packed = joinBytes(
      stored(1, noise(3000)),
      stored(2, words(3000)),
      stored(2, noise(9000)),
      end,
    )
    const all = await unpacked({ packed, dictionary: 4096 })
    expect(Buffer.compare(all, joinBytes(noise(3000), words(3000), noise(9000)))).toBe(0)
  })

  it('reads no further than its end', async () => {
    const bytes = new Incoming(inPieces(joinBytes(stored(1, words(10)), end, words(5)), 4))
    expect(await gathered(unlzma2(bytes, new LzmaDecoder(4096)))).toEqual(words(10))
    expect(await bytes.exactly(5)).toEqual(words(5))
  })

  it('unpacks ten million zeros', async () => {
    const all = await read(ZEROS)
    expect(all).toHaveLength(10_000_000)
    expect(all.every((byte) => byte === 0)).toBe(true)
  })

  it.each([
    [
      'goes on from a chunk that is not there',
      [stored(2, words(10))],
      'a part of it is of no kind that there is',
    ],
    [
      'has a kind of chunk the format does not',
      [stored(1, words(10)), stored(3, words(10))],
      'a part of it is of no kind that there is',
    ],
    [
      'has a packed chunk and no settings for it',
      [stored(1, words(10)), Uint8Array.of(0xa0, 0, 9, 0, 9, 0)],
      'a part of it does not say how it is packed',
    ],
    [
      'has settings that LZMA2 does not allow',
      [Uint8Array.of(0xe0, 0, 9, 0, 9, 8 + 9 * 4, 0)],
      'it has settings that no stream can have',
    ],
    [
      'goes by the settings from before it began anew',
      [chunk(0xe0, 6, FROM_ONE_BEFORE), stored(1, words(10)), chunk(0xa0, 6, FROM_ONE_BEFORE)],
      'a part of it does not say how it is packed',
    ],
    [
      'has a chunk with more in it than is read',
      [chunk(0xe0, 6, joinBytes(FROM_ONE_BEFORE, end))],
      'a part of it does not end where it says',
    ],
    [
      'has a chunk that ends in the middle of a match',
      [chunk(0xe0, 4, FROM_ONE_BEFORE)],
      'a part of it does not end where it says',
    ],
  ])('refuses a stream that %s', async (_what, chunks, why) => {
    await expect(read(...chunks, new Uint8Array(40))).rejects.toThrow(
      `This archive is damaged: ${why}`,
    )
  })
})

describe('a decoder', () => {
  it('takes one stream after another, and nothing is left in it of the last', async () => {
    const decoder = new LzmaDecoder(4096)
    const bytesOf = ([, { packed }]: (typeof STREAMS)[number]) =>
      new Incoming(inPieces(packed, 700))
    for (const size of [5001, 9000]) {
      const all = await gathered(unlzma(bytesOf(STREAMS[0]), decoder, lzmaShape(93), size))
      expect(all).toEqual(words(size))
      expect(await gathered(unlzma2(bytesOf(STREAMS[5]), decoder))).toEqual(words(9000))
    }
    // The letter a, and then three times two bytes: from as far back as the last match but one was,
    // the last but two and the last but three. Where there was no such match, that is one byte.
    const repeats = Uint8Array.of(0, 0x30, 0xf0, 0x74, 0x3f, 0xf0, 0, 0, 0)
    const bytes = new Incoming(inPieces(repeats, 700))
    expect(await gathered(unlzma(bytes, decoder, lzmaShape(93), 7))).toEqual(letters('aaaaaaa'))
  })
})

describe('a stream that ends before what is asked of it', () => {
  it('is refused, however it is asked', async () => {
    const short = () => new Incoming(inPieces(words(10), 4))
    await expect(short().exactly(11)).rejects.toThrow('was cut off')
    await expect(short().skipTo(11)).rejects.toThrow('was cut off')
    await expect(gathered(short().part(11))).rejects.toThrow('was cut off')
  })
})
