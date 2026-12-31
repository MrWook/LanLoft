// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import SeatingViewport from './SeatingViewport.vue'

// jsdom lays nothing out, so the area has no size and the view keeps the aspect ratio of the bounds
const bounds = { x: -55, y: -55, width: 1310, height: 2070 }

const renderViewport = () =>
  renderComponent(SeatingViewport, {
    props: { bounds },
    slots: {
      default: ({ viewBox }: { viewBox: string }) =>
        h('span', { 'data-testid': 'view-box' }, viewBox),
    },
  })

const viewBox = () =>
  screen.getByTestId('view-box').textContent.split(' ').map(Number)

describe('SeatingViewport', () => {
  it('should show the whole plan at first', () => {
    renderViewport()

    expect(viewBox()).toEqual([-55, -55, 1310, 2070])
  })

  it('should zoom in and out about the center and back to the whole plan', async () => {
    renderViewport()

    await userEvent.click(
      screen.getByRole('button', { name: 'pages.seating.zoomIn' }),
    )
    const [x, y, width, height] = viewBox()
    expect(width).toBeCloseTo(1310 / 1.5)
    expect(x + width / 2).toBeCloseTo(600)
    expect(y + height / 2).toBeCloseTo(980)

    await userEvent.click(
      screen.getByRole('button', { name: 'pages.seating.zoomOut' }),
    )
    expect(viewBox()[2]).toBeCloseTo(1310)

    await userEvent.click(
      screen.getByRole('button', { name: 'pages.seating.zoomIn' }),
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'pages.seating.fit' }),
    )
    expect(viewBox()).toEqual([-55, -55, 1310, 2070])
  })

  it('should not zoom out much further than the whole plan', async () => {
    renderViewport()

    for (let step = 0; step < 5; step += 1) {
      await userEvent.click(
        screen.getByRole('button', { name: 'pages.seating.zoomOut' }),
      )
    }

    expect(viewBox()[2]).toBeCloseTo(1310 * 1.2)
  })

  it('should center a point and zoom in on it', async () => {
    // calls the exposed focus like the page does for a found person
    const Wrapper = defineComponent({
      setup: () => {
        const viewport = ref<{
          focus: (point: { x: number; y: number }) => void
        } | null>(null)
        return () =>
          h('div', [
            h(
              SeatingViewport,
              { ref: viewport, bounds },
              {
                default: ({ viewBox: shown }: { viewBox: string }) =>
                  h('span', { 'data-testid': 'view-box' }, shown),
              },
            ),
            h(
              'button',
              { onClick: () => viewport.value?.focus({ x: 170, y: 245 }) },
              'focus',
            ),
          ])
      },
    })
    renderComponent(Wrapper)

    await userEvent.click(screen.getByRole('button', { name: 'focus' }))

    const [x, y, width, height] = viewBox()
    expect(width).toBe(500)
    expect(x + width / 2).toBeCloseTo(170)
    expect(y + height / 2).toBeCloseTo(245)
  })
})
