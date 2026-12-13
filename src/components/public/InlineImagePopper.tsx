import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  Check,
  ExternalLink,
  ImagePlus,
  Link2,
  Loader2,
  Upload,
  X,
} from 'lucide-react'
import { uploadCompressedCmsImage } from '#/lib/cms-upload'
import { getErrorMessage } from '#/lib/formatters'
import { getCmsUploadPreset, isSupportedImageFile } from '#/lib/image-compress'
import { useDialogA11y } from '#/lib/use-dialog-a11y'
import type { CmsSectionKey, CmsSettingsDeepLinkSearch } from '#/types'

export interface InlineImagePopperProps {
  isOpen: boolean
  label: string
  sectionKey: CmsSectionKey
  currentImageUrl?: string
  allowUrlInput?: boolean
  adminLink?: CmsSettingsDeepLinkSearch
  onSave: (nextImageUrl: string) => Promise<void>
  onClose: () => void
}

export default function InlineImagePopper({
  isOpen,
  label,
  sectionKey,
  currentImageUrl = '',
  allowUrlInput = true,
  adminLink,
  onSave,
  onClose,
}: InlineImagePopperProps) {
  const [imageUrl, setImageUrl] = useState(currentImageUrl)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const busy = uploading || saving

  const dialogRef = useDialogA11y({
    isOpen,
    onClose,
    disabled: busy,
  })

  useEffect(() => {
    if (!isOpen) return
    setImageUrl(currentImageUrl)
    setError(null)
  }, [isOpen, currentImageUrl])

  if (!isOpen) return null

  const handleFileChange = async (file?: File) => {
    if (!file) return
    if (!isSupportedImageFile(file)) {
      setError('Please select a valid image file (JPG, PNG, WebP, or AVIF).')
      return
    }
    setError(null)
    setUploading(true)
    try {
      const preset = getCmsUploadPreset(sectionKey)
      const uploadedUrl = await uploadCompressedCmsImage(file, preset)
      setImageUrl(uploadedUrl)
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to upload image.'))
    } finally {
      setUploading(false)
    }
  }

  const handleSave = async () => {
    const trimmed = imageUrl.trim()
    if (!trimmed) {
      setError('Please upload or enter an image first.')
      return
    }
    setError(null)
    setSaving(true)
    try {
      await onSave(trimmed)
      onClose()
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to replace image.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-70 bg-stone-950/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        e.stopPropagation()
        if (!busy) onClose()
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={`Replace image: ${label}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white border border-stone-200 shadow-2xl overflow-hidden focus:outline-none normal-case tracking-normal text-left"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-3.5 border-b border-stone-100 bg-stone-50/90">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.2em] font-bold text-amber-800">
              Upload / Replace Image
            </p>
            <h3 className="text-sm font-bold text-stone-900 truncate">
              {label}
            </h3>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close image replace popper"
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-800 hover:bg-stone-200/60 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium"
            >
              {error}
            </div>
          )}

          {/* Image Preview */}
          <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden bg-stone-100 border border-stone-200 flex items-center justify-center">
            {imageUrl ? (
              <img
                src={imageUrl}
                alt={label}
                className="w-full h-full object-contain bg-stone-100"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-stone-400">
                <ImagePlus className="w-7 h-7" />
                <span>No image selected yet</span>
              </div>
            )}
            {uploading && (
              <div className="absolute inset-0 bg-stone-950/55 flex flex-col items-center justify-center gap-2 text-white font-semibold">
                <Loader2 className="w-6 h-6 animate-spin" />
                <span>Optimizing &amp; uploading...</span>
              </div>
            )}
          </div>

          {/* Upload Button */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              tabIndex={-1}
              aria-label={`Upload replacement photo for ${label}`}
              className="hidden"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                void handleFileChange(file)
              }}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-semibold transition cursor-pointer disabled:opacity-50"
            >
              {uploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              <span>
                {uploading ? 'Uploading...' : 'Upload New Photo (WebP)'}
              </span>
            </button>
          </div>

          {allowUrlInput && (
            <div className="space-y-1.5">
              <label
                htmlFor="inline-image-url-input"
                className="flex items-center gap-1.5 font-semibold text-stone-700"
              >
                <Link2 className="w-3.5 h-3.5 text-stone-400" />
                <span>Or paste image URL</span>
              </label>
              <input
                id="inline-image-url-input"
                type="text"
                inputMode="url"
                disabled={busy}
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://... or /api/media/view?key=..."
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-5 py-3.5 border-t border-stone-100 bg-stone-50/80 flex flex-wrap items-center justify-between gap-2">
          {adminLink ? (
            <Link
              to="/admin/settings"
              search={adminLink}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-500 hover:text-amber-900 transition"
            >
              <span>Manage in Admin CMS</span>
              <ExternalLink className="w-3 h-3" />
            </Link>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-700 transition cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || !imageUrl.trim()}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              <span>{saving ? 'Saving...' : 'Save Photo'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
