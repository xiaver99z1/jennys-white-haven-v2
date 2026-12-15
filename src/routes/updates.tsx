import { createFileRoute } from '@tanstack/react-router'
import { PublicLayout } from '#/components/public/PublicLayout'
import { UpdatesChangelogView } from '#/components/public/UpdatesChangelogView'
import {
  APP_AUTHOR,
  CURRENT_APP_VERSION,
} from '#/lib/constants/releases'
import {
  buildPublicSeoHead,
  resolveCmsShareImage,
} from '#/lib/constants/seo'
import { getPublicCmsSections } from '#/server/cms-actions'

export const Route = createFileRoute('/updates')({
  loader: async () => {
    const sections = await getPublicCmsSections()
    return { sections }
  },
  head: ({ loaderData }) =>
    buildPublicSeoHead({
      title: `What's New (v${CURRENT_APP_VERSION}) | Jenny's White Haven`,
      description: `Version history, new features, and development changelog for Jenny's White Haven — designed and developed by ${APP_AUTHOR.name}.`,
      path: '/updates',
      image: resolveCmsShareImage(loaderData?.sections, ['hero', 'story']),
    }),
  component: UpdatesPage,
})

function UpdatesPage() {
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
      <UpdatesChangelogView />
    </PublicLayout>
  )
}
