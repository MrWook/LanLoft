// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import useFaviconBadge from './useFaviconBadge'

// jsdom loads no images, so the fake reports a load as soon as it gets its source.
class LoadingImage {
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  set src(_value: string) {
    queueMicrotask(() => {
      this.onload?.()
    })
  }
}

const fillText = vi.fn<(text: string) => void>()

const iconHrefs = () =>
  [...document.querySelectorAll('link[rel~="icon"]')].map((link) => [
    link.getAttribute('href'),
    link.getAttribute('type'),
  ])

const settle = async () => {
  await nextTick()
  await new Promise((resolve) => setTimeout(resolve, 0))
}

describe('useFaviconBadge', () => {
  beforeEach(() => {
    document.head.innerHTML = `
      <link rel="icon" type="image/png" href="/favicon-32x32.png">
      <link rel="icon" type="image/x-icon" href="/favicon.ico">
      <link rel="apple-touch-icon" href="/apple-touch-icon-180x180.png">
    `
    vi.stubGlobal('Image', LoadingImage)
    fillText.mockReset()
    // jsdom has no canvas, so the spec gives it a context that only records the label.
    const context = {
      drawImage: vi.fn(),
      measureText: (text: string) => ({ width: text.length * 8 }),
      beginPath: vi.fn(),
      roundRect: vi.fn(),
      fill: vi.fn(),
      fillText,
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D,
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      'data:image/png;base64,badge',
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('leaves the icons alone without unread messages', async () => {
    const scope = effectScope()
    scope.run(() => {
      useFaviconBadge(ref(0))
    })
    await settle()

    expect(iconHrefs()).toEqual([
      ['/favicon-32x32.png', 'image/png'],
      ['/favicon.ico', 'image/x-icon'],
    ])
    scope.stop()
  })

  it('draws the count into every icon and restores them at 0', async () => {
    const count = ref(3)
    const scope = effectScope()
    scope.run(() => {
      useFaviconBadge(count)
    })
    await settle()

    expect(fillText).toHaveBeenLastCalledWith(
      '3',
      expect.any(Number),
      expect.any(Number),
    )
    expect(iconHrefs()).toEqual([
      ['data:image/png;base64,badge', 'image/png'],
      ['data:image/png;base64,badge', 'image/png'],
    ])

    count.value = 0
    await settle()

    expect(iconHrefs()).toEqual([
      ['/favicon-32x32.png', 'image/png'],
      ['/favicon.ico', 'image/x-icon'],
    ])
    scope.stop()
  })

  it('shows the cap like the menu badge above it', async () => {
    const scope = effectScope()
    scope.run(() => {
      useFaviconBadge(ref(11))
    })
    await settle()

    expect(fillText).toHaveBeenLastCalledWith(
      '10+',
      expect.any(Number),
      expect.any(Number),
    )
    scope.stop()
  })

  it('keeps the plain icon for a count that went back to 0 while the icon loaded', async () => {
    const count = ref(2)
    const scope = effectScope()
    scope.run(() => {
      useFaviconBadge(count)
    })
    count.value = 0
    await settle()

    expect(fillText).not.toHaveBeenCalled()
    expect(iconHrefs().at(0)).toEqual(['/favicon-32x32.png', 'image/png'])
    scope.stop()
  })

  it('restores the icons when it stops', async () => {
    const scope = effectScope()
    scope.run(() => {
      useFaviconBadge(ref(4))
    })
    await settle()

    scope.stop()

    expect(iconHrefs().at(1)).toEqual(['/favicon.ico', 'image/x-icon'])
  })
})
