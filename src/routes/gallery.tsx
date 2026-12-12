import { createFileRoute } from '@tanstack/react-router'
import { GalleryPageView } from '#/components/public/GalleryPageView'
import { PublicLayout } from '#/components/public/PublicLayout'
import { getPublicCmsSections } from '#/server/cms-actions'
import {
  buildPublicSeoHead,
  resolveCmsShareImage,
} from '#/lib/constants/seo'

export const Route = createFileRoute('/gallery')({
  loader: async () => {
    const sections = await getPublicCmsSections()
    return { sections }
  },
  head: ({ loaderData }) =>
    buildPublicSeoHead({
      title: "Photo Gallery | Jenny's White Haven",
      description:
        "Explore photos of Jenny's White Haven on Camotes Island, Cebu—our suites, living spaces, and coastal sanctuary.",
      path: '/gallery',
      image: resolveCmsShareImage(loaderData?.sections, ['gallery', 'story']),
    }),
  component: PublicGalleryPage,
})

function PublicGalleryPage() {
  const { sections } = Route.useLoaderData()
  const gallerySection = sections.find((s) => s.key === 'gallery')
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
      <GalleryPageView gallerySection={gallerySection} />
    </PublicLayout>
  )
}
