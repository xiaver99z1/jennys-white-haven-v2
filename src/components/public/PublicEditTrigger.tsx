import { Link } from '@tanstack/react-router'
import { Eye, ExternalLink, Pencil, X } from 'lucide-react'
import { usePublicEditMode } from '#/lib/public-edit-mode'
import type { CmsSettingsDeepLinkSearch, PublicEditTarget } from '#/types'

export function buildAdminEditHref(target: PublicEditTarget): {
  to: '/admin/settings' | '/admin/rooms' | '/admin/reviews'
  search?: Record<string, string | number | undefined>
} {
  if (target.kind === 'cms') {
    const search: CmsSettingsDeepLinkSearch = {
      section: target.section,
      ...(target.focus ? { focus: target.focus } : {}),
      ...(target.itemId ? { item: target.itemId } : {}),
      ...(typeof target.slideIndex === 'number'
        ? { slide: target.slideIndex }
        : {}),
      ...(typeof target.imageIndex === 'number'
        ? { image: target.imageIndex }
        : {}),
    }
    return {
      to: '/admin/settings',
      search: search as Record<string, string | number | undefined>,
    }
  }

  if (target.kind === 'room') {
    return {
      to: '/admin/rooms',
      search: target.roomId ? { editRoom: target.roomId } : undefined,
    }
  }

  return { to: '/admin/reviews' }
}

interface PublicEditTriggerProps {
  target: PublicEditTarget
  label: string
  shortLabel?: string
  variant?: 'icon' | 'pill'
  className?: string
}

/**
 * Floating or inline edit link shown ONLY when an authorized staff user has enabled Edit Mode.
 * Navigates directly to the corresponding Admin CMS / Rooms / Reviews editor with deep-link focus params.
 */
export function PublicEditTrigger({
  target,
  label,
  shortLabel,
  variant = 'icon',
  className = '',
}: PublicEditTriggerProps) {
  const { isEditMode, canEditTarget } = usePublicEditMode()

  if (!isEditMode || !canEditTarget(target)) {
    return null
  }

  const destination = buildAdminEditHref(target)
  const stopBubble = (e: React.SyntheticEvent) => {
    e.stopPropagation()
  }

  const baseClassName =
    variant === 'pill'
      ? `inline-flex items-center gap-1.5 min-h-8 px-2.5 py-1.5 rounded-full bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold tracking-normal normal-case shadow-md ring-2 ring-white/95 transition-transform duration-150 hover:scale-[1.03] active:scale-95 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 focus-visible:ring-offset-2 focus-visible:ring-offset-white ${className}`
      : `w-9 h-9 rounded-full bg-amber-600 hover:bg-amber-700 text-white shadow-lg ring-2 ring-white/95 flex items-center justify-center transition-transform duration-150 hover:scale-110 active:scale-95 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-900 focus-visible:ring-offset-2 focus-visible:ring-offset-white ${className}`

  const content =
    variant === 'pill' ? (
      <>
        <Pencil className="w-3 h-3 shrink-0" />
        <span className="whitespace-nowrap">{shortLabel || 'Edit'}</span>
      </>
    ) : (
      <Pencil className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
    )

  if (destination.to === '/admin/settings') {
    return (
      <Link
        to="/admin/settings"
        search={destination.search as CmsSettingsDeepLinkSearch}
        onClick={stopBubble}
        onPointerDown={stopBubble}
        title={label}
        aria-label={label}
        data-public-edit-trigger="true"
        className={baseClassName}
      >
        {content}
      </Link>
    )
  }

  if (destination.to === '/admin/rooms') {
    return (
      <Link
        to="/admin/rooms"
        search={(destination.search as { editRoom?: string } | undefined) ?? {}}
        onClick={stopBubble}
        onPointerDown={stopBubble}
        title={label}
        aria-label={label}
        data-public-edit-trigger="true"
        className={baseClassName}
      >
        {content}
      </Link>
    )
  }

  return (
    <Link
      to="/admin/reviews"
      onClick={stopBubble}
      onPointerDown={stopBubble}
      title={label}
      aria-label={label}
      data-public-edit-trigger="true"
      className={baseClassName}
    >
      {content}
    </Link>
  )
}

interface PublicEditModeToggleProps {
  variant?: 'desktop' | 'mobile'
}

export function PublicEditModeToggle({
  variant = 'desktop',
}: PublicEditModeToggleProps) {
  const { canEdit, isEditMode, setIsEditMode, toggleEditMode } =
    usePublicEditMode()

  if (!canEdit) return null

  if (variant === 'mobile') {
    return (
      <button
        type="button"
        onClick={toggleEditMode}
        aria-pressed={isEditMode}
        aria-label={isEditMode ? 'Switch to Viewing Mode' : 'Switch to Edit Mode'}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-semibold tracking-normal normal-case border transition cursor-pointer ${
          isEditMode
            ? 'bg-amber-600 border-amber-700 text-white shadow-xs'
            : 'bg-white border-stone-300 text-stone-700 hover:border-stone-400'
        }`}
      >
        {isEditMode ? (
          <>
            <Pencil className="w-3 h-3" />
            <span>Editing</span>
          </>
        ) : (
          <>
            <Eye className="w-3 h-3" />
            <span>View</span>
          </>
        )}
      </button>
    )
  }

  return (
    <div
      role="group"
      aria-label="Site viewing mode"
      className="inline-flex items-center p-0.5 rounded-full bg-stone-200/80 border border-stone-300/80 normal-case tracking-normal shrink-0"
    >
      <button
        type="button"
        onClick={() => setIsEditMode(false)}
        aria-pressed={!isEditMode}
        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
          !isEditMode
            ? 'bg-white text-stone-900 shadow-xs'
            : 'text-stone-600 hover:text-stone-900'
        }`}
      >
        <Eye className="w-3 h-3" />
        <span>View</span>
      </button>
      <button
        type="button"
        onClick={() => setIsEditMode(true)}
        aria-pressed={isEditMode}
        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
          isEditMode
            ? 'bg-amber-600 text-white shadow-xs'
            : 'text-stone-600 hover:text-stone-900'
        }`}
      >
        <Pencil className="w-3 h-3" />
        <span>Edit</span>
      </button>
    </div>
  )
}

export function PublicEditModeBanner() {
  const { canEdit, isEditMode, setIsEditMode, access } = usePublicEditMode()

  if (!canEdit || !isEditMode) return null

  const adminHref =
    access.allowedCmsSections.length > 0
      ? '/admin/settings'
      : access.canManageRooms
        ? '/admin/rooms'
        : '/admin/reviews'

  return (
    <div
      role="status"
      className="bg-amber-50/95 border-b border-amber-200/90 text-amber-950"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-bold uppercase tracking-wider shrink-0">
            <Pencil className="w-2.5 h-2.5" />
            Edit Mode
          </span>
          <p className="text-amber-900/90 truncate sm:whitespace-normal">
            Click highlighted text to edit directly, camera icons to replace
            photos, or pencil icons for full Admin settings.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            to={adminHref}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-amber-100/70 border border-amber-200 text-amber-950 text-[11px] font-semibold transition"
          >
            <span>Open Admin</span>
            <ExternalLink className="w-3 h-3" />
          </Link>
          <button
            type="button"
            onClick={() => setIsEditMode(false)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-900/10 hover:bg-amber-900/15 text-amber-950 text-[11px] font-semibold transition cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>Exit</span>
          </button>
        </div>
      </div>
    </div>
  )
}
