import { createFileRoute } from '@tanstack/react-router'
import { ExploreGuideView } from '#/components/public/ExploreGuideView'
import { PublicLayout } from '#/components/public/PublicLayout'
import { getPublicCmsSections } from '#/server/cms-actions'
import {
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
      title: "Explore Camotes | Jenny's White Haven",
      description:
        "Discover the best beaches, caves, lakes, and viewpoints on Camotes Island, Cebu during your stay at Jenny's White Haven.",
      path: '/explore',
      image: resolveCmsShareImage(loaderData?.sections, ['explore', 'hero']),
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
