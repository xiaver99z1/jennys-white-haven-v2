import { useState } from 'react'
import type { FormEvent } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Star,
} from 'lucide-react'
import { PublicLayout } from '#/components/public/PublicLayout'
import {
  FieldError,
  getFieldValidationClass,
} from '#/components/common/FormFieldError'
import { REVIEW_RATING_LABELS } from '#/lib/constants/labels'
import { buildPublicSeoHead } from '#/lib/constants/seo'
import { getErrorMessage } from '#/lib/formatters'
import {
  hasFieldErrors,
  validateLocationField,
  validatePersonName,
  validateTextField,
} from '#/lib/validation'
import { getPublicCmsSections } from '#/server/cms-actions'
import {
  submitInvitedReview,
  validateReviewInviteToken,
} from '#/server/review-actions'

export const Route = createFileRoute('/review-invite/$token')({
  loader: async ({ params }) => {
    const [invite, sections] = await Promise.all([
      validateReviewInviteToken({ data: { token: params.token } }),
      getPublicCmsSections(),
    ])
    return { invite, sections, token: params.token }
  },
  head: () => ({
    ...buildPublicSeoHead({
      title: "Share Your Stay Review | Jenny's White Haven",
      description:
        "Private guest review invitation for Jenny's White Haven on Camotes Island, Cebu.",
      noIndex: true,
    }),
    meta: [
      ...buildPublicSeoHead({
        title: "Share Your Stay Review | Jenny's White Haven",
        description:
          "Private guest review invitation for Jenny's White Haven on Camotes Island, Cebu.",
        noIndex: true,
      }).meta,
      { name: 'referrer', content: 'no-referrer' },
    ],
  }),
  component: SecretReviewInvitePage,
})

function SecretReviewInvitePage() {
  const { invite, sections, token } = Route.useLoaderData()
  const contact = sections.find((s) => s.key === 'contact')
  const branding = sections.find((s) => s.key === 'branding')
  const showExploreLink = sections.some((s) => s.key === 'explore')
  const showAboutLink = sections.some((s) => s.key === 'about')

  const [guestName, setGuestName] = useState(invite.guestName ?? '')
  const [guestLocation, setGuestLocation] = useState('')
  const [rating, setRating] = useState<number>(5)
  const [hoverRating, setHoverRating] = useState<number | null>(null)
  const [title, setTitle] = useState('')
  const [comment, setComment] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{
    guestName?: string | null
    guestLocation?: string | null
    title?: string | null
    comment?: string | null
  }>({})
  const [submittedStatus, setSubmittedStatus] = useState<string | null>(null)

  const displayRating = hoverRating ?? rating
  const ratingLabel = REVIEW_RATING_LABELS[displayRating] ?? ''

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    const nextErrors = {
      guestName: validatePersonName(guestName, {
        label: 'Your name',
        maxLength: 80,
      }),
      guestLocation: guestLocation.trim()
        ? validateLocationField(guestLocation)
        : null,
      title: title.trim()
        ? validateTextField(title, {
            label: 'Headline',
            maxLength: 100,
          })
        : null,
      comment: validateTextField(comment, {
        label: 'Your review',
        required: true,
        minLength: 10,
        maxLength: 1500,
      }),
    }
    setFieldErrors(nextErrors)
    if (hasFieldErrors(nextErrors)) return

    setSubmitting(true)
    try {
      const res = await submitInvitedReview({
        data: {
          token,
          guestName: guestName.trim(),
          guestLocation: guestLocation.trim() || undefined,
          roomName: invite.roomName ?? undefined,
          rating,
          title: title.trim() || undefined,
          comment: comment.trim(),
        },
      })
      setSubmittedStatus(res.status)
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to submit your review.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <PublicLayout
      contactSection={contact}
      brandingSection={branding}
      showExploreLink={showExploreLink}
      showAboutLink={showAboutLink}
      disableAnalytics
    >
      <section className="max-w-2xl mx-auto px-6 py-14 sm:py-20">
        {submittedStatus ? (
          <div className="bg-white rounded-3xl border border-stone-200/80 shadow-sm p-8 sm:p-10 text-center space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <p className="text-[11px] uppercase tracking-[0.24em] text-amber-800 font-semibold">
                Thank You
              </p>
              <h1 className="text-3xl font-serif text-stone-900">
                We Truly Appreciate Your Words
              </h1>
              <p className="text-sm text-stone-600 leading-relaxed max-w-md mx-auto">
                {submittedStatus === 'APPROVED'
                  ? "Your review is now live in Words From Our Guests! Thank you for sharing your Camotes Island experience at Jenny's White Haven."
                  : "Your review has been received and will appear on our website once our host publishes it. Thank you for staying at Jenny's White Haven."}
              </p>
            </div>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <Link
                to="/reviews"
                className="px-6 py-3 rounded-full bg-stone-900 text-[#FAF8F4] text-xs uppercase tracking-[0.18em] font-semibold hover:bg-amber-900 transition"
              >
                View Guest Reviews
              </Link>
              <Link
                to="/"
                className="px-6 py-3 rounded-full border border-stone-300 text-stone-800 text-xs uppercase tracking-[0.18em] font-semibold hover:bg-stone-100 transition"
              >
                Return Home
              </Link>
            </div>
          </div>
        ) : !invite.valid ? (
          <div className="bg-white rounded-3xl border border-stone-200/80 shadow-sm p-8 sm:p-10 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 mx-auto flex items-center justify-center">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-serif text-stone-900">
              {invite.reason === 'used'
                ? 'This Review Link Has Already Been Used'
                : invite.reason === 'expired'
                  ? 'This Review Link Has Expired'
                  : 'Invalid Review Invitation Link'}
            </h1>
            <p className="text-sm text-stone-600 max-w-md mx-auto leading-relaxed">
              {invite.reason === 'used'
                ? 'Thank you! A verified guest review has already been submitted with this private link.'
                : 'Please reach out to our host if you need a fresh invitation link to share your stay experience.'}
            </p>
            <div className="pt-2">
              <Link
                to="/reviews"
                className="inline-flex items-center px-6 py-3 rounded-full bg-stone-900 text-[#FAF8F4] text-xs uppercase tracking-[0.18em] font-semibold hover:bg-amber-900 transition"
              >
                Read Guest Reviews
              </Link>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-stone-200/80 shadow-sm overflow-hidden">
            <div className="px-7 sm:px-9 pt-8 pb-6 border-b border-stone-100 bg-[#FAF8F4]/70 space-y-2.5">
              <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.24em] text-amber-800 font-semibold">
                <ShieldCheck className="w-4 h-4" />
                Private Guest Review Invitation
              </div>
              <h1 className="text-3xl sm:text-4xl font-serif text-stone-900 leading-tight">
                Share Your Stay Experience
              </h1>
              <p className="text-sm text-stone-600 leading-relaxed">
                Thank you for unwinding with us at Jenny&apos;s White Haven on
                Camotes Island. Your honest reflection helps future guests
                discover our coastal sanctuary.
              </p>
              {(invite.roomName || invite.stayLabel) && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {invite.roomName && (
                    <span className="px-3 py-1 rounded-full bg-white border border-stone-200 text-xs font-medium text-stone-700">
                      Room: {invite.roomName}
                    </span>
                  )}
                  {invite.stayLabel && (
                    <span className="px-3 py-1 rounded-full bg-white border border-stone-200 text-xs font-medium text-stone-700">
                      {invite.stayLabel}
                    </span>
                  )}
                </div>
              )}
            </div>

            <form
              onSubmit={handleSubmit}
              noValidate
              className="p-7 sm:p-9 space-y-6"
            >
              {error && (
                <div
                  role="alert"
                  className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium"
                >
                  {error}
                </div>
              )}

              {/* Star Rating */}
              <div className="space-y-2">
                <span className="block text-xs uppercase tracking-[0.18em] font-semibold text-stone-600">
                  Overall Rating
                </span>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const filled = star <= displayRating
                    return (
                      <button
                        key={star}
                        type="button"
                        aria-label={`Rate ${star} out of 5 stars`}
                        onMouseEnter={() => setHoverRating(star)}
                        onMouseLeave={() => setHoverRating(null)}
                        onClick={() => setRating(star)}
                        className="p-1 rounded-lg transition hover:scale-110 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-700/50"
                      >
                        <Star
                          className={`w-8 h-8 transition ${
                            filled
                              ? 'fill-amber-600 text-amber-600'
                              : 'text-stone-300'
                          }`}
                        />
                      </button>
                    )
                  })}
                  {ratingLabel && (
                    <span className="ml-2 text-xs font-semibold text-amber-900">
                      {ratingLabel}
                    </span>
                  )}
                </div>
              </div>

              {/* Guest Name & Location */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="invited-guest-name"
                    className="block text-xs font-semibold text-stone-700 mb-1.5"
                  >
                    Your Name
                  </label>
                  <input
                    id="invited-guest-name"
                    type="text"
                    required
                    maxLength={80}
                    value={guestName}
                    onChange={(e) => {
                      setGuestName(e.target.value)
                      if (fieldErrors.guestName) {
                        setFieldErrors((prev) => ({ ...prev, guestName: null }))
                      }
                    }}
                    placeholder="e.g. Maria Santos"
                    className={getFieldValidationClass(
                      'w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-600/20 focus:border-amber-700',
                      Boolean(fieldErrors.guestName),
                    )}
                  />
                  <FieldError message={fieldErrors.guestName} />
                </div>

                <div>
                  <label
                    htmlFor="invited-guest-location"
                    className="block text-xs font-semibold text-stone-700 mb-1.5"
                  >
                    Where are you from? (optional)
                  </label>
                  <input
                    id="invited-guest-location"
                    type="text"
                    maxLength={80}
                    value={guestLocation}
                    onChange={(e) => {
                      setGuestLocation(e.target.value)
                      if (fieldErrors.guestLocation) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          guestLocation: null,
                        }))
                      }
                    }}
                    placeholder="e.g. Cebu City, Philippines"
                    className={getFieldValidationClass(
                      'w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-600/20 focus:border-amber-700',
                      Boolean(fieldErrors.guestLocation),
                    )}
                  />
                  <FieldError message={fieldErrors.guestLocation} />
                </div>
              </div>

              {/* Optional Headline */}
              <div>
                <label
                  htmlFor="invited-review-title"
                  className="block text-xs font-semibold text-stone-700 mb-1.5"
                >
                  Short Headline (optional)
                </label>
                <input
                  id="invited-review-title"
                  type="text"
                  maxLength={100}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Peaceful family getaway near Santiago Bay"
                  className={getFieldValidationClass(
                    'w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-600/20 focus:border-amber-700',
                    Boolean(fieldErrors.title),
                  )}
                />
                <FieldError message={fieldErrors.title} />
              </div>

              {/* Review Comment */}
              <div>
                <label
                  htmlFor="invited-review-comment"
                  className="block text-xs font-semibold text-stone-700 mb-1.5"
                >
                  Your Review
                </label>
                <textarea
                  id="invited-review-comment"
                  rows={5}
                  required
                  maxLength={1500}
                  value={comment}
                  onChange={(e) => {
                    setComment(e.target.value)
                    if (fieldErrors.comment) {
                      setFieldErrors((prev) => ({ ...prev, comment: null }))
                    }
                  }}
                  placeholder="Tell future travelers what you enjoyed most about your stay, room comfort, hospitality, or location..."
                  className={getFieldValidationClass(
                    'w-full px-3.5 py-2.5 rounded-xl border border-stone-200 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-amber-600/20 focus:border-amber-700',
                    Boolean(fieldErrors.comment),
                  )}
                />
                <FieldError message={fieldErrors.comment} />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-full bg-stone-900 hover:bg-amber-900 text-[#FAF8F4] text-xs uppercase tracking-[0.2em] font-semibold transition cursor-pointer disabled:opacity-50"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {submitting ? 'Submitting Review...' : 'Submit Guest Review'}
              </button>
            </form>
          </div>
        )}
      </section>
    </PublicLayout>
  )
}
