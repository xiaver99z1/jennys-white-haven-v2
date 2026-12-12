import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { resolveDeniedRedirectPath } from '#/lib/constants/rbac'
import { getErrorMessage } from '#/lib/formatters'
import {
  getAdminReviewInvites,
  getAdminReviews,
} from '#/server/review-actions'
import { ReviewsManager } from '#/components/admin/reviews/ReviewsManager'

function AdminReviewsError({
  error,
  reset,
}: {
  error: unknown
  reset: () => void
}) {
  const router = useRouter()

  return (
    <div className="max-w-lg mx-auto my-12 bg-white rounded-2xl border border-rose-200 p-6 space-y-3 text-center">
      <h2 className="text-base font-bold text-stone-900">
        Unable to load Guest Reviews
      </h2>
      <p className="text-xs text-rose-600">
        {getErrorMessage(error, 'Failed to load guest reviews.')}
      </p>
      <button
        type="button"
        onClick={() => {
          void router.invalidate().finally(() => reset())
        }}
        className="px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-semibold cursor-pointer"
      >
        Retry
      </button>
    </div>
  )
}

export const Route = createFileRoute('/admin/reviews')({
  beforeLoad: ({ context }) => {
    const deniedTo = resolveDeniedRedirectPath(
      context.rbac,
      'page.reviews',
      'manage:cms',
    )
    if (deniedTo) throw redirect({ to: deniedTo })
  },
  loader: async () => {
    const [initialReviews, inviteData] = await Promise.all([
      getAdminReviews(),
      getAdminReviewInvites(),
    ])
    return {
      initialReviews,
      initialInvites: inviteData.invites,
      roomNames: inviteData.roomNames,
    }
  },
  head: () => ({
    meta: [{ title: "Guest Reviews | Jenny's White Haven" }],
  }),
  pendingComponent: () => (
    <div className="p-8 text-center text-sm text-stone-500">
      Loading guest reviews...
    </div>
  ),
  errorComponent: AdminReviewsError,
  component: AdminReviewsPage,
})

function AdminReviewsPage() {
  const { initialReviews, initialInvites, roomNames } = Route.useLoaderData()
  return (
    <ReviewsManager
      initialReviews={initialReviews}
      initialInvites={initialInvites}
      roomNames={roomNames}
    />
  )
}
