import type { CSSProperties } from 'react'

export const MAX_CMS_RICH_BODY_HTML_LENGTH = 12_000
export const MAX_CMS_PLAIN_BODY_LENGTH = 8_000
export const MAX_CMS_PLAIN_FIELD_LENGTH = 400
export const MAX_CMS_RICH_META_HTML_LENGTH = 4_000
export const MAX_CMS_PLAIN_META_LENGTH = 1_000

export type CmsRichTag =
  | 'p'
  | 'br'
  | 'strong'
  | 'b'
  | 'em'
  | 'i'
  | 'u'
  | 's'
  | 'ul'
  | 'ol'
  | 'li'
  | 'span'
  | 'blockquote'

export interface CmsRichNode {
  type: 'text' | 'element'
  text?: string
  tag?: CmsRichTag
  style?: CSSProperties
  children?: CmsRichNode[]
}

const ALLOWED_RICH_TAGS: ReadonlySet<string> = new Set<CmsRichTag>([
  'p',
  'br',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'ul',
  'ol',
  'li',
  'span',
  'blockquote',
])

const STYLE_ALLOWED_TAGS: ReadonlySet<CmsRichTag> = new Set([
  'p',
  'span',
  'blockquote',
  'li',
])

const DROP_SUBTREE_TAGS: ReadonlySet<string> = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'noscript',
  'template',
])

const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
const RGB_COLOR_RE = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i
const ALLOWED_ALIGN = new Set(['left', 'center', 'right', 'justify'])

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/**
 * Decodes basic HTML entities in a single non-recursive pass (`&amp;` MUST be last
 * so `&amp;lt;` becomes `&lt;`, never `<`).
 */
function decodeBasicEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
}

function sanitizeInlineStyleMap(rawStyle: string): Record<string, string> {
  const safe: Record<string, string> = {}
  for (const decl of rawStyle.split(';')) {
    const colonIdx = decl.indexOf(':')
    if (colonIdx === -1) continue
    const prop = decl.slice(0, colonIdx).trim().toLowerCase()
    const val = decl.slice(colonIdx + 1).trim()
    if (!val) continue

    if (prop === 'color') {
      if (HEX_COLOR_RE.test(val)) {
        safe.color = val
      } else {
        const rgb = RGB_COLOR_RE.exec(val)
        if (rgb) {
          const r = Number(rgb[1])
          const g = Number(rgb[2])
          const b = Number(rgb[3])
          if (r <= 255 && g <= 255 && b <= 255) {
            safe.color = `rgb(${r}, ${g}, ${b})`
          }
        }
      }
    } else if (prop === 'text-align') {
      const lower = val.toLowerCase()
      if (ALLOWED_ALIGN.has(lower)) {
        safe['text-align'] = lower
      }
    }
  }
  return safe
}

function styleMapToCss(
  styleMap: Record<string, string>,
): CSSProperties | undefined {
  const keys = Object.keys(styleMap)
  if (keys.length === 0) return undefined
  const css: CSSProperties = {}
  if (styleMap.color) css.color = styleMap.color
  if (styleMap['text-align']) {
    css.textAlign = styleMap['text-align'] as CSSProperties['textAlign']
  }
  return css
}

function cssToStyleAttr(style?: CSSProperties): string {
  if (!style) return ''
  const parts: string[] = []
  if (typeof style.color === 'string' && style.color) {
    parts.push(`color: ${style.color}`)
  }
  if (typeof style.textAlign === 'string') {
    parts.push(`text-align: ${style.textAlign}`)
  }
  return parts.length > 0 ? ` style="${escapeHtml(parts.join('; '))}"` : ''
}

function extractSafeStyleFromAttrs(rawAttrs: string): CSSProperties | undefined {
  const match = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(rawAttrs)
  const raw = match?.[1] ?? match?.[2] ?? ''
  if (!raw) return undefined
  return styleMapToCss(sanitizeInlineStyleMap(decodeBasicEntities(raw)))
}

/**
 * Character-level tokenizer and strict allowlist AST parser for CMS rich text.
 * Never re-interprets stripped tags, drops dangerous subtrees (`<script>`, `<style>`, etc.),
 * and HTML-escapes all text nodes on serialization so nested-tag bypasses are impossible.
 */
export function parseCmsRichNodes(rawHtml?: string | null): CmsRichNode[] {
  if (!rawHtml || !rawHtml.trim()) return []

  const root: CmsRichNode = { type: 'element', tag: 'p', children: [] }
  const stack: CmsRichNode[] = [root]
  let dropSubtreeTag: string | null = null
  let dropDepth = 0

  const len = rawHtml.length
  let i = 0

  const pushText = (rawText: string) => {
    if (!rawText || dropSubtreeTag) return
    const decoded = decodeBasicEntities(rawText)
    if (!decoded) return
    const parent = stack[stack.length - 1]
    parent.children = parent.children ?? []
    parent.children.push({ type: 'text', text: decoded })
  }

  while (i < len) {
    const lt = rawHtml.indexOf('<', i)
    if (lt === -1) {
      pushText(rawHtml.slice(i))
      break
    }

    if (lt > i) {
      pushText(rawHtml.slice(i, lt))
    }

    // HTML comments: skip cleanly
    if (rawHtml.startsWith('<!--', lt)) {
      const commentEnd = rawHtml.indexOf('-->', lt + 4)
      i = commentEnd === -1 ? len : commentEnd + 3
      continue
    }

    // Find end of tag, respecting quoted attribute values so `>` inside quotes doesn't break parsing
    let gt = -1
    let quote: '"' | "'" | null = null
    for (let j = lt + 1; j < len; j += 1) {
      const ch = rawHtml[j]
      if (quote) {
        if (ch === quote) quote = null
      } else if (ch === '"' || ch === "'") {
        quote = ch
      } else if (ch === '>') {
        gt = j
        break
      }
    }

    if (gt === -1) {
      // Unterminated `<` — treat literally as escaped text
      pushText(rawHtml.slice(lt))
      break
    }

    const tokenContent = rawHtml.slice(lt + 1, gt).trim()
    i = gt + 1

    if (!tokenContent) continue

    const isClosing = tokenContent.startsWith('/')
    const body = isClosing ? tokenContent.slice(1).trim() : tokenContent
    const tagMatch = /^([a-z][a-z0-9-]*)/i.exec(body)
    if (!tagMatch) {
      continue
    }

    const tagName = tagMatch[1].toLowerCase()
    const rawAttrs = body.slice(tagMatch[0].length)
    const isSelfClosing = /\/\s*$/.test(rawAttrs)

    // Handle blocked subtrees (drop both tags and inner text)
    if (dropSubtreeTag) {
      if (tagName === dropSubtreeTag) {
        if (isClosing) {
          dropDepth -= 1
          if (dropDepth <= 0) {
            dropSubtreeTag = null
            dropDepth = 0
          }
        } else if (!isSelfClosing) {
          dropDepth += 1
        }
      }
      continue
    }

    if (!isClosing && DROP_SUBTREE_TAGS.has(tagName)) {
      if (!isSelfClosing) {
        dropSubtreeTag = tagName
        dropDepth = 1
      }
      continue
    }

    if (!ALLOWED_RICH_TAGS.has(tagName)) {
      continue
    }

    const safeTag = tagName as CmsRichTag

    if (isClosing) {
      if (safeTag === 'br') continue
      for (let k = stack.length - 1; k >= 1; k -= 1) {
        if (stack[k].tag === safeTag) {
          stack.length = k
          break
        }
      }
      continue
    }

    if (safeTag === 'br') {
      const parent = stack[stack.length - 1]
      parent.children = parent.children ?? []
      parent.children.push({ type: 'element', tag: 'br' })
      continue
    }

    const node: CmsRichNode = {
      type: 'element',
      tag: safeTag,
      ...(STYLE_ALLOWED_TAGS.has(safeTag)
        ? (() => {
            const style = extractSafeStyleFromAttrs(rawAttrs)
            return style ? { style } : {}
          })()
        : {}),
      children: [],
    }

    const parent = stack[stack.length - 1]
    parent.children = parent.children ?? []
    parent.children.push(node)

    if (!isSelfClosing) {
      stack.push(node)
    }
  }

  return root.children ?? []
}

export function serializeCmsRichNodes(nodes: CmsRichNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === 'text') {
        return escapeHtml(node.text ?? '')
      }
      const tag = node.tag!
      if (tag === 'br') return '<br>'
      const styleAttr = cssToStyleAttr(node.style)
      const inner = serializeCmsRichNodes(node.children ?? [])
      return `<${tag}${styleAttr}>${inner}</${tag}>`
    })
    .join('')
}

/**
 * Detects whether a CMS string contains safe rich-text HTML markup produced by the WYSIWYG editor.
 */
export function hasCmsRichHtml(value?: string | null): boolean {
  if (!value) return false
  return /<(?:p|br|strong|b|em|i|u|s|ul|ol|li|span|blockquote)(?:\s[^>]*)?>/i.test(
    value,
  )
}

/**
 * Strictly sanitizes WYSIWYG HTML on both client and server via AST tokenization & re-serialization.
 * Strips scripts, iframes, event handlers, links, arbitrary styles, and nested tag-fragment attacks.
 */
export function sanitizeCmsRichHtml(raw: string): string {
  if (!raw || typeof raw !== 'string') return ''
  return serializeCmsRichNodes(parseCmsRichNodes(raw)).trim()
}

function collectPlainText(nodes: CmsRichNode[], multiline: boolean): string {
  let out = ''
  for (const node of nodes) {
    if (node.type === 'text') {
      out += node.text ?? ''
      continue
    }
    const tag = node.tag
    if (tag === 'br') {
      out += multiline ? '\n' : ' '
      continue
    }
    const inner = collectPlainText(node.children ?? [], multiline)
    out += inner
    if (
      tag === 'p' ||
      tag === 'li' ||
      tag === 'blockquote' ||
      tag === 'ul' ||
      tag === 'ol'
    ) {
      out += multiline ? '\n\n' : ' '
    }
  }
  return out
}

/**
 * Strips HTML markup to clean plain text while preserving paragraph breaks.
 */
export function stripHtmlToPlainText(raw: string, multiline = false): string {
  if (!raw || typeof raw !== 'string') return ''
  const parsed = parseCmsRichNodes(raw)
  const text = collectPlainText(parsed, multiline)

  if (multiline) {
    return text
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  }

  return text.replace(/\s+/g, ' ').trim()
}

/**
 * Converts existing plain CMS copy (with optional `\n\n` paragraphs) or rich HTML
 * into clean initial HTML for Tiptap.
 */
export function toEditorInitialHtml(value: string, rich: boolean): string {
  const trimmed = value.trim()
  if (!trimmed) return '<p></p>'
  if (rich && hasCmsRichHtml(trimmed)) {
    return sanitizeCmsRichHtml(trimmed) || '<p></p>'
  }

  const paragraphs = trimmed
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean)

  if (paragraphs.length === 0) return '<p></p>'

  return paragraphs
    .map((part) => `<p>${escapeHtml(part).replace(/\n/g, '<br>')}</p>`)
    .join('')
}

/**
 * Splits About Us body into paragraph/block units whether stored as legacy plain text
 * (`\n\n`-delimited) or sanitized rich HTML (`<p>`, `<ul>`, `<ol>`, `<blockquote>`).
 */
export function splitCmsEditorialBlocks(rawBody: string): {
  isHtml: boolean
  blocks: string[]
} {
  const trimmed = rawBody.trim()
  if (!trimmed) return { isHtml: false, blocks: [] }

  if (!hasCmsRichHtml(trimmed)) {
    const blocks = trimmed
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean)
    return { isHtml: false, blocks }
  }

  const nodes = parseCmsRichNodes(trimmed)
  const blocks: string[] = []
  let inlineBuffer: CmsRichNode[] = []

  const flushInlineBuffer = () => {
    if (inlineBuffer.length === 0) return
    const html = serializeCmsRichNodes(inlineBuffer).trim()
    if (stripHtmlToPlainText(html, false).length > 0) {
      blocks.push(`<p>${html}</p>`)
    }
    inlineBuffer = []
  }

  for (const node of nodes) {
    if (
      node.type === 'element' &&
      (node.tag === 'p' ||
        node.tag === 'ul' ||
        node.tag === 'ol' ||
        node.tag === 'blockquote')
    ) {
      flushInlineBuffer()
      const html = serializeCmsRichNodes([node]).trim()
      if (stripHtmlToPlainText(html, false).length > 0) {
        blocks.push(html)
      }
    } else {
      inlineBuffer.push(node)
    }
  }
  flushInlineBuffer()

  return { isHtml: true, blocks }
}
