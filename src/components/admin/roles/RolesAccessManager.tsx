import { useMemo, useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import {
  Check,
  ChevronDown,
  ChevronRight,
  Layers,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { ConfirmModal } from '#/components/common/ConfirmModal'
import { useCanViewResource } from '#/lib/admin-access'
import {
  PERMISSION_GROUPS,
  PROTECTED_SUPER_ADMIN_RESOURCE_KEYS,
} from '#/lib/constants/rbac'
import { getErrorMessage, getRoleBadgeClass } from '#/lib/formatters'
import {
  createCustomRole,
  deleteCustomRole,
  resetSystemRoleDefaults,
  saveRoleResourceAccess,
} from '#/server/role-actions'
import type {
  DbRoleRecord,
  RoleManagementData,
  StatusMessage,
} from '#/types'

interface RolesAccessManagerProps {
  initialData: RoleManagementData
}

function setsEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false
  const setA = new Set(a)
  return b.every((item) => setA.has(item))
}

export function RolesAccessManager({ initialData }: RolesAccessManagerProps) {
  const router = useRouter()
  const canViewDirectory = useCanViewResource('section.roles.directory')
  const canViewMatrix = useCanViewResource('section.roles.resource_matrix')
  const canViewCapabilities = useCanViewResource('section.roles.capabilities')

  const [roles, setRoles] = useState<DbRoleRecord[]>(initialData.roles)
  const [resources, setResources] = useState(initialData.resources)
  const [selectedRoleId, setSelectedRoleId] = useState<string>(
    initialData.roles.at(0)?.id ?? '',
  )

  const selectedRole =
    roles.find((r) => r.id === selectedRoleId) ?? roles.at(0) ?? null

  const [draftName, setDraftName] = useState(selectedRole?.name ?? '')
  const [draftDescription, setDraftDescription] = useState(
    selectedRole?.description ?? '',
  )
  const [draftPermissions, setDraftPermissions] = useState<string[]>(
    selectedRole?.permissions ?? [],
  )
  const [draftVisibleResources, setDraftVisibleResources] = useState<string[]>(
    selectedRole?.visibleResourceKeys ?? [],
  )
  const [expandedPages, setExpandedPages] = useState<Record<string, boolean>>(
    () => ({ 'page.settings': true }),
  )
  const [resourceSearch, setResourceSearch] = useState('')
  const [activeTab, setActiveTab] = useState<'resources' | 'capabilities'>(
    canViewMatrix ? 'resources' : 'capabilities',
  )

  const [isSaving, setIsSaving] = useState(false)
  const [isResetting, setIsResetting] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [confirmResetOpen, setConfirmResetOpen] = useState(false)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)

  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [newRoleName, setNewRoleName] = useState('')
  const [newRoleDesc, setNewRoleDesc] = useState('')
  const [cloneFromKey, setCloneFromKey] = useState('cms_only')
  const [isCreating, setIsCreating] = useState(false)

  const [notice, setNotice] = useState<StatusMessage | null>(null)

  const syncFromRole = (role: DbRoleRecord) => {
    setSelectedRoleId(role.id)
    setDraftName(role.name)
    setDraftDescription(role.description ?? '')
    setDraftPermissions([...role.permissions])
    setDraftVisibleResources([...role.visibleResourceKeys])
    setNotice(null)
  }

  const applyServerData = (
    next: RoleManagementData,
    preferRoleKey?: string,
  ) => {
    setRoles(next.roles)
    setResources(next.resources)
    const target =
      (preferRoleKey
        ? next.roles.find((r) => r.key === preferRoleKey)
        : next.roles.find((r) => r.id === selectedRoleId)) ??
      next.roles.at(0) ??
      null
    if (target) {
      setSelectedRoleId(target.id)
      setDraftName(target.name)
      setDraftDescription(target.description ?? '')
      setDraftPermissions([...target.permissions])
      setDraftVisibleResources([...target.visibleResourceKeys])
    }
    window.dispatchEvent(new Event('admin-rbac-updated'))
    void router.invalidate()
  }

  const hasChanges = useMemo(() => {
    if (!selectedRole) return false
    return (
      draftName.trim() !== selectedRole.name ||
      draftDescription.trim() !== (selectedRole.description ?? '') ||
      !setsEqual(draftPermissions, selectedRole.permissions) ||
      !setsEqual(draftVisibleResources, selectedRole.visibleResourceKeys)
    )
  }, [
    draftDescription,
    draftName,
    draftPermissions,
    draftVisibleResources,
    selectedRole,
  ])

  const filteredResources = useMemo(() => {
    const q = resourceSearch.trim().toLowerCase()
    if (!q) return resources
    return resources
      .map((page) => {
        const pageMatches =
          page.label.toLowerCase().includes(q) ||
          (page.description ?? '').toLowerCase().includes(q) ||
          (page.routePath ?? '').toLowerCase().includes(q)
        const matchingSections = page.sections.filter(
          (sec) =>
            sec.label.toLowerCase().includes(q) ||
            (sec.description ?? '').toLowerCase().includes(q),
        )
        if (!pageMatches && matchingSections.length === 0) return null
        return {
          ...page,
          sections: pageMatches ? page.sections : matchingSections,
        }
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
  }, [resourceSearch, resources])

  const isSuperAdminProtected = (resourceKey: string) =>
    selectedRole?.key === 'super_admin' &&
    PROTECTED_SUPER_ADMIN_RESOURCE_KEYS.has(resourceKey)

  const handleTogglePage = (pageKey: string, sectionKeys: string[]) => {
    if (isSuperAdminProtected(pageKey)) return
    setDraftVisibleResources((prev) => {
      const next = new Set(prev)
      if (next.has(pageKey)) {
        next.delete(pageKey)
      } else {
        next.add(pageKey)
        // If turning page on and none of its sections were enabled yet, enable them cleanly
        const hasAnySection = sectionKeys.some((k) => next.has(k))
        if (!hasAnySection) {
          for (const secKey of sectionKeys) {
            next.add(secKey)
          }
        }
      }
      return Array.from(next)
    })
  }

  const handleToggleSection = (pageKey: string, sectionKey: string) => {
    if (isSuperAdminProtected(sectionKey)) return
    setDraftVisibleResources((prev) => {
      const next = new Set(prev)
      if (next.has(sectionKey)) {
        next.delete(sectionKey)
      } else {
        next.add(sectionKey)
        next.add(pageKey)
      }
      return Array.from(next)
    })
  }

  const handleSetAllPageSections = (
    pageKey: string,
    sectionKeys: string[],
    enabled: boolean,
  ) => {
    setDraftVisibleResources((prev) => {
      const next = new Set(prev)
      if (enabled) {
        next.add(pageKey)
        for (const secKey of sectionKeys) {
          next.add(secKey)
        }
      } else {
        for (const secKey of sectionKeys) {
          if (!isSuperAdminProtected(secKey)) {
            next.delete(secKey)
          }
        }
      }
      return Array.from(next)
    })
  }

  const handleTogglePermission = (permissionKey: string) => {
    if (
      selectedRole?.key === 'super_admin' &&
      permissionKey === 'manage:roles'
    ) {
      return
    }
    setDraftPermissions((prev) =>
      prev.includes(permissionKey)
        ? prev.filter((item) => item !== permissionKey)
        : [...prev, permissionKey],
    )
  }

  const handleSave = async () => {
    if (!selectedRole) return
    setIsSaving(true)
    setNotice(null)
    try {
      const updated = await saveRoleResourceAccess({
        data: {
          roleId: selectedRole.id,
          name: draftName.trim(),
          description: draftDescription.trim() || null,
          permissions: draftPermissions,
          visibleResourceKeys: draftVisibleResources,
        },
      })
      applyServerData(updated)
      setNotice({
        type: 'success',
        text: `Saved page access, section visibility, and permissions for "${draftName.trim() || selectedRole.name}".`,
      })
    } catch (err) {
      setNotice({
        type: 'error',
        text: getErrorMessage(err, 'Failed to save role access settings.'),
      })
    } finally {
      setIsSaving(false)
    }
  }

  const handleResetDefaults = async () => {
    if (!selectedRole) return
    setIsResetting(true)
    setNotice(null)
    try {
      const updated = await resetSystemRoleDefaults({
        data: { roleId: selectedRole.id },
      })
      setConfirmResetOpen(false)
      applyServerData(updated)
      setNotice({
        type: 'success',
        text: `Restored factory defaults for "${selectedRole.name}".`,
      })
    } catch (err) {
      setNotice({
        type: 'error',
        text: getErrorMessage(err, 'Failed to restore role defaults.'),
      })
    } finally {
      setIsResetting(false)
    }
  }

  const handleDeleteRole = async () => {
    if (!selectedRole) return
    setIsDeleting(true)
    setNotice(null)
    try {
      const updated = await deleteCustomRole({
        data: { roleId: selectedRole.id },
      })
      setConfirmDeleteOpen(false)
      applyServerData(updated, updated.roles.at(0)?.key)
      setNotice({
        type: 'success',
        text: `Deleted custom role "${selectedRole.name}".`,
      })
    } catch (err) {
      setNotice({
        type: 'error',
        text: getErrorMessage(err, 'Failed to delete role.'),
      })
      setConfirmDeleteOpen(false)
    } finally {
      setIsDeleting(false)
    }
  }

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsCreating(true)
    setNotice(null)
    try {
      const res = await createCustomRole({
        data: {
          name: newRoleName,
          description: newRoleDesc,
          cloneFromRoleKey: cloneFromKey || undefined,
        },
      })
      setCreateModalOpen(false)
      setNewRoleName('')
      setNewRoleDesc('')
      applyServerData(res.data, res.createdRoleKey)
      setNotice({
        type: 'success',
        text: `Created role "${newRoleName.trim()}" — configure its pages and sections below.`,
      })
    } catch (err) {
      setNotice({
        type: 'error',
        text: getErrorMessage(err, 'Failed to create role.'),
      })
    } finally {
      setIsCreating(false)
    }
  }

  const expandAll = () => {
    const next: Record<string, boolean> = {}
    for (const page of resources) next[page.key] = true
    setExpandedPages(next)
  }

  const collapseAll = () => {
    setExpandedPages({})
  }

  const totalPagesCount = resources.length
  const visiblePagesCount = resources.filter((page) =>
    draftVisibleResources.includes(page.key),
  ).length

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 tracking-tight">
            Roles & Resource Access
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            Assign which admin pages, page sections, and capabilities each role
            can view and manage in the database.
          </p>
        </div>

        {canViewDirectory && (
          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="px-4 py-2.5 bg-amber-800 hover:bg-amber-900 text-white font-semibold rounded-xl shadow-xs flex items-center gap-2 text-xs transition cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            New Role
          </button>
        )}
      </div>

      {notice && (
        <div
          role="status"
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-0.5 rounded hover:bg-black/5 cursor-pointer"
            aria-label="Dismiss notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Roles List Sidebar */}
        {canViewDirectory && (
          <aside className="lg:col-span-4 bg-white rounded-2xl border border-stone-200/80 shadow-xs p-3 space-y-1.5">
            <div className="px-2.5 py-2 border-b border-stone-100 flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                Database Roles ({roles.length})
              </p>
            </div>

            {roles.map((role) => {
              const isSelected = role.id === selectedRole?.id
              const enabledPages = resources.filter((p) =>
                role.visibleResourceKeys.includes(p.key),
              ).length
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => syncFromRole(role)}
                  className={`w-full text-left p-3 rounded-xl border transition cursor-pointer ${
                    isSelected
                      ? 'bg-stone-900 text-white border-stone-900 shadow-xs'
                      : 'bg-white hover:bg-stone-50 text-stone-800 border-stone-200/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <ShieldCheck
                        className={`w-4 h-4 shrink-0 ${
                          isSelected ? 'text-amber-300' : 'text-amber-700'
                        }`}
                      />
                      <span className="text-sm font-bold truncate">
                        {role.name}
                      </span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                        isSelected
                          ? 'bg-stone-700 text-stone-200'
                          : 'bg-stone-100 text-stone-600'
                      }`}
                    >
                      {enabledPages}/{totalPagesCount} pages
                    </span>
                  </div>

                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                    <span
                      className={`font-mono ${
                        isSelected ? 'text-stone-300' : 'text-stone-400'
                      }`}
                    >
                      {role.key}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 ${
                        isSelected ? 'text-stone-300' : 'text-stone-500'
                      }`}
                    >
                      <Users className="w-3 h-3" />
                      {role.assignedUserCount}{' '}
                      {role.assignedUserCount === 1 ? 'user' : 'users'}
                    </span>
                  </div>
                </button>
              )
            })}
          </aside>
        )}

        {/* Selected Role Resource & Capability Configurator */}
        {selectedRole && (
          <div
            className={`${
              canViewDirectory ? 'lg:col-span-8' : 'lg:col-span-12'
            } bg-white rounded-2xl border border-stone-200/80 shadow-xs p-4 sm:p-6 space-y-5`}
          >
            {/* Role Header + Metadata + Actions */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-stone-100">
              <div className="space-y-1.5 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-block px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-md border ${
                      selectedRole.badgeClass ||
                      getRoleBadgeClass(selectedRole.key)
                    }`}
                  >
                    {selectedRole.name}
                  </span>
                  <span className="text-[11px] font-mono text-stone-400">
                    key: {selectedRole.key}
                  </span>
                  {selectedRole.isSystem && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 font-semibold">
                      System Role
                    </span>
                  )}
                </div>

                {!selectedRole.isSystem ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <input
                      type="text"
                      aria-label="Role display name"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      className="px-3 py-1.5 rounded-lg border border-stone-200 text-xs font-semibold text-stone-900"
                    />
                    <input
                      type="text"
                      aria-label="Role description"
                      placeholder="Role description..."
                      value={draftDescription}
                      onChange={(e) => setDraftDescription(e.target.value)}
                      className="px-3 py-1.5 rounded-lg border border-stone-200 text-xs text-stone-700"
                    />
                  </div>
                ) : (
                  <p className="text-xs text-stone-500">
                    {selectedRole.description}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {selectedRole.isSystem ? (
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(true)}
                    disabled={isSaving || isResetting}
                    className="px-3 py-2 rounded-xl border border-stone-200 text-stone-600 hover:bg-stone-50 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Defaults
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    disabled={isSaving || isDeleting}
                    className="px-3 py-2 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSave}
                  disabled={!hasChanges || isSaving}
                  className="px-4 py-2 rounded-xl bg-amber-800 hover:bg-amber-900 disabled:bg-stone-300 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer disabled:cursor-not-allowed"
                >
                  {isSaving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  Save Access Rules
                </button>
              </div>
            </div>

            {/* Sub-Tabs: Page & Section Visibility vs Capabilities */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-xl bg-stone-100 p-1">
                {canViewMatrix && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('resources')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      activeTab === 'resources'
                        ? 'bg-white text-stone-900 shadow-2xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    Pages & Sections ({visiblePagesCount}/{totalPagesCount})
                  </button>
                )}
                {canViewCapabilities && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('capabilities')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      activeTab === 'capabilities'
                        ? 'bg-white text-stone-900 shadow-2xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    Action Capabilities ({draftPermissions.length})
                  </button>
                )}
              </div>

              {activeTab === 'resources' && canViewMatrix && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-52">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-stone-400" />
                    <input
                      type="text"
                      placeholder="Filter pages or sections..."
                      value={resourceSearch}
                      onChange={(e) => setResourceSearch(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-stone-200 bg-stone-50/50 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={expandAll}
                    className="px-2.5 py-1.5 rounded-lg border border-stone-200 text-[11px] font-semibold text-stone-600 hover:bg-stone-50 cursor-pointer"
                  >
                    Expand All
                  </button>
                  <button
                    type="button"
                    onClick={collapseAll}
                    className="px-2.5 py-1.5 rounded-lg border border-stone-200 text-[11px] font-semibold text-stone-600 hover:bg-stone-50 cursor-pointer"
                  >
                    Collapse
                  </button>
                </div>
              )}
            </div>

            {/* Resources & Nested Sections Tree */}
            {activeTab === 'resources' && canViewMatrix && (
              <div className="space-y-3">
                {filteredResources.map((page) => {
                  const pageEnabled = draftVisibleResources.includes(page.key)
                  const sectionKeys = page.sections.map((s) => s.key)
                  const enabledSectionsCount = sectionKeys.filter((k) =>
                    draftVisibleResources.includes(k),
                  ).length
                  const isExpanded =
                    Boolean(resourceSearch.trim()) ||
                    Boolean(expandedPages[page.key])
                  const pageProtected = isSuperAdminProtected(page.key)

                  return (
                    <div
                      key={page.id}
                      className={`rounded-2xl border transition ${
                        pageEnabled
                          ? 'border-stone-200 bg-white'
                          : 'border-stone-200/70 bg-stone-50/60'
                      }`}
                    >
                      {/* Page Header Row */}
                      <div className="p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPages((prev) => ({
                              ...prev,
                              [page.key]: !prev[page.key],
                            }))
                          }
                          className="flex items-start gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <span className="mt-0.5 text-stone-400 shrink-0">
                            {isExpanded ? (
                              <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-stone-900">
                                {page.label}
                              </span>
                              {page.routePath && (
                                <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-stone-100 text-stone-500">
                                  {page.routePath}
                                </span>
                              )}
                              <span
                                className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                  pageEnabled
                                    ? 'bg-amber-50 text-amber-900 border border-amber-200'
                                    : 'bg-stone-100 text-stone-500'
                                }`}
                              >
                                {enabledSectionsCount}/{page.sections.length}{' '}
                                sections
                              </span>
                            </div>
                            {page.description && (
                              <p className="text-xs text-stone-500 mt-0.5">
                                {page.description}
                              </p>
                            )}
                          </div>
                        </button>

                        <div className="flex items-center gap-2.5 self-end sm:self-center shrink-0">
                          {pageProtected && (
                            <span
                              title="Locked for Super Admin so role access cannot be lost"
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-purple-800 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-full"
                            >
                              <Lock className="w-3 h-3" />
                              Protected
                            </span>
                          )}
                          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              aria-label={`Can view ${page.label}`}
                              checked={pageEnabled}
                              disabled={pageProtected}
                              onChange={() =>
                                handleTogglePage(page.key, sectionKeys)
                              }
                              className="h-4 w-4 rounded border-stone-300 text-amber-800 focus:ring-amber-700 disabled:opacity-50"
                            />
                            <span className="text-xs font-semibold text-stone-700">
                              {pageEnabled ? 'Can View' : 'Hidden'}
                            </span>
                          </label>
                        </div>
                      </div>

                      {/* Nested Page Sections */}
                      {isExpanded && page.sections.length > 0 && (
                        <div className="border-t border-stone-100 bg-stone-50/70 px-4 py-3 space-y-2 rounded-b-2xl">
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 inline-flex items-center gap-1.5">
                              <Layers className="w-3.5 h-3.5" />
                              Sections in {page.label}
                            </span>
                            <div className="flex items-center gap-2">
                              {!pageEnabled && (
                                <span className="text-[11px] text-amber-800 font-medium">
                                  Enabling a section also grants access to this
                                  page.
                                </span>
                              )}
                              {!pageProtected && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSetAllPageSections(
                                        page.key,
                                        sectionKeys,
                                        true,
                                      )
                                    }
                                    className="text-[11px] font-semibold text-amber-800 hover:underline cursor-pointer"
                                  >
                                    Enable All
                                  </button>
                                  <span className="text-stone-300">·</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSetAllPageSections(
                                        page.key,
                                        sectionKeys,
                                        false,
                                      )
                                    }
                                    className="text-[11px] font-semibold text-stone-500 hover:underline cursor-pointer"
                                  >
                                    Disable All
                                  </button>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            {page.sections.map((section) => {
                              const sectionEnabled =
                                pageEnabled &&
                                draftVisibleResources.includes(section.key)
                              const secProtected = isSuperAdminProtected(
                                section.key,
                              )

                              return (
                                <label
                                  key={section.id}
                                  className={`flex items-start justify-between gap-3 p-2.5 rounded-xl border transition cursor-pointer ${
                                    sectionEnabled
                                      ? 'bg-white border-amber-200/80 shadow-2xs'
                                      : 'bg-white/60 border-stone-200/60 opacity-75'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-stone-800 flex items-center gap-1.5">
                                      <span>{section.label}</span>
                                      {secProtected && (
                                        <Lock className="w-3 h-3 text-purple-700 shrink-0" />
                                      )}
                                    </div>
                                    {section.description && (
                                      <p className="text-[11px] text-stone-500 mt-0.5 leading-snug">
                                        {section.description}
                                      </p>
                                    )}
                                  </div>
                                  <input
                                    type="checkbox"
                                    aria-label={`Can view section ${section.label}`}
                                    checked={sectionEnabled}
                                    disabled={secProtected}
                                    onChange={() =>
                                      handleToggleSection(page.key, section.key)
                                    }
                                    className="mt-0.5 h-4 w-4 rounded border-stone-300 text-amber-800 focus:ring-amber-700 shrink-0 disabled:opacity-50"
                                  />
                                </label>
                              )
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            {/* Action Capabilities */}
            {activeTab === 'capabilities' && canViewCapabilities && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {PERMISSION_GROUPS.map((group) => (
                  <div
                    key={group.group}
                    className="rounded-2xl border border-stone-200 p-4 space-y-2.5"
                  >
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500">
                      {group.group}
                    </h3>
                    <div className="space-y-2">
                      {group.items.map((item) => {
                        const checked = draftPermissions.includes(item.key)
                        const locked =
                          selectedRole.key === 'super_admin' &&
                          item.key === 'manage:roles'
                        return (
                          <label
                            key={item.key}
                            className="flex items-start gap-2.5 text-xs cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={locked}
                              onChange={() => handleTogglePermission(item.key)}
                              className="mt-0.5 h-4 w-4 rounded border-stone-300 text-amber-800 focus:ring-amber-700 disabled:opacity-50"
                            />
                            <div>
                              <span className="font-semibold text-stone-800">
                                {item.label}
                              </span>
                              <span className="ml-1.5 text-[10px] font-mono text-stone-400">
                                ({item.key})
                              </span>
                            </div>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create Custom Role Modal */}
      {createModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-stone-200 overflow-hidden">
            <div className="flex items-center justify-between border-b border-stone-100 p-5">
              <div>
                <h2 className="text-base font-bold text-stone-900">
                  Create Database Role
                </h2>
                <p className="text-xs text-stone-500">
                  Add a new role and assign pages & sections to it.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="p-1.5 text-stone-400 hover:text-stone-600 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateRole} className="p-5 space-y-4 text-xs">
              <div>
                <label
                  htmlFor="new-role-name"
                  className="block font-semibold text-stone-700 mb-1"
                >
                  Role Name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="new-role-name"
                  type="text"
                  required
                  placeholder="e.g., Content Reviewer"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="new-role-desc"
                  className="block font-semibold text-stone-700 mb-1"
                >
                  Description
                </label>
                <input
                  id="new-role-desc"
                  type="text"
                  placeholder="Optional summary of responsibilities"
                  value={newRoleDesc}
                  onChange={(e) => setNewRoleDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="new-role-clone"
                  className="block font-semibold text-stone-700 mb-1"
                >
                  Copy Initial Access From
                </label>
                <select
                  id="new-role-clone"
                  value={cloneFromKey}
                  onChange={(e) => setCloneFromKey(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                >
                  <option value="">Start with zero pages enabled</option>
                  {roles.map((r) => (
                    <option key={r.id} value={r.key}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-stone-200 text-stone-600 font-semibold hover:bg-stone-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="px-4 py-2 rounded-xl bg-amber-800 hover:bg-amber-900 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isCreating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  Create Role
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={handleResetDefaults}
        title="Reset Role to Defaults"
        description={`Restore the built-in pages, sections, and capability permissions for "${selectedRole?.name ?? ''}"?`}
        confirmText="Yes, Reset Defaults"
        variant="amber"
        isLoading={isResetting}
      />

      <ConfirmModal
        isOpen={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDeleteRole}
        title="Delete Custom Role"
        description={`Permanently delete custom role "${selectedRole?.name ?? ''}"? This only succeeds if no users are assigned to it.`}
        confirmText="Yes, Delete Role"
        variant="danger"
        isLoading={isDeleting}
      />
    </div>
  )
}
