import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/vue'
import { afterEach, vi } from 'vitest'

// Component specs opt into jsdom with `// @vitest-environment jsdom`
if (typeof window !== 'undefined') {
  // jsdom lacks the observers and the viewport Vuetify components use
  class ObserverStub {
    observe = vi.fn()
    unobserve = vi.fn()
    disconnect = vi.fn()
    takeRecords = () => []
  }
  Object.assign(window, {
    ResizeObserver: ObserverStub,
    IntersectionObserver: ObserverStub,
    visualViewport: Object.assign(new EventTarget(), {
      width: window.innerWidth,
      height: window.innerHeight,
      offsetLeft: 0,
      offsetTop: 0,
      pageLeft: 0,
      pageTop: 0,
      scale: 1,
    }),
  })

  // jsdom answers matchMedia for a fixed width of 1024 pixels, while the specs resize the window through innerWidth.
  // Vuetify reads its breakpoints from matchMedia since 4.4, so the width queries go by innerWidth here.
  const jsdomMatchMedia = window.matchMedia.bind(window)
  window.matchMedia = (query: string) => {
    const list = jsdomMatchMedia(query)
    const widthQuery = /^\((min|max)-width:\s*(\d+(?:\.\d+)?)px\)$/.exec(
      query.trim(),
    )
    if (widthQuery) {
      const [, bound, pixels] = widthQuery
      Object.defineProperty(list, 'matches', {
        get: () =>
          bound === 'min'
            ? window.innerWidth >= Number(pixels)
            : window.innerWidth <= Number(pixels),
      })
    }
    return list
  }

  // jsdom has no layout, so it has no scrollIntoView either
  Element.prototype.scrollIntoView = vi.fn()

  // Vitest runs without globals, so Testing Library can't unmount on its own
  afterEach(() => {
    cleanup()
  })
}
