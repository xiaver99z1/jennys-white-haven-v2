import { createFileRoute } from '@tanstack/react-router'
import { PublicLayout } from '#/components/public/PublicLayout'
import { ReviewsPageView } from '#/components/public/ReviewsPageView'
import { getPublicCmsSections } from '#/server/cms-actions'
import { getPublicReviews } from '#/server/review-actions'
import {
  buildBreadcrumbJsonLd,
  buildLodgingBusinessJsonLd,
  buildPublicSeoHead,
  resolveCmsShareImage,
} from '#/lib/constants/seo'

export const Route = createFileRoute('/reviews')({
  loader: async () => {
    const [sections, summary] = await Promise.all([
      getPublicCmsSections(),
      getPublicReviews(),
    ])
    return { sections, summary }
  },
  head: ({ loaderData }) =>
    buildPublicSeoHead({
      title:
        "Verified Guest Reviews — Camotes Island Staycation | Jenny's White Haven",
      description:
        "Read verified guest reviews and ratings from stays at Jenny's White Haven in Santiago Bay, Camotes Island, Cebu, or share your own staycation experience.",
      path: '/reviews',
      image: resolveCmsShareImage(loaderData?.sections, ['hero', 'story']),
      jsonLd: [
        buildLodgingBusinessJsonLd({
          sections: loaderData?.sections,
          reviewsSummary: loaderData?.summary,
        }),
        buildBreadcrumbJsonLd([
          { name: 'Home', path: '/' },
          { name: 'Guest Reviews', path: '/reviews' },
        ]),
      ],
    }),
  component: PublicReviewsPage,
})

function PublicReviewsPage() {
  const { sections, summary } = Route.useLoaderData()
  const contactSection = sections.find((s) => s.key === 'contact')
  const brandingSection = sections.find((s) => s.key === 'branding')
  const showExploreLink = sections.some((s) => s.key === 'explore')
  const showAboutLink = sections.some((s) => s.key === 'about')

  return (
    <PublicLayout
      contactSection={contactSection}
      brandingSection={brandingSection}
      showExploreLink={showExploreLink}
      showAboutLink={showAboutLink}
    >
      <ReviewsPageView summary={summary} />
    </PublicLayout>
  )
}
