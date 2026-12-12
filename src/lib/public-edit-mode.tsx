import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import type { ReactNode } from 'react'
import { getPublicEditAccess } from '#/server/auth-actions'
import type { CmsSectionKey, PublicEditAccess, PublicEditTarget } from '#/types'

const EDIT_MODE_STORAGE_KEY = 'jwh_public_edit_mode'
const ACCESS_CACHE_TTL_MS = 60_000

const EMPTY_ACCESS: PublicEditAccess = {
  canEdit: false,
  canManageRooms: false,
  canManageReviews: false,
  allowedCmsSections: [],
}

interface PublicEditModeContextValue {
  access: PublicEditAccess
  canEdit: boolean
  isEditMode: boolean
  setIsEditMode: (next: boolean) => void
  toggleEditMode: () => void
  canEditTarget: (target: PublicEditTarget) => boolean
  canEditCmsSection: (section: CmsSectionKey) => boolean
}

export const PublicEditModeContext =
  createContext<PublicEditModeContextValue | null>(null)

let cachedAccess: PublicEditAccess | null = null
let cachedAccessTimestamp = 0
let inflightAccessPromise: Promise<PublicEditAccess> | null = null

export function resetPublicEditAccessCache() {
  cachedAccess = null
  cachedAccessTimestamp = 0
  inflightAccessPromise = null
}

async function fetchPublicEditAccess(force = false): Promise<PublicEditAccess> {
  const now = Date.now()
  if (!force && cachedAccess && now - cachedAccessTimestamp < ACCESS_CACHE_TTL_MS) {
    return cachedAccess
  }
  if (!force && inflightAccessPromise) {
    return inflightAccessPromise
  }

  const request = Promise.resolve(getPublicEditAccess())
    .then((result) => {
      const normalized: PublicEditAccess = {
        canEdit: Boolean(result.canEdit),
        canManageRooms: Boolean(result.canManageRooms),
        canManageReviews: Boolean(result.canManageReviews),
        allowedCmsSections: Array.isArray(result.allowedCmsSections)
          ? result.allowedCmsSections
          : [],
      }
      cachedAccess = normalized
      cachedAccessTimestamp = Date.now()
      return normalized
    })
    .catch(() => {
      // Do not cache transient network failures so subsequent navigations retry cleanly
      return cachedAccess ?? EMPTY_ACCESS
    })
    .finally(() => {
      if (inflightAccessPromise === request) {
        inflightAccessPromise = null
      }
    })

  inflightAccessPromise = request
  return request
}

function readStoredEditMode(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.sessionStorage.getItem(EDIT_MODE_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function writeStoredEditMode(enabled: boolean) {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(EDIT_MODE_STORAGE_KEY, enabled ? '1' : '0')
  } catch {
    // Ignore restricted storage environments
  }
}

interface PublicEditModeProviderProps {
  children: ReactNode
  disabled?: boolean
  initialAccess?: PublicEditAccess
  initialEditMode?: boolean
}

export function PublicEditModeProvider({
  children,
  disabled = false,
  initialAccess,
  initialEditMode,
}: PublicEditModeProviderProps) {
  const [access, setAccess] = useState<PublicEditAccess>(
    () => initialAccess ?? cachedAccess ?? EMPTY_ACCESS,
  )
  const [preferredEditMode, setPreferredEditMode] = useState<boolean>(
    () => initialEditMode ?? readStoredEditMode(),
  )

  useEffect(() => {
    if (disabled || initialAccess) return
    let mounted = true

    const syncAccess = (force = false) => {
      void fetchPublicEditAccess(force).then((nextAccess) => {
        if (!mounted) return
        setAccess(nextAccess)
        if (!nextAccess.canEdit) {
          setPreferredEditMode(false)
          writeStoredEditMode(false)
        }
      })
    }

    syncAccess(false)

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        const isStale =
          Date.now() - cachedAccessTimestamp >= ACCESS_CACHE_TTL_MS
        if (isStale) {
          syncAccess(true)
        }
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      mounted = false
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [disabled, initialAccess])

  const canEdit = !disabled && access.canEdit
  const isEditMode = canEdit && preferredEditMode

  const setIsEditMode = useCallback(
    (next: boolean) => {
      if (!canEdit) return
      setPreferredEditMode(next)
      writeStoredEditMode(next)
    },
    [canEdit],
  )

  const toggleEditMode = useCallback(() => {
    setIsEditMode(!isEditMode)
  }, [isEditMode, setIsEditMode])

  const canEditCmsSection = useCallback(
    (section: CmsSectionKey) =>
      canEdit && access.allowedCmsSections.includes(section),
    [access.allowedCmsSections, canEdit],
  )

  const canEditTarget = useCallback(
    (target: PublicEditTarget) => {
      if (!canEdit) return false
      if (target.kind === 'cms') {
        return access.allowedCmsSections.includes(target.section)
      }
      if (target.kind === 'room') {
        return access.canManageRooms
      }
      return access.canManageReviews
    },
    [access.allowedCmsSections, access.canManageReviews, access.canManageRooms, canEdit],
  )

  const value = useMemo<PublicEditModeContextValue>(
    () => ({
      access,
      canEdit,
      isEditMode,
      setIsEditMode,
      toggleEditMode,
      canEditTarget,
      canEditCmsSection,
    }),
    [
      access,
      canEdit,
      canEditCmsSection,
      canEditTarget,
      isEditMode,
      setIsEditMode,
      toggleEditMode,
    ],
  )

  return (
    <PublicEditModeContext.Provider value={value}>
      {children}
    </PublicEditModeContext.Provider>
  )
}

export function usePublicEditMode(): PublicEditModeContextValue {
  const ctx = useContext(PublicEditModeContext)
  if (!ctx) {
    return {
      access: EMPTY_ACCESS,
      canEdit: false,
      isEditMode: false,
      setIsEditMode: () => {},
      toggleEditMode: () => {},
      canEditTarget: () => false,
      canEditCmsSection: () => false,
    }
  }
  return ctx
}
