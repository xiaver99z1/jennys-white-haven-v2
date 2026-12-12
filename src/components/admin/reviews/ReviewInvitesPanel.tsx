import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  Ban,
  Check,
  Copy,
  Link2,
  Loader2,
  MessageSquareShare,
  Sparkles,
  X,
} from 'lucide-react'
import { formatShortDate, getErrorMessage } from '#/lib/formatters'
import { useDialogA11y } from '#/lib/use-dialog-a11y'
import {
  createReviewInvite,
  revokeReviewInvite,
} from '#/server/review-actions'
import type { AdminReviewInviteItem, ReviewInviteStatus } from '#/types'

interface ReviewInvitesPanelProps {
  initialInvites: AdminReviewInviteItem[]
  roomNames: string[]
  canManage: boolean
}

const INVITE_STATUS_STYLE: Record<
  ReviewInviteStatus,
  { label: string; className: string }
> = {
  ACTIVE: {
    label: 'Active',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  USED: {
    label: 'Submitted',
    className: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  EXPIRED: {
    label: 'Expired',
    className: 'bg-stone-100 text-stone-600 border-stone-200',
  },
  REVOKED: {
    label: 'Revoked',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
  },
}

export function ReviewInvitesPanel({
  initialInvites,
  roomNames,
  canManage,
}: ReviewInvitesPanelProps) {
  const [invites, setInvites] =
    useState<AdminReviewInviteItem[]>(initialInvites)
  const [modalOpen, setModalOpen] = useState(false)
  const [guestName, setGuestName] = useState('')
  const [roomName, setRoomName] = useState('')
  const [stayLabel, setStayLabel] = useState('')
  const [expiresInDays, setExpiresInDays] = useState(14)
  const [autoApprove, setAutoApprove] = useState(true)
  const [creating, setCreating] = useState(false)
  const [revokingId, setRevokingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [generatedLink, setGeneratedLink] = useState<{
    url: string
    guestName: string | null
  } | null>(null)
  const [copyMode, setCopyMode] = useState<'idle' | 'link' | 'message' | 'failed'>(
    'idle',
  )

  useEffect(() => {
    setInvites(initialInvites)
  }, [initialInvites])

  useEffect(() => {
    if (copyMode === 'idle') return
    const timer = window.setTimeout(() => setCopyMode('idle'), 2400)
    return () => window.clearTimeout(timer)
  }, [copyMode])

  const dialogRef = useDialogA11y({
    isOpen: modalOpen,
    onClose: () => setModalOpen(false),
    disabled: creating,
  })

  if (!canManage) return null

  function openModal() {
    setGuestName('')
    setRoomName('')
    setStayLabel('')
    setExpiresInDays(14)
    setAutoApprove(true)
    setGeneratedLink(null)
    setCopyMode('idle')
    setError(null)
    setModalOpen(true)
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    setCreating(true)
    setError(null)
    try {
      const res = await createReviewInvite({
        data: {
          guestName: guestName.trim() || undefined,
          roomName: roomName.trim() || undefined,
          stayLabel: stayLabel.trim() || undefined,
          expiresInDays,
          autoApprove,
        },
      })
      setInvites((prev) => [res.invite, ...prev])
      setGeneratedLink({
        url: res.inviteUrl,
        guestName: res.invite.guestName,
      })
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to generate review invite link.'))
    } finally {
      setCreating(false)
    }
  }

  async function handleRevoke(id: string) {
    setRevokingId(id)
    setError(null)
    try {
      const res = await revokeReviewInvite({ data: { id } })
      setInvites((prev) =>
        prev.map((item) => (item.id === id ? res.invite : item)),
      )
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to revoke invite link.'))
    } finally {
      setRevokingId(null)
    }
  }

  async function handleCopyText(text: string, mode: 'link' | 'message') {
    try {
      await navigator.clipboard.writeText(text)
      setCopyMode(mode)
    } catch {
      setCopyMode('failed')
    }
  }

  const activeCount = invites.filter((i) => i.status === 'ACTIVE').length

  return (
    <section className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4 shadow-2xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center shrink-0">
            <Link2 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-stone-900">
              Secret Review Invite Links ({activeCount} active)
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Send a private one-time review link to past guests who booked
              before the website launched — no booking reference needed.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-800 hover:bg-amber-900 text-white text-xs font-semibold shadow-xs transition cursor-pointer shrink-0 self-start sm:self-auto"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Generate Secret Invite Link
        </button>
      </div>

      {error && !modalOpen && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium"
        >
          {error}
        </div>
      )}

      {invites.length > 0 && (
        <div className="overflow-x-auto border border-stone-100 rounded-xl">
          <table className="w-full text-left border-collapse text-xs min-w-[540px]">
            <thead>
              <tr className="bg-stone-50/80 border-b border-stone-100 text-[11px] uppercase tracking-wider text-stone-500">
                <th className="py-2.5 px-3.5 font-semibold">Guest / Stay</th>
                <th className="py-2.5 px-3.5 font-semibold">Room</th>
                <th className="py-2.5 px-3.5 font-semibold">Status</th>
                <th className="py-2.5 px-3.5 font-semibold">Expires</th>
                <th className="py-2.5 px-3.5 font-semibold text-right">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {invites.slice(0, 10).map((inv) => {
                const badge = INVITE_STATUS_STYLE[inv.status]
                return (
                  <tr key={inv.id} className="hover:bg-stone-50/50">
                    <td className="py-2.5 px-3.5">
                      <div className="font-semibold text-stone-900">
                        {inv.guestName || 'Open Guest Invite'}
                      </div>
                      {inv.stayLabel && (
                        <div className="text-[11px] text-stone-500">
                          {inv.stayLabel}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3.5 text-stone-600">
                      {inv.roomName || 'Any Room'}
                    </td>
                    <td className="py-2.5 px-3.5">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="py-2.5 px-3.5 text-stone-500 whitespace-nowrap">
                      {formatShortDate(inv.expiresAt)}
                    </td>
                    <td className="py-2.5 px-3.5 text-right">
                      {inv.status === 'ACTIVE' ? (
                        <button
                          type="button"
                          disabled={revokingId === inv.id}
                          onClick={() => handleRevoke(inv.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-semibold transition cursor-pointer disabled:opacity-50"
                        >
                          {revokingId === inv.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Ban className="w-3 h-3" />
                          )}
                          Revoke
                        </button>
                      ) : (
                        <span className="text-[11px] text-stone-400">—</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Generate Secret Invite Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 bg-black/55 backdrop-blur-xs z-60 flex items-center justify-center p-4"
          onClick={() => {
            if (!creating) setModalOpen(false)
          }}
        >
          <div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Generate secret review invite link"
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden focus:outline-none"
          >
            <div className="shrink-0 flex items-center justify-between px-5 py-4 border-b border-stone-100 bg-stone-50/70">
              <div>
                <h3 className="text-sm font-bold text-stone-900">
                  Invite Past Guest to Leave a Review
                </h3>
                <p className="text-[11px] text-stone-500">
                  Creates a private, single-use link that cannot be indexed by
                  search engines.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close review invite modal"
                disabled={creating}
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-200/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {generatedLink ? (
              <div className="p-5 space-y-4 text-xs overflow-y-auto">
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <Check className="w-4 h-4 text-emerald-700" />
                    Secret Review Link Ready!
                  </div>
                  <p className="text-[11px] text-emerald-800">
                    Copy this link now — for security, the secret token is only
                    shown once.
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                  <code className="text-[11px] text-stone-800 break-all select-all">
                    {generatedLink.url}
                  </code>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyText(generatedLink.url, 'link')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-semibold cursor-pointer"
                  >
                    {copyMode === 'link' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        Link Copied!
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy Secret Link
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const greeting = generatedLink.guestName
                        ? `Hi ${generatedLink.guestName}!`
                        : 'Hi!'
                      const msg = `${greeting} Thank you again for staying with us at Jenny's White Haven on Camotes Island. We'd love if you could share a short review of your stay using this private link: ${generatedLink.url}`
                      void handleCopyText(msg, 'message')
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 font-semibold cursor-pointer"
                  >
                    {copyMode === 'message' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        Message Copied!
                      </>
                    ) : (
                      <>
                        <MessageSquareShare className="w-3.5 h-3.5" />
                        Copy Messenger Invite
                      </>
                    )}
                  </button>
                </div>

                {copyMode === 'failed' && (
                  <p className="text-[11px] text-rose-600 font-medium">
                    Clipboard blocked — please select and copy the link above.
                  </p>
                )}

                <div className="flex justify-end pt-3 border-t border-stone-100">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleCreate}
                className="p-5 space-y-4 text-xs overflow-y-auto"
              >
                {error && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-medium"
                  >
                    {error}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="invite-guest-name"
                    className="block font-semibold text-stone-700 mb-1"
                  >
                    Guest Name (optional — pre-fills the form)
                  </label>
                  <input
                    id="invite-guest-name"
                    type="text"
                    maxLength={80}
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="e.g. Maria Santos"
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="invite-room-name"
                      className="block font-semibold text-stone-700 mb-1"
                    >
                      Room Stayed In (optional)
                    </label>
                    <select
                      id="invite-room-name"
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
                    >
                      <option value="">Any / Not specified</option>
                      {roomNames.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="invite-expiry"
                      className="block font-semibold text-stone-700 mb-1"
                    >
                      Link Expires In
                    </label>
                    <select
                      id="invite-expiry"
                      value={expiresInDays}
                      onChange={(e) => setExpiresInDays(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
                    >
                      <option value={7}>7 days</option>
                      <option value={14}>14 days</option>
                      <option value={30}>30 days</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="invite-stay-label"
                    className="block font-semibold text-stone-700 mb-1"
                  >
                    Stay Note (optional)
                  </label>
                  <input
                    id="invite-stay-label"
                    type="text"
                    maxLength={80}
                    value={stayLabel}
                    onChange={(e) => setStayLabel(e.target.value)}
                    placeholder="e.g. Family Getaway · March 2026"
                    className="w-full px-3 py-2 rounded-xl border border-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
                  />
                </div>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoApprove}
                    onChange={(e) => setAutoApprove(e.target.checked)}
                    className="mt-0.5 rounded border-stone-300 text-amber-800 focus:ring-amber-600"
                  />
                  <span>
                    <span className="font-semibold text-stone-800 block">
                      Publish immediately to &ldquo;Words From Our Guests&rdquo;
                    </span>
                    <span className="text-[11px] text-stone-500">
                      Uncheck if you want to approve the review before it goes
                      live.
                    </span>
                  </span>
                </label>

                <div className="flex justify-end gap-2 pt-3 border-t border-stone-100">
                  <button
                    type="button"
                    disabled={creating}
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-amber-800 hover:bg-amber-900 text-white font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {creating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Create Secret Link
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
