// The walk over an XML text, and what is gathered from it on the way.

import { describe, expect, it } from 'vitest'

import { gather, walkXml } from '../formats/xml'

/** What is called out on the way, with some attributes of each element, and what was wrong. */
function walked(text: string, ...attributes: readonly string[]) {
  const called: string[] = []
  const wrong = walkXml(text, {
    begin: (name, said) => {
      const its = attributes.flatMap((attribute) => {
        const value = said(attribute)
        return value === undefined ? [] : [`${attribute}=${value}`]
      })
      called.push(['<', name, ...its].join(' '))
      return undefined
    },
    end: (name) => {
      called.push(`> ${name}`)
    },
  })
  return { called, wrong }
}

describe('a walk over an XML text', () => {
  it('calls out where each element begins and ends, with what its attributes say', () => {
    const text = `${String.fromCharCode(0xfeff)}<?xml version="1.0" encoding="UTF-8"?>
      <Garden Size='large'>
        a word between them
        <Tree Value="oak" Id="1"/><Tree
          Value = "a > b / 'c'"
          Id='2' ></Tree >
      </Garden>`
    expect(walked(text, 'Value', 'Size', 'Id')).toEqual({
      called: [
        ...['< Garden Size=large'],
        ...['< Tree Value=oak Id=1', '> Tree', "< Tree Value=a > b / 'c' Id=2", '> Tree'],
        ...['> Garden'],
      ],
      wrong: undefined,
    })
  })

  it('takes an attribute by the whole of its name, and no word of a value for one', () => {
    const { called } = walked('<a MaxValue="1" Values="3" Note="Value=2" Value=""/>', 'Value')
    expect(called).toEqual(['< a Value=', '> a'])
    expect(walked('<a MaxValue="1" Note=" Value=\'2\'"/>', 'Value').called).toEqual(['< a', '> a'])
  })

  it('knows the five entities and those with a number, each of them once', () => {
    const value = '&lt;&gt;&quot;&apos;&amp;lt; &#65;&#x1F3B5;&#x43;'
    expect(walked(`<a V="${value}"/>`, 'V').called).toEqual(['< a V=<>"\'&lt; A\u{1F3B5}C', '> a'])
    // Those that stand for nothing stay as they are.
    const none = '&other; &#0; &#xD800; &#x110000; &#99999999; & &amp'
    expect(walked(`<a V="${none}"/>`, 'V').called).toEqual([`< a V=${none}`, '> a'])
  })

  it('leaves them as they stand in a value longer than any name, where each would cost time', () => {
    const most = '&amp;'.repeat(20_000)
    expect(walked(`<a V="${most}"/>`, 'V').called).toEqual([`< a V=${'&'.repeat(20_000)}`, '> a'])
    const more = `${most} `
    expect(walked(`<a V="${more}"/>`, 'V').called).toEqual([`< a V=${more}`, '> a'])
  })

  it('passes over what is no element', () => {
    const text = '<a><!-- <b> "--><![CDATA[ </a> <c> ]]><?d <e> ?></a><!-- after it -->'
    expect(walked(text)).toEqual({ called: ['< a', '> a'], wrong: undefined })
  })

  it.each([
    ['ends inside of an element', '<a><b/>'],
    ['ends inside of a tag', '<a><b Value="1'],
    ['ends inside of a comment', '<a></a><!-- and'],
    ['has a comment with no end around some of it', '<a><!-- <b/> </a>'],
    ['closes what is not open', '<a></a></b>'],
    ['closes one element with the name of another', '<a><b></a></b>'],
    ['has a tag with no name', '<a>< b/></a>'],
  ])('says that a text is damaged that %s', (_how, text) => {
    expect(walked(text).wrong).toBe(
      'What is written in it does not fit together: it was cut off or damaged. Copy it again.',
    )
  })

  it('calls nothing out of a text with no element in it', () => {
    for (const text of ['', 'Dear friend, this is a letter.', '<?xml version="1.0"?>']) {
      expect(walked(text)).toEqual({ called: [], wrong: undefined })
    }
  })

  it('takes no document type, so that a file has no entities of its own', () => {
    const text = '<!DOCTYPE a [<!ENTITY b SYSTEM "file:///etc/passwd">]><a V="&b;"/>'
    expect(walked(text, 'V')).toEqual({
      called: [],
      wrong: 'It begins with a document type, and no file that is read here has one.',
    })
  })

  it('goes 500 elements deep and no deeper', () => {
    const deep = (count: number) => walked('<a>'.repeat(count) + '</a>'.repeat(count)).wrong
    expect(deep(500)).toBeUndefined()
    expect(deep(501)).toBe('It goes more than 500 levels deep, and no file that is read here does.')
  })
})

describe('what is gathered from an XML text', () => {
  const SHAPE = {
    Garden: {
      Name: 'text',
      Size: 'number',
      IsOpen: 'truth',
      Gate: { Width: 'number' },
      Trees: { Tree: [{ Name: 'text', Height: 'number' }] },
      Way: { Step: ['Dir'] },
      Beasts: { '*': { Legs: 'number' } },
    },
  } as const

  it('is the values that were looked for, as they stand on an element or in its Manual', () => {
    const text = `<Garden>
      <Name Value="A &amp; B"/>
      <Size><LomId Value="7"/><Manual Value="2.5"/><Other><Manual Value="9"/></Other></Size>
      <IsOpen><Manual Value="true"/></IsOpen>
      <Gate><Width Value="3"/><Height Value="8"/></Gate>
      <Elsewhere><Name Value="not this one"/></Elsewhere>
    </Garden>`
    expect(gather(text, SHAPE)).toEqual({
      found: { Garden: { Name: 'A & B', Size: 2.5, IsOpen: true, Gate: { Width: 3 } } },
    })
  })

  it('has lists, of elements, of what an attribute says and of elements by any name', () => {
    const text = `<Garden>
      <Trees><Tree><Name Value="oak"/></Tree><Hedge/><Tree><Height Value="4"/></Tree></Trees>
      <Way Value="straight on"><Step Dir="left"/><Step Dir=""/><Step/></Way>
      <Beasts><Cat><Legs Value="4"/></Cat><Snail/></Beasts>
    </Garden>`
    expect(gather(text, SHAPE)).toEqual({
      found: {
        Garden: {
          Trees: { Tree: [{ Name: 'oak' }, { Height: 4 }] },
          Way: { Value: 'straight on', Step: ['left', ''] },
          Beasts: { '*': [{ is: 'Cat', Legs: 4 }, { is: 'Snail' }] },
        },
      },
    })
  })

  it('leaves out what is no number and what is neither true nor false', () => {
    const text = `<Garden><Size Value=""/><IsOpen Value="perhaps"/><Gate><Width Value="wide"/></Gate>
      <Trees><Tree><Height Value="Infinity"/></Tree></Trees></Garden>`
    expect(gather(text, SHAPE)).toEqual({ found: { Garden: { Gate: {}, Trees: { Tree: [{}] } } } })
  })

  it('is nothing where an element has the name of what every object has', () => {
    const text = '<Garden><constructor Value="1"/><__proto__><Name Value="x"/></__proto__></Garden>'
    expect(gather(text, SHAPE)).toEqual({ found: { Garden: {} } })
  })

  it('is no more than 100,000 elements of lists', () => {
    const trees = (count: number) => `<Garden><Trees>${'<Tree/>'.repeat(count)}</Trees></Garden>`
    expect(gather(trees(100_000), SHAPE)).toHaveProperty('found')
    expect(gather(trees(100_001), SHAPE)).toEqual({
      wrong:
        'It has more than 100,000 samples, chains and devices in it, and no file that is read here has so many.',
    })
  })

  it('is as many texts in lists as there are', () => {
    const way = `<Garden><Way>${'<Step Dir="on"/>'.repeat(100_001)}</Way></Garden>`
    expect(gather(way, SHAPE)).toHaveProperty('found.Garden.Way.Step.length', 100_001)
  })

  it('says what is wrong with a text', () => {
    expect(gather('<Garden>', SHAPE)).toEqual({
      wrong:
        'What is written in it does not fit together: it was cut off or damaged. Copy it again.',
    })
  })
})
