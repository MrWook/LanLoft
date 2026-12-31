// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { fireEvent, screen, waitFor } from '@testing-library/vue'
import renderComponent from '~~/tests/utils/renderComponent'
import ImageWithFallback from './ImageWithFallback.vue'

// VImg only starts loading once it is scrolled into view
class VisibleIntersectionObserver {
  unobserve = vi.fn()
  disconnect = vi.fn()
  takeRecords = vi.fn(() => [])

  constructor(
    private callback: (entries: Partial<IntersectionObserverEntry>[]) => void,
  ) {}

  observe(target: Element) {
    this.callback([{ isIntersecting: true, target }])
  }
}

const findImage = async (alt: string) => {
  // jsdom doesn't load images, so the <img> is the only thing showing the src
  let image: HTMLImageElement | null = null
  await waitFor(() => {
    image = document.querySelector<HTMLImageElement>(`img[alt="${alt}"]`)
    expect(image).not.toBeNull()
  })
  return image!
}

describe('ImageWithFallback', () => {
  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', VisibleIntersectionObserver)
  })

  it('should show the given image', async () => {
    renderComponent(ImageWithFallback, {
      attrs: { src: '/games/doom.png', alt: 'Doom' },
    })

    expect(await findImage('Doom')).toHaveAttribute('src', '/games/doom.png')
    expect(
      screen.queryByRole('img', { name: 'Image not available' }),
    ).not.toBeInTheDocument()
  })

  it('should show the fallback image when the image fails to load', async () => {
    renderComponent(ImageWithFallback, {
      attrs: { src: '/games/missing.png', alt: 'Missing' },
    })

    await fireEvent.error(await findImage('Missing'))

    expect(
      screen.getByRole('img', { name: 'Image not available' }),
    ).toBeInTheDocument()
    expect(await findImage('Image not available')).toHaveAttribute(
      'src',
      '/image-not-found.png',
    )
  })

  it('should take the fallback image from the runtime config', async () => {
    useRuntimeConfig().public.imageNotFound = '/custom-fallback.png'
    renderComponent(ImageWithFallback, {
      attrs: { src: '/games/missing.png', alt: 'Missing' },
    })

    await fireEvent.error(await findImage('Missing'))

    expect(await findImage('Image not available')).toHaveAttribute(
      'src',
      '/custom-fallback.png',
    )
  })

  it('should pass slots on to the image', async () => {
    renderComponent(ImageWithFallback, {
      attrs: { src: '/games/doom.png', alt: 'Doom' },
      slots: { default: () => h('span', 'Doom caption') },
    })

    expect(await screen.findByText('Doom caption')).toBeInTheDocument()
  })

  it('should pass named slots on to the image', async () => {
    renderComponent(ImageWithFallback, {
      attrs: { src: '/games/doom.png', alt: 'Doom' },
      slots: { placeholder: () => h('span', 'Loading Doom') },
    })

    expect(await screen.findByText('Loading Doom')).toBeInTheDocument()
  })
})
