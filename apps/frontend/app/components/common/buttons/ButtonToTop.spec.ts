// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { fireEvent, screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { VLayout } from 'vuetify/components'
import renderComponent from '~~/tests/utils/renderComponent'
import ButtonToTop from './ButtonToTop.vue'

// VLayoutItem only works inside a VLayout
const LayoutWithButton = defineComponent({
  setup: () => () => h(VLayout, () => h(ButtonToTop)),
})

const scrollWindowTo = async (scrollY: number) => {
  Object.defineProperty(window, 'scrollY', {
    value: scrollY,
    configurable: true,
  })
  await fireEvent.scroll(window)
}

const getButton = () =>
  screen.getByTestId('button-to-top-layout').querySelector('button')!

describe('ButtonToTop', () => {
  let scrollTo: ReturnType<typeof vi.fn>

  beforeEach(async () => {
    // jsdom has no scrolling, it only logs "Not implemented"
    scrollTo = vi.fn()
    vi.stubGlobal('scrollTo', scrollTo)
    await scrollWindowTo(0)
  })

  it('should hide the button at the top of the page', () => {
    renderComponent(LayoutWithButton)

    expect(getButton()).not.toBeVisible()
  })

  it.each([201, 1000])(
    'should show the button after scrolling down %ipx',
    async (scrollY) => {
      renderComponent(LayoutWithButton)

      await scrollWindowTo(scrollY)

      expect(getButton()).toBeVisible()
    },
  )

  it.each([50, 200])(
    'should keep the button hidden after scrolling down only %ipx',
    async (scrollY) => {
      renderComponent(LayoutWithButton)

      await scrollWindowTo(scrollY)

      expect(getButton()).not.toBeVisible()
    },
  )

  it('should hide the button again when scrolling back up', async () => {
    renderComponent(LayoutWithButton)
    await scrollWindowTo(500)
    expect(getButton()).toBeVisible()

    await scrollWindowTo(100)

    expect(getButton()).not.toBeVisible()
  })

  it('should be named for screen readers', async () => {
    renderComponent(LayoutWithButton)

    await scrollWindowTo(500)

    expect(screen.getByRole('button', { name: 'toTop' })).toBe(getButton())
  })

  it('should scroll smoothly to the top on click', async () => {
    renderComponent(LayoutWithButton)
    await scrollWindowTo(500)
    expect(getButton()).toBeVisible()

    await userEvent.click(getButton())

    expect(scrollTo).toHaveBeenCalledWith({
      top: 0,
      behavior: 'smooth',
    })
  })
})
