import { splitCmsEditorialBlocks } from '#/lib/cms-rich-text'
import {
  ABOUT_FLOAT_WIDTH_CLASSES,
  parseAboutConfig,
} from '#/lib/constants/cms'
import { usePublicEditMode } from '#/lib/public-edit-mode'
import {
  CmsRichText,
  EditableCmsImageButton,
  EditableCmsText,
} from '#/components/public/InlineCmsEditable'
import type { CmsSectionData } from '#/types'

interface AboutEditorialContentProps {
  aboutSection: CmsSectionData
  fallbackTitle: string
  imageLoading?: 'eager' | 'lazy'
  bannerSizes?: string
  inlineSizes?: string
  figureTestId?: string
  proseClassName?: string
  paragraphSpacingClassName?: string
}

/**
 * Shared editorial prose + paragraph-anchored photo renderer used by both the landing page
 * preview band and the dedicated `/about` page. Supports inline WYSIWYG editing and image replacement in Edit Mode.
 */
export function AboutEditorialContent({
  aboutSection,
  fallbackTitle,
  imageLoading = 'lazy',
  bannerSizes = '(min-width: 1024px) 1024px, 100vw',
  inlineSizes = '(min-width: 768px) 44vw, 100vw',
  figureTestId,
  proseClassName = 'text-base text-stone-700 leading-[1.8] whitespace-pre-line',
  paragraphSpacingClassName = 'space-y-5',
}: AboutEditorialContentProps) {
  const { isEditMode, canEditCmsSection } = usePublicEditMode()
  const { isHtml, blocks: paragraphs } = splitCmsEditorialBlocks(
    aboutSection.body,
  )
  const config = parseAboutConfig(aboutSection.metadata.aboutConfigJson, {
    totalParagraphs: paragraphs.length,
  })
  const imageUrl = aboutSection.images[0] ?? ''
  const headingTitle = aboutSection.title || fallbackTitle
  const safeParagraphIndex =
    paragraphs.length > 0
      ? Math.min(Math.max(0, config.paragraphIndex), paragraphs.length - 1)
      : 0

  const showBannerPhotoBeforeBody =
    Boolean(imageUrl) &&
    (config.placement === 'top' ||
      ((config.placement === 'left' || config.placement === 'right') &&
        paragraphs.length === 0))

  function renderEditorialPhoto(variant: 'banner' | 'inline') {
    if (!imageUrl) return null
    const isBanner = variant === 'banner'
    const floatClasses =
      config.placement === 'left'
        ? 'md:float-left md:mr-9 md:mb-5'
        : config.placement === 'right'
          ? 'md:float-right md:ml-9 md:mb-5'
          : ''

    return (
      <figure
        data-testid={figureTestId}
        data-placement={config.placement}
        data-paragraph-index={safeParagraphIndex}
        className={
          isBanner
            ? 'w-full mb-8 sm:mb-10'
            : `w-full ${ABOUT_FLOAT_WIDTH_CLASSES[config.imageWidth]} mb-6 ${floatClasses}`
        }
      >
        <div
          className={`relative w-full overflow-hidden rounded-3xl bg-stone-200 shadow-lg ${
            isBanner ? 'aspect-[16/9] sm:aspect-[21/9]' : 'aspect-[4/3]'
          }`}
        >
          <EditableCmsImageButton
            target={{ kind: 'image', sectionKey: 'about', imageIndex: 0 }}
            label="Replace About Us Photo"
            shortLabel="Replace Photo"
            currentImageUrl={imageUrl}
            adminLink={{ section: 'about', focus: 'editorial' }}
            className="absolute top-3 right-3 z-20"
          />
          <img
            src={imageUrl}
            alt={config.imageCaption || headingTitle}
            loading={imageLoading}
            decoding="async"
            sizes={isBanner ? bannerSizes : inlineSizes}
            className="w-full h-full object-cover"
          />
        </div>
        {config.imageCaption && (
          <figcaption className="mt-2.5 text-xs italic text-stone-500">
            {config.imageCaption}
          </figcaption>
        )}
      </figure>
    )
  }

  return (
    <>
      {showBannerPhotoBeforeBody && renderEditorialPhoto('banner')}

      {paragraphs.length > 0 ? (
        <EditableCmsText
          target={{ kind: 'field', sectionKey: 'about', field: 'body' }}
          label="About Us Story"
          value={aboutSection.body}
          rich
          multiline
          adminLink={{ section: 'about', focus: 'editorial' }}
        >
          <div className={`flow-root ${paragraphSpacingClassName}`}>
            {paragraphs.map((paragraph, idx) => {
              const showAnchoredPhotoHere =
                Boolean(imageUrl) &&
                (config.placement === 'left' || config.placement === 'right') &&
                safeParagraphIndex === idx

              return (
                <div key={idx} className="flow-root">
                  {showAnchoredPhotoHere && renderEditorialPhoto('inline')}
                  {isHtml ? (
                    <CmsRichText
                      value={paragraph}
                      className={proseClassName}
                    />
                  ) : (
                    <p className={proseClassName}>{paragraph}</p>
                  )}
                </div>
              )
            })}
          </div>
        </EditableCmsText>
      ) : isEditMode && canEditCmsSection('about') ? (
        <EditableCmsText
          target={{ kind: 'field', sectionKey: 'about', field: 'body' }}
          label="About Us Story"
          value=""
          rich
          multiline
          adminLink={{ section: 'about', focus: 'editorial' }}
        >
          <p className="text-sm italic text-stone-400">
            Click to add your About Us story...
          </p>
        </EditableCmsText>
      ) : null}

      {imageUrl &&
        config.placement === 'bottom' &&
        renderEditorialPhoto('banner')}
    </>
  )
}
