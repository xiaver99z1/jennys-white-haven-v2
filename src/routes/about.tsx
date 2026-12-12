import { createFileRoute } from '@tanstack/react-router'
import { AboutPageView } from '#/components/public/AboutPageView'
import { PublicLayout } from '#/components/public/PublicLayout'
import {
  buildPublicSeoHead,
  resolveCmsShareImage,
} from '#/lib/constants/seo'
import { getPublicCmsSections } from '#/server/cms-actions'

export const Route = createFileRoute('/about')({
  loader: async () => {
    const sections = await getPublicCmsSections()
    return { sections }
  },
  head: ({ loaderData }) =>
    buildPublicSeoHead({
      title: "About Us | Jenny's White Haven",
      description:
        "Learn the story and hospitality ethos behind Jenny's White Haven, a calm boutique staycation sanctuary on Camotes Island, Cebu.",
      path: '/about',
      image: resolveCmsShareImage(loaderData?.sections, ['about', 'story']),
    }),
  component: AboutPage,
})

function AboutPage() {
  const { sections } = Route.useLoaderData()
  const aboutSection = sections.find((s) => s.key === 'about')
  const exploreSection = sections.find((s) => s.key === 'explore')
  const contactSection = sections.find((s) => s.key === 'contact')
  const brandingSection = sections.find((s) => s.key === 'branding')

  return (
    <PublicLayout
      contactSection={contactSection}
      brandingSection={brandingSection}
      showExploreLink={Boolean(exploreSection)}
      showAboutLink={Boolean(aboutSection)}
    >
      <AboutPageView aboutSection={aboutSection} />
    </PublicLayout>
  )
}
