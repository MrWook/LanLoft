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
      screen.queryByRole('img', { name: 'imageNotAvailable' }),
    ).not.toBeInTheDocument()
  })

  it('should show the fallback image when the image fails to load', async () => {
    renderComponent(ImageWithFallback, {
      attrs: { src: '/games/missing.png', alt: 'Missing' },
    })

    await fireEvent.error(await findImage('Missing'))

    expect(
      screen.getByRole('img', { name: 'imageNotAvailable' }),
    ).toBeInTheDocument()
    expect(await findImage('imageNotAvailable')).toHaveAttribute(
      'src',
      '/image-not-found.png',
    )
  })

  it('should name the missing image in the alt of the fallback', async () => {
    renderComponent(ImageWithFallback, {
      attrs: { src: '/games/missing.png', alt: 'Missing' },
      global: {
        mocks: {
          $t: (key: string, params: { name: string }) =>
            `${key} ${params.name}`,
        },
      },
    })

    await fireEvent.error(await findImage('Missing'))

    expect(await findImage('imageNotAvailable Missing')).toBeInTheDocument()
  })

  it('should keep the fallback of a decorative image decorative', async () => {
    renderComponent(ImageWithFallback, {
      attrs: { src: '/games/missing.png', alt: '' },
    })

    await fireEvent.error(await findImage(''))

    await waitFor(() => {
      expect(
        document.querySelector('img[src="/image-not-found.png"]'),
      ).toHaveAttribute('alt', '')
    })
  })

  it('should take the fallback image from the runtime config', async () => {
    useRuntimeConfig().public.imageNotFound = '/custom-fallback.png'
    renderComponent(ImageWithFallback, {
      attrs: { src: '/games/missing.png', alt: 'Missing' },
    })

    await fireEvent.error(await findImage('Missing'))

    expect(await findImage('imageNotAvailable')).toHaveAttribute(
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
