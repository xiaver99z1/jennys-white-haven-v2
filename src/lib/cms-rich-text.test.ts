import { describe, it, expect } from 'vitest'
import {
  hasCmsRichHtml,
  parseCmsRichNodes,
  sanitizeCmsRichHtml,
  splitCmsEditorialBlocks,
  stripHtmlToPlainText,
  toEditorInitialHtml,
} from './cms-rich-text'

describe('cms-rich-text', () => {
  it('sanitizes XSS vectors including nested tag-fragment attacks while preserving safe Tiptap formatting', () => {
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

    // Nested tag-fragment bypass attempts must NEVER produce live HTML tags
    const nestedScript = sanitizeCmsRichHtml(
      '<scr<script>ipt>alert(1)</scr</script>ipt>',
    )
    expect(nestedScript).not.toContain('<script')
    expect(nestedScript).not.toMatch(/<scr/i)

    const nestedImg = sanitizeCmsRichHtml(
      '<im<img src=x>g src=x onerror=alert(1)>',
    )
    expect(nestedImg).not.toContain('<')
    expect(nestedImg).not.toContain('<img')

    // Double-encoded entities must not double-decode into live tags
    const doubleEncoded = sanitizeCmsRichHtml('<p>&amp;lt;script&amp;gt;</p>')
    expect(doubleEncoded).toBe('<p>&amp;lt;script&amp;gt;</p>')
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

    expect(parseCmsRichNodes('<p><b>Hi</b></p>')).toHaveLength(1)

    expect(stripHtmlToPlainText('<p>Hello<br>World</p><p>Next</p>', true)).toBe(
      'Hello\nWorld\n\nNext',
    )
    expect(stripHtmlToPlainText('<p>Hello <b>World</b></p>', false)).toBe(
      'Hello World',
    )
  })
})
