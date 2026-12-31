// @vitest-environment jsdom
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { fireEvent, screen } from '@testing-library/vue'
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

  it('should pass a tap on to the plan, also while the clock stands still as in the visual tests', async () => {
    // Vue skips a handler attached no earlier than the event, which a stopped clock makes every later one in its path
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2019-11-22T13:00:00Z'),
    })
    const onTap = vi.fn()
    try {
      renderComponent(SeatingViewport, {
        props: { bounds },
        slots: { default: () => h('button', { onClick: onTap }, 'chair') },
      })

      await userEvent.click(screen.getByRole('button', { name: 'chair' }))
    } finally {
      vi.useRealTimers()
    }

    expect(onTap).toHaveBeenCalledOnce()
  })

  it('should not count a drag that ends on the plan as a tap', async () => {
    // jsdom has no pointer capture
    HTMLElement.prototype.setPointerCapture = vi.fn()
    onTestFinished(() => {
      // @ts-expect-error -- removes the stub again
      delete HTMLElement.prototype.setPointerCapture
    })
    const onTap = vi.fn()
    renderComponent(SeatingViewport, {
      props: { bounds },
      slots: { default: () => h('button', { onClick: onTap }, 'chair') },
    })
    const chair = screen.getByRole('button', { name: 'chair' })

    await fireEvent.pointerDown(chair, { pointerId: 1, clientX: 0, clientY: 0 })
    await fireEvent.pointerMove(chair, {
      pointerId: 1,
      clientX: 40,
      clientY: 0,
    })
    await fireEvent.pointerUp(chair, { pointerId: 1 })
    await fireEvent.click(chair)
    await fireEvent.click(chair)

    // the click that ends the drag only
    expect(onTap).toHaveBeenCalledOnce()
  })

  it('should leave a plain wheel to the page and say how to zoom', async () => {
    renderViewport()
    const area = screen.getByTestId('seating-viewport')
    // the listeners attach once the area is mounted
    await nextTick()

    // a screen reader announces what changes inside a live region that is already there
    const status = screen.getByRole('status')
    expect(status).toBeEmptyDOMElement()

    const event = new WheelEvent('wheel', {
      deltaY: -100,
      cancelable: true,
    })
    area.dispatchEvent(event)
    await nextTick()

    expect(event.defaultPrevented).toBe(false)
    expect(viewBox()).toEqual([-55, -55, 1310, 2070])
    expect(status).toHaveTextContent('pages.seating.wheelHint')
  })

  it.each([
    ['Ctrl', { ctrlKey: true }],
    ['Cmd', { metaKey: true }],
  ])('should zoom with %s and the wheel', async (_key, modifier) => {
    renderViewport()
    const area = screen.getByTestId('seating-viewport')
    // the listeners attach once the area is mounted
    await nextTick()

    const event = new WheelEvent('wheel', {
      deltaY: -100,
      cancelable: true,
      ...modifier,
    })
    area.dispatchEvent(event)
    await nextTick()

    expect(event.defaultPrevented).toBe(true)
    expect(viewBox()[2]).toBeLessThan(1310)
    expect(
      screen.queryByTestId('seating-viewport-hint'),
    ).not.toBeInTheDocument()
  })

  it('should leave one finger to the page and say to use two', async () => {
    renderViewport()
    const area = screen.getByTestId('seating-viewport')
    // the listeners attach once the area is mounted
    await nextTick()

    await fireEvent.pointerDown(area, {
      pointerId: 1,
      pointerType: 'touch',
      clientX: 0,
      clientY: 0,
    })
    await fireEvent.pointerMove(area, {
      pointerId: 1,
      pointerType: 'touch',
      clientX: 0,
      clientY: 80,
    })
    expect(viewBox()).toEqual([-55, -55, 1310, 2070])

    // the browser scrolls the page with the finger
    await fireEvent.pointerCancel(area, { pointerId: 1, pointerType: 'touch' })

    expect(screen.getByTestId('seating-viewport-hint')).toHaveTextContent(
      'pages.seating.touchHint',
    )
  })

  it('should keep two fingers from scrolling the page', async () => {
    renderViewport()
    const area = screen.getByTestId('seating-viewport')
    // the listeners attach once the area is mounted
    await nextTick()
    const touch = (count: number) => {
      const event = new Event('touchmove', { cancelable: true })
      Object.defineProperty(event, 'touches', {
        value: Array.from({ length: count }),
      })
      area.dispatchEvent(event)
      return event.defaultPrevented
    }

    expect(touch(1)).toBe(false)
    expect(touch(2)).toBe(true)
  })

  it('should move the plan with two fingers that move together', async () => {
    renderViewport()
    const area = screen.getByTestId('seating-viewport')
    // the listeners attach once the area is mounted
    await nextTick()
    const touch = { pointerType: 'touch' }

    await fireEvent.pointerDown(area, {
      ...touch,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
    })
    await fireEvent.pointerDown(area, {
      ...touch,
      pointerId: 2,
      clientX: 100,
      clientY: 0,
    })
    await fireEvent.pointerMove(area, {
      ...touch,
      pointerId: 1,
      clientX: 25,
      clientY: -50,
    })
    await fireEvent.pointerMove(area, {
      ...touch,
      pointerId: 2,
      clientX: 125,
      clientY: -50,
    })

    // The fingers end as far apart as they started, 25 px right and 50 px up. The scale is 1 px per cm without a
    // size, so the plan moved with them by as many cm.
    const [x, y, width, height] = viewBox()
    expect(width).toBeCloseTo(1310)
    expect(x + width / 2).toBeCloseTo(600 - 25)
    expect(y + height / 2).toBeCloseTo(980 + 50)
  })

  it('should pinch from where a finger moved before the second one came', async () => {
    renderViewport()
    const area = screen.getByTestId('seating-viewport')
    // the listeners attach once the area is mounted
    await nextTick()
    const touch = { pointerType: 'touch' }

    await fireEvent.pointerDown(area, {
      ...touch,
      pointerId: 1,
      clientX: 0,
      clientY: 0,
    })
    // too short a way for the browser to scroll the page, so the finger stays
    await fireEvent.pointerMove(area, {
      ...touch,
      pointerId: 1,
      clientX: 0,
      clientY: 10,
    })
    await fireEvent.pointerDown(area, {
      ...touch,
      pointerId: 2,
      clientX: 100,
      clientY: 10,
    })
    await fireEvent.pointerMove(area, {
      ...touch,
      pointerId: 1,
      clientX: 25,
      clientY: -40,
    })
    await fireEvent.pointerMove(area, {
      ...touch,
      pointerId: 2,
      clientX: 125,
      clientY: -40,
    })

    // the fingers end as far apart as they were once both were down, so the plan only moved
    const [x, y, width, height] = viewBox()
    expect(width).toBeCloseTo(1310)
    expect(x + width / 2).toBeCloseTo(600 - 25)
    expect(y + height / 2).toBeCloseTo(980 + 50)
  })
})
