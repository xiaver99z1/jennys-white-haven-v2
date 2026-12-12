import { useEffect, useState } from 'react'
import { Check, Link2, Share2 } from 'lucide-react'
import { FacebookIcon } from '#/components/common/SocialIcons'
import { buildCanonicalUrl } from '#/lib/constants/seo'

interface SharePageBarProps {
  path: string
  title: string
  description?: string
  shareLabel?: string
  copyLabel?: string
  copiedLabel?: string
  facebookLabel?: string
  nativeShareLabel?: string
}

export function SharePageBar({
  path,
  title,
  description,
  shareLabel = 'Share',
  copyLabel = 'Copy link',
  copiedLabel = 'Copied!',
  facebookLabel = 'Share on Facebook',
  nativeShareLabel = 'Share room',
}: SharePageBarProps) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>(
    'idle',
  )
  const [canNativeShare, setCanNativeShare] = useState(false)

  const shareUrl = buildCanonicalUrl(path) ?? ''
  const facebookShareUrl = shareUrl
    ? `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`
    : ''

  useEffect(() => {
    setCanNativeShare(
      typeof navigator !== 'undefined' && typeof navigator.share === 'function',
    )
  }, [])

  useEffect(() => {
    setCopyState('idle')
  }, [shareUrl])

  useEffect(() => {
    if (copyState === 'idle') return
    const timer = window.setTimeout(() => setCopyState('idle'), 2200)
    return () => window.clearTimeout(timer)
  }, [copyState])

  async function handleCopyLink() {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }
  }

  async function handleNativeShare() {
    if (!shareUrl) return
    try {
      await navigator.share({
        title,
        text: description || title,
        url: shareUrl,
      })
    } catch {
      // Ignore user cancellation of native share sheet
    }
  }

  if (!shareUrl) return null

  return (
    <div
      className="inline-flex flex-wrap items-center gap-1.5"
      aria-label={shareLabel}
    >
      {facebookShareUrl && (
        <a
          href={facebookShareUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={facebookLabel}
          title={facebookLabel}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-stone-200/90 bg-white hover:border-amber-700/50 hover:text-amber-900 text-[11px] font-semibold text-stone-700 transition"
        >
          <FacebookIcon className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{shareLabel}</span>
        </a>
      )}

      <button
        type="button"
        onClick={handleCopyLink}
        aria-label={copyState === 'copied' ? copiedLabel : copyLabel}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-stone-200/90 bg-white hover:border-amber-700/50 hover:text-amber-900 text-[11px] font-semibold text-stone-700 transition cursor-pointer"
      >
        {copyState === 'copied' ? (
          <>
            <Check className="w-3.5 h-3.5 text-emerald-700" />
            <span className="text-emerald-800">{copiedLabel}</span>
          </>
        ) : copyState === 'failed' ? (
          <>
            <Link2 className="w-3.5 h-3.5 text-rose-600" />
            <span className="text-rose-700">Copy failed</span>
          </>
        ) : (
          <>
            <Link2 className="w-3.5 h-3.5" />
            <span>{copyLabel}</span>
          </>
        )}
      </button>

      {canNativeShare && (
        <button
          type="button"
          onClick={handleNativeShare}
          aria-label={nativeShareLabel}
          title={nativeShareLabel}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-stone-200/90 bg-white hover:border-amber-700/50 hover:text-amber-900 text-[11px] font-semibold text-stone-700 transition cursor-pointer"
        >
          <Share2 className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  )
}
