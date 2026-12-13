import { describe, it, expect } from 'vitest'
import {
  hasCmsRichHtml,
  sanitizeCmsRichHtml,
  splitCmsEditorialBlocks,
  stripHtmlToPlainText,
  toEditorInitialHtml,
} from './cms-rich-text'

describe('cms-rich-text', () => {
  it('sanitizes XSS vectors while preserving safe Tiptap formatting and styles', () => {
    const dirty =
      '<p style="text-align: center; background: url(javascript:alert(1))">Hello <strong onclick="alert(1)">Island</strong> <span style="color: #92400e">Warmth</span></p><script>alert(2)</script><iframe src="https://evil.test"></iframe><ul><li><em>Calm</em></li></ul>'
    const clean = sanitizeCmsRichHtml(dirty)

    expect(clean).not.toContain('<script')
    expect(clean).not.toContain('alert(')
    expect(clean).not.toContain('<iframe')
    expect(clean).not.toContain('onclick')
    expect(clean).not.toContain('background')
    expect(clean).toContain('<p style="text-align: center">')
    expect(clean).toContain('<strong>Island</strong>')
    expect(clean).toContain('<span style="color: #92400e">Warmth</span>')
    expect(clean).toContain('<ul><li><em>Calm</em></li></ul>')
  })

  it('converts legacy plain text to editor HTML and splits both plain and rich editorial blocks', () => {
    expect(hasCmsRichHtml('Plain paragraph text')).toBe(false)
    expect(hasCmsRichHtml('<p>Formatted <strong>copy</strong></p>')).toBe(true)

    expect(toEditorInitialHtml('First <p>\n\nSecond line', false)).toBe(
      '<p>First &lt;p&gt;</p><p>Second line</p>',
    )

    const plainSplit = splitCmsEditorialBlocks('Para one.\n\nPara two.')
    expect(plainSplit).toEqual({
      isHtml: false,
      blocks: ['Para one.', 'Para two.'],
    })

    const richSplit = splitCmsEditorialBlocks(
      '<p>First <strong>story</strong></p><ul><li>One</li></ul>',
    )
    expect(richSplit.isHtml).toBe(true)
    expect(richSplit.blocks).toEqual([
      '<p>First <strong>story</strong></p>',
      '<ul><li>One</li></ul>',
    ])

    expect(stripHtmlToPlainText('<p>Hello<br>World</p><p>Next</p>', true)).toBe(
      'Hello\nWorld\n\nNext',
    )
    expect(stripHtmlToPlainText('<p>Hello <b>World</b></p>', false)).toBe(
      'Hello World',
    )
  })
})
