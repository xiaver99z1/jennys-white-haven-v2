import { createFileRoute } from '@tanstack/react-router'
import { ExploreGuideView } from '#/components/public/ExploreGuideView'
import { PublicLayout } from '#/components/public/PublicLayout'
import { getPublicCmsSections } from '#/server/cms-actions'
import {
  buildBreadcrumbJsonLd,
  buildPublicSeoHead,
  resolveCmsShareImage,
} from '#/lib/constants/seo'

export const Route = createFileRoute('/explore')({
  loader: async () => {
    const sections = await getPublicCmsSections()
    return { sections }
  },
  head: ({ loaderData }) =>
    buildPublicSeoHead({
      title:
        "Camotes Island Tourist Map & Travel Guide | Jenny's White Haven",
      description:
        "Explore Santiago White Beach, Lake Danao, Paraiso & Timubo Caves, Mangodlong Rock, and Tulang Diot on our interactive Camotes Island map from Jenny's White Haven.",
      path: '/explore',
      image: resolveCmsShareImage(loaderData?.sections, ['explore', 'hero']),
      jsonLd: [
        buildBreadcrumbJsonLd([
          { name: 'Home', path: '/' },
          { name: 'Explore Camotes Island', path: '/explore' },
        ]),
      ],
    }),
  component: ExploreCamotesPage,
})

function ExploreCamotesPage() {
  const { sections } = Route.useLoaderData()
  const exploreSection = sections.find((s) => s.key === 'explore')
  const aboutSection = sections.find((s) => s.key === 'about')
  const contactSection = sections.find((s) => s.key === 'contact')
  const brandingSection = sections.find((s) => s.key === 'branding')

  return (
    <PublicLayout
      contactSection={contactSection}
      brandingSection={brandingSection}
      showExploreLink={Boolean(exploreSection)}
      showAboutLink={Boolean(aboutSection)}
    >
      <ExploreGuideView
        exploreSection={exploreSection}
        resortAddress={contactSection?.metadata.address}
      />
    </PublicLayout>
  )
}
