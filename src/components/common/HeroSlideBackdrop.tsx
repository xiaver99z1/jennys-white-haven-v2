import type { CSSProperties } from 'react'
import {
  DEFAULT_HERO_IMAGE_FIT,
  DEFAULT_HERO_IMAGE_FOCAL_X,
  DEFAULT_HERO_IMAGE_FOCAL_Y,
  DEFAULT_HERO_IMAGE_ZOOM,
} from '#/lib/constants/cms'
import type { HeroSlideItem } from '#/types'

interface HeroSlideBackdropProps {
  slide: HeroSlideItem
  alt: string
  viewport: 'responsive' | 'desktop' | 'mobile'
  fetchPriority?: 'high' | 'auto' | 'low'
  loading?: 'eager' | 'lazy'
  sizes?: string
}

/**
 * Renders a crisp, non-pixelated hero slide background shared by both the
 * public HeroCarouselSection and the Admin Live Hero Canvas.
 *
 * When set to `contain` ("Fit Full Photo") or zoomed below 100%, a softly
 * blurred ambient copy of the same image fills the frame behind the crisp
 * foreground photo so wide property photos show completely on portrait mobile
 * screens without cropping or black letterbox bars.
 */
export function HeroSlideBackdrop({
  slide,
  alt,
  viewport,
  fetchPriority,
  loading,
  sizes,
}: HeroSlideBackdropProps) {
  if (!slide.image) {
    return (
      <div className="absolute inset-0 bg-gradient-to-br from-stone-800 via-stone-900 to-amber-950/80 pointer-events-none" />
    )
  }

  const desktopFit = slide.imageFit ?? DEFAULT_HERO_IMAGE_FIT
  const desktopZoom = slide.imageZoom ?? DEFAULT_HERO_IMAGE_ZOOM
  const desktopFocalX = slide.imageFocalX ?? DEFAULT_HERO_IMAGE_FOCAL_X
  const desktopFocalY = slide.imageFocalY ?? DEFAULT_HERO_IMAGE_FOCAL_Y

  const mobileFit = slide.mobileImageFit ?? DEFAULT_HERO_IMAGE_FIT
  const mobileZoom = slide.mobileImageZoom ?? DEFAULT_HERO_IMAGE_ZOOM
  const mobileFocalX = slide.mobileImageFocalX ?? DEFAULT_HERO_IMAGE_FOCAL_X
  const mobileFocalY = slide.mobileImageFocalY ?? DEFAULT_HERO_IMAGE_FOCAL_Y

  if (viewport === 'responsive') {
    const mobileIsContain = mobileFit === 'contain' || mobileZoom < 1
    const desktopIsContain = desktopFit === 'contain' || desktopZoom < 1
    const showBackdrop = mobileIsContain || desktopIsContain
    const backdropVisibilityClass =
      mobileIsContain && desktopIsContain
        ? 'block'
        : mobileIsContain
          ? 'block md:hidden'
          : 'hidden md:block'

    return (
      <>
        {showBackdrop && (
          <img
            src={slide.image}
            alt=""
            aria-hidden="true"
            decoding="async"
            loading={loading}
            sizes={sizes}
            className={`${backdropVisibilityClass} absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-55 brightness-75 pointer-events-none select-none`}
          />
        )}
        <img
          src={slide.image}
          alt={alt}
          fetchPriority={fetchPriority}
          loading={loading}
          decoding="async"
          sizes={sizes}
          style={
            {
              '--m-focal-x': `${mobileFocalX}%`,
              '--m-focal-y': `${mobileFocalY}%`,
              '--m-zoom': String(mobileZoom),
              '--d-focal-x': `${desktopFocalX}%`,
              '--d-focal-y': `${desktopFocalY}%`,
              '--d-zoom': String(desktopZoom),
            } as CSSProperties
          }
          className={`absolute inset-0 w-full h-full ${
            mobileIsContain ? 'object-contain' : 'object-cover'
          } ${
            desktopIsContain ? 'md:object-contain' : 'md:object-cover'
          } object-[var(--m-focal-x)_var(--m-focal-y)] md:object-[var(--d-focal-x)_var(--d-focal-y)] scale-[var(--m-zoom)] md:scale-[var(--d-zoom)] origin-[var(--m-focal-x)_var(--m-focal-y)] md:origin-[var(--d-focal-x)_var(--d-focal-y)] opacity-85 pointer-events-none select-none`}
        />
      </>
    )
  }

  const isMobile = viewport === 'mobile'
  const activeFit = isMobile ? mobileFit : desktopFit
  const activeZoom = isMobile ? mobileZoom : desktopZoom
  const activeFocalX = isMobile ? mobileFocalX : desktopFocalX
  const activeFocalY = isMobile ? mobileFocalY : desktopFocalY
  const isContain = activeFit === 'contain' || activeZoom < 1

  return (
    <>
      {isContain && (
        <img
          src={slide.image}
          alt=""
          aria-hidden="true"
          decoding="async"
          className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-55 brightness-75 pointer-events-none select-none"
        />
      )}
      <img
        src={slide.image}
        alt={alt}
        decoding="async"
        style={{
          objectPosition: `${activeFocalX}% ${activeFocalY}%`,
          transform: `scale(${activeZoom})`,
          transformOrigin: `${activeFocalX}% ${activeFocalY}%`,
        }}
        className={`absolute inset-0 w-full h-full ${
          isContain ? 'object-contain' : 'object-cover'
        } opacity-85 transition-transform duration-150 ease-out pointer-events-none select-none`}
      />
    </>
  )
}
