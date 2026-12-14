import { Fragment, Suspense, createElement, lazy, useState } from 'react'
import type { ReactNode } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Camera, Pencil } from 'lucide-react'
import {
  hasCmsRichHtml,
  parseCmsRichNodes,
} from '#/lib/cms-rich-text'
import type { CmsRichNode } from '#/lib/cms-rich-text'
import { usePublicEditMode } from '#/lib/public-edit-mode'
import { patchCmsInlineField } from '#/server/cms-actions'
import type {
  CmsInlineMetadataKey,
  CmsInlinePatchInput,
  CmsInlineSpotPatch,
  CmsInlineTextFieldKey,
  CmsSectionKey,
  CmsSettingsDeepLinkSearch,
} from '#/types'

const LazyTiptapInlinePopper = lazy(
  () => import('#/components/public/TiptapInlinePopper'),
)
const LazyInlineImagePopper = lazy(
  () => import('#/components/public/InlineImagePopper'),
)

interface CmsRichTextProps {
  value: string
  className?: string
  as?: 'div' | 'p' | 'span'
}

function renderCmsRichNodes(nodes: CmsRichNode[], prefix = 'n'): ReactNode[] {
  return nodes.map((node, idx) => {
    const key = `${prefix}-${idx}`
    if (node.type === 'text') {
      return <Fragment key={key}>{node.text ?? ''}</Fragment>
    }
    const tag = node.tag!
    if (tag === 'br') {
      return <br key={key} />
    }
    return createElement(
      tag,
      { key, ...(node.style ? { style: node.style } : {}) },
      ...(node.children ? renderCmsRichNodes(node.children, key) : []),
    )
  })
}

/**
 * Renders either plain CMS text or strictly allowlisted Tiptap WYSIWYG AST nodes as React elements
 * (zero dangerouslySetInnerHTML).
 */
export function CmsRichText({
  value,
  className = '',
  as = 'div',
}: CmsRichTextProps) {
  if (hasCmsRichHtml(value)) {
    const nodes = parseCmsRichNodes(value)
    return (
      <div className={`cms-rich-text ${className}`}>
        {renderCmsRichNodes(nodes)}
      </div>
    )
  }

  if (as === 'p') {
    return <p className={className}>{value}</p>
  }
  if (as === 'span') {
    return <span className={className}>{value}</span>
  }
  return <div className={className}>{value}</div>
}

export type InlineTextPatchTarget =
  | {
      kind: 'field'
      sectionKey: CmsSectionKey
      field: CmsInlineTextFieldKey
    }
  | {
      kind: 'metadata'
      sectionKey: CmsSectionKey
      metaKey: CmsInlineMetadataKey
    }
  | {
      kind: 'spot'
      sectionKey: 'explore'
      spotId: string
      spotField: Exclude<keyof CmsInlineSpotPatch, 'coverImage'>
    }

interface EditableCmsTextProps {
  target: InlineTextPatchTarget
  label: string
  value: string
  rich?: boolean
  multiline?: boolean
  maxLength?: number
  adminLink?: CmsSettingsDeepLinkSearch
  className?: string
  children: ReactNode
}

/**
 * Wraps any CMS wording so logged-in staff in Edit Mode can click directly on the wording
 * to open a Tiptap WYSIWYG popper and save changes in place. Zero extra DOM in Viewing Mode.
 */
export function EditableCmsText({
  target,
  label,
  value,
  rich = false,
  multiline = false,
  maxLength,
  adminLink,
  className = '',
  children,
}: EditableCmsTextProps) {
  const { isEditMode, canEditCmsSection } = usePublicEditMode()
  const [open, setOpen] = useState(false)

  if (!isEditMode || !canEditCmsSection(target.sectionKey)) {
    return <>{children}</>
  }

  return (
    <EditableCmsTextActive
      target={target}
      label={label}
      value={value}
      rich={rich}
      multiline={multiline}
      maxLength={maxLength}
      adminLink={adminLink}
      className={className}
      open={open}
      setOpen={setOpen}
    >
      {children}
    </EditableCmsTextActive>
  )
}

function EditableCmsTextActive({
  target,
  label,
  value,
  rich,
  multiline,
  maxLength,
  adminLink,
  className,
  open,
  setOpen,
  children,
}: EditableCmsTextProps & {
  open: boolean
  setOpen: (next: boolean) => void
}) {
  const router = useRouter()

  const handleSave = async (nextValue: string) => {
    let payload: CmsInlinePatchInput
    if (target.kind === 'field') {
      payload = {
        kind: 'field',
        sectionKey: target.sectionKey,
        field: target.field,
        value: nextValue,
        isRichText: rich,
      }
    } else if (target.kind === 'metadata') {
      payload = {
        kind: 'metadata',
        sectionKey: target.sectionKey,
        metaKey: target.metaKey,
        value: nextValue,
        isRichText: rich,
      }
    } else {
      payload = {
        kind: 'spot',
        sectionKey: 'explore',
        spotId: target.spotId,
        patch: {
          [target.spotField]: nextValue,
        },
      }
    }

    await patchCmsInlineField({ data: payload })
    await router.invalidate()
  }

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        aria-label={`Edit ${label}`}
        title={`Click to edit ${label}`}
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          setOpen(true)
        }}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            e.stopPropagation()
            setOpen(true)
          }
        }}
        data-inline-editable-text="true"
        className={`group/inline relative rounded-lg outline-1 outline-dashed outline-amber-500/60 hover:outline-2 hover:outline-amber-600 hover:bg-amber-50/40 px-1.5 -mx-1.5 py-0.5 -my-0.5 transition cursor-pointer ${className}`}
      >
        {children}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-2.5 -right-2.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-600 text-white text-[9px] font-bold uppercase tracking-wider shadow-sm opacity-90 sm:opacity-0 sm:group-hover/inline:opacity-100 sm:group-focus-visible/inline:opacity-100 transition"
        >
          <Pencil className="w-2.5 h-2.5" />
          <span className="hidden sm:inline">Edit</span>
        </span>
      </div>

      {open && (
        <Suspense fallback={null}>
          <LazyTiptapInlinePopper
            isOpen={open}
            label={label}
            initialValue={value}
            rich={rich}
            multiline={multiline}
            maxLength={maxLength}
            adminLink={adminLink}
            onSave={handleSave}
            onClose={() => setOpen(false)}
          />
        </Suspense>
      )}
    </>
  )
}

export type InlineImagePatchTarget =
  | {
      kind: 'image'
      sectionKey: CmsSectionKey
      imageIndex?: number
    }
  | {
      kind: 'logo'
      sectionKey: 'branding'
      metaKey: 'publicBrandLogo' | 'adminIconLogo' | 'adminAuthLogo'
    }
  | {
      kind: 'spotCover'
      sectionKey: 'explore'
      spotId: string
    }

interface EditableCmsImageButtonProps {
  target: InlineImagePatchTarget
  label: string
  shortLabel?: string
  currentImageUrl?: string
  adminLink?: CmsSettingsDeepLinkSearch
  variant?: 'icon' | 'pill'
  className?: string
}

/**
 * Floating button shown in Edit Mode on CMS images that opens an Upload / Replace Image popper
 * directly on the client view. Zero overhead in Viewing Mode.
 */
export function EditableCmsImageButton({
  target,
  label,
  shortLabel = 'Replace Photo',
  currentImageUrl = '',
  adminLink,
  variant = 'pill',
  className = '',
}: EditableCmsImageButtonProps) {
  const { isEditMode, canEditCmsSection } = usePublicEditMode()
  const [open, setOpen] = useState(false)

  if (!isEditMode || !canEditCmsSection(target.sectionKey)) {
    return null
  }

  return (
    <EditableCmsImageButtonActive
      target={target}
      label={label}
      shortLabel={shortLabel}
      currentImageUrl={currentImageUrl}
      adminLink={adminLink}
      variant={variant}
      className={className}
      open={open}
      setOpen={setOpen}
    />
  )
}

function EditableCmsImageButtonActive({
  target,
  label,
  shortLabel,
  currentImageUrl,
  adminLink,
  variant,
  className,
  open,
  setOpen,
}: EditableCmsImageButtonProps & {
  open: boolean
  setOpen: (next: boolean) => void
}) {
  const router = useRouter()

  const handleSave = async (nextImageUrl: string) => {
    let payload: CmsInlinePatchInput
    if (target.kind === 'logo') {
      payload = {
        kind: 'metadata',
        sectionKey: 'branding',
        metaKey: target.metaKey,
        value: nextImageUrl,
      }
    } else if (target.kind === 'spotCover') {
      payload = {
        kind: 'spot',
        sectionKey: 'explore',
        spotId: target.spotId,
        patch: { coverImage: nextImageUrl },
      }
    } else {
      payload = {
        kind: 'image',
        sectionKey: target.sectionKey,
        imageIndex: target.imageIndex ?? 0,
        imageUrl: nextImageUrl,
      }
    }

    await patchCmsInlineField({ data: payload })
    await router.invalidate()
  }

  const allowUrlInput = target.kind !== 'spotCover'

  return (
    <>
      <button
        type="button"
        title={label}
        aria-label={label}
        data-inline-image-trigger="true"
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          setOpen(true)
        }}
        onPointerDown={(e) => e.stopPropagation()}
        className={
          variant === 'pill'
            ? `inline-flex items-center gap-1.5 min-h-8 px-2.5 py-1.5 rounded-full bg-stone-900/90 hover:bg-amber-700 text-white text-[11px] font-semibold tracking-normal normal-case shadow-md ring-2 ring-white/95 transition-transform duration-150 hover:scale-[1.03] active:scale-95 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${className}`
            : `w-9 h-9 rounded-full bg-stone-900/90 hover:bg-amber-700 text-white shadow-lg ring-2 ring-white/95 flex items-center justify-center transition-transform duration-150 hover:scale-110 active:scale-95 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${className}`
        }
      >
        <Camera className="w-3.5 h-3.5 shrink-0" />
        {variant === 'pill' && (
          <span className="whitespace-nowrap">{shortLabel}</span>
        )}
      </button>

      {open && (
        <Suspense fallback={null}>
          <LazyInlineImagePopper
            isOpen={open}
            label={label}
            sectionKey={target.sectionKey}
            currentImageUrl={currentImageUrl}
            allowUrlInput={allowUrlInput}
            adminLink={adminLink}
            onSave={handleSave}
            onClose={() => setOpen(false)}
          />
        </Suspense>
      )}
    </>
  )
}
