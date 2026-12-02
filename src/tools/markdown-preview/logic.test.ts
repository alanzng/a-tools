import { describe, expect, it } from 'vitest'
import { classifyImage } from './logic'

describe('classifyImage', () => {
  it('inlines raster data URLs', () => {
    expect(classifyImage('data:image/png;base64,iVBORw0KGgo=')).toEqual({
      kind: 'inline',
      src: 'data:image/png;base64,iVBORw0KGgo=',
    })
    expect(classifyImage('DATA:image/jpeg;base64,/9j/')).toMatchObject({ kind: 'inline' })
  })

  it.each([
    'data:image/svg+xml;base64,PHN2Zy8+',
    'DATA:IMAGE/SVG+XML,<svg/>',
    'data:text/html,<b>x</b>',
    'https://x.io/c.png',
    'http://x.io/c.png',
    '//x.io/c.png',
    './a.png',
    '/a.png',
    'a.png',
    '',
  ])('blocks %s', (src) => {
    expect(classifyImage(src)).toEqual({ kind: 'blocked', url: src })
  })

  it('blocks undefined with an empty url', () => {
    expect(classifyImage(undefined)).toEqual({ kind: 'blocked', url: '' })
  })

  it('keeps non-ASCII URLs verbatim', () => {
    expect(classifyImage('https://例え.jp/画像.png')).toEqual({ kind: 'blocked', url: 'https://例え.jp/画像.png' })
  })

  it('ignores leading whitespace when deciding', () => {
    expect(classifyImage(' data:image/svg+xml,<svg/>')).toMatchObject({ kind: 'blocked' })
  })
})
