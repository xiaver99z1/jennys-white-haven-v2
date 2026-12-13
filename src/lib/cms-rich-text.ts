const ALLOWED_RICH_TAGS = new Set([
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

const SAFE_COLOR_RE =
  /^(?:#[0-9a-f]{3,6}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\))$/i
const SAFE_ALIGN_RE = /^(?:left|center|right|justify)$/i

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function decodeBasicEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
}

function sanitizeInlineStyle(rawStyle: string): string {
  const safeParts: string[] = []
  for (const decl of rawStyle.split(';')) {
    const colonIdx = decl.indexOf(':')
    if (colonIdx === -1) continue
    const prop = decl.slice(0, colonIdx).trim().toLowerCase()
    const val = decl.slice(colonIdx + 1).trim()
    if (!val) continue
    if (prop === 'color' && SAFE_COLOR_RE.test(val)) {
      safeParts.push(`color: ${val}`)
    } else if (prop === 'text-align' && SAFE_ALIGN_RE.test(val)) {
      safeParts.push(`text-align: ${val.toLowerCase()}`)
    }
  }
  return safeParts.join('; ')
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
 * Strictly sanitizes WYSIWYG HTML on both client and server using a tag + style allowlist.
 * Strips scripts, iframes, event handlers, links, and arbitrary styles.
 */
export function sanitizeCmsRichHtml(raw: string): string {
  if (!raw || typeof raw !== 'string') return ''

  // Strip dangerous paired tags and their inner payloads first
  let cleaned = raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(
      /<\s*(script|style|iframe|object|embed|svg|math|noscript|template)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
      '',
    )
    .replace(/<\s*(script|style|iframe|object|embed|svg|math)[^>]*\/?>/gi, '')

  // Sanitize remaining tags against strict allowlist
  cleaned = cleaned.replace(
    /<\s*(\/?)\s*([a-z0-9]+)([^>]*)>/gi,
    (_match, slash: string, rawTag: string, rawAttrs: string) => {
      const tag = rawTag.toLowerCase()
      if (!ALLOWED_RICH_TAGS.has(tag)) {
        return ''
      }
      if (slash === '/') {
        return tag === 'br' ? '' : `</${tag}>`
      }
      if (tag === 'br') {
        return '<br>'
      }
      // Only allow sanitized `style` attribute on p / span / blockquote / li
      if (
        (tag === 'p' ||
          tag === 'span' ||
          tag === 'blockquote' ||
          tag === 'li') &&
        rawAttrs
      ) {
        const styleMatch = rawAttrs.match(
          /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/i,
        )
        const styleVal = styleMatch?.[1] ?? styleMatch?.[2] ?? ''
        const safeStyle = sanitizeInlineStyle(styleVal)
        if (safeStyle) {
          return `<${tag} style="${safeStyle}">`
        }
      }
      return `<${tag}>`
    },
  )

  return cleaned.trim()
}

/**
 * Strips HTML markup to clean plain text while preserving paragraph breaks.
 */
export function stripHtmlToPlainText(raw: string, multiline = false): string {
  if (!raw || typeof raw !== 'string') return ''
  let text = raw
    .replace(/<\s*br\s*\/?>/gi, multiline ? '\n' : ' ')
    .replace(/<\s*\/\s*(?:p|div|li|blockquote)\s*>/gi, multiline ? '\n\n' : ' ')
    .replace(/<[^>]*>/g, '')

  text = decodeBasicEntities(text)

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

  const sanitized = sanitizeCmsRichHtml(trimmed)
  const blockMatches = sanitized.match(
    /<(p|ul|ol|blockquote)(?:\s[^>]*)?>[\s\S]*?<\/\1>/gi,
  )
  if (blockMatches && blockMatches.length > 0) {
    return {
      isHtml: true,
      blocks: blockMatches.filter(
        (block) => stripHtmlToPlainText(block, false).length > 0,
      ),
    }
  }

  return {
    isHtml: true,
    blocks: sanitized ? [`<p>${sanitized}</p>`] : [],
  }
}
