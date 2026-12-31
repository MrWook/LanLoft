// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/vue'
import {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import { toDraft } from '~/utils/seating/draft'
import { moveElements, removeElements } from '~/utils/seating/editLayout'
import SeatingEditorCanvas from './SeatingEditorCanvas.vue'

const table = (id: number, y: number, seatId: number) => ({
  id,
  kind: SeatingElementKind.TABLE,
  label: '',
  x: 100,
  y,
  widthCm: 180,
  depthCm: 80,
  seats: [
    {
      id: seatId,
      side: SeatingSide.TOP,
      position: 0,
      label: String(seatId),
      occupant: null,
    },
  ],
})

const plan = toDraft({
  id: 5,
  name: 'Halle',
  widthCm: 1200,
  depthCm: 1960,
  isActive: false,
  version: 0,
  elements: [table(1, 100, 1), table(2, 400, 2)],
})

// jsdom lays nothing out, so the viewport shows one cm per pixel
const renderCanvas = (selectedKeys: string[] = []) =>
  renderComponent(SeatingEditorCanvas, { props: { plan, selectedKeys } })

const canvas = () => screen.getByTestId('seating-editor-canvas')

describe('SeatingEditorCanvas', () => {
  it('should select an element on press, and add one with shift', async () => {
    const view = renderCanvas()

    await fireEvent.pointerDown(screen.getByTestId('element-e1'), {
      pointerId: 1,
    })
    await fireEvent.pointerDown(screen.getByTestId('element-e2'), {
      pointerId: 2,
      shiftKey: true,
    })

    expect(view.emitted('select')).toEqual([
      ['e1', false],
      ['e2', true],
    ])
  })

  // a touch screen has no Shift key
  it('should add to the selection on every press and chair tap while selecting several', async () => {
    const view = renderCanvas(['e1'])
    const toggle = screen.getByTestId('seating-editor-multi-select')
    expect(toggle).toHaveAttribute('aria-pressed', 'false')

    await fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await fireEvent.pointerDown(screen.getByTestId('element-e2'), {
      pointerId: 1,
    })
    await fireEvent.pointerDown(screen.getByTestId('element-e1'), {
      pointerId: 2,
    })
    await fireEvent.click(screen.getByTestId('seat-2'))

    expect(view.emitted('select')).toEqual([
      ['e2', true],
      ['e1', true],
      ['e2', true],
    ])
    expect(view.emitted('clearSelection')).toBeUndefined()
  })

  it('should keep the selection when pressing one of its elements, to drag them all', async () => {
    const view = renderCanvas(['e1', 'e2'])

    await fireEvent.pointerDown(screen.getByTestId('element-e2'), {
      pointerId: 1,
    })

    expect(view.emitted('select')).toBeUndefined()
  })

  it('should move the dragged element by the pointer on the grid', async () => {
    const view = renderCanvas()

    await fireEvent.pointerDown(screen.getByTestId('element-e1'), {
      pointerId: 1,
      clientX: 10,
      clientY: 10,
    })
    await fireEvent.pointerMove(window, {
      pointerId: 1,
      clientX: 57,
      clientY: 22,
    })
    await fireEvent.pointerUp(window, { pointerId: 1 })
    await fireEvent.pointerMove(window, {
      pointerId: 1,
      clientX: 300,
      clientY: 300,
    })

    expect(view.emitted('change')).toEqual([
      [moveElements(plan, ['e1'], 47, 12), undefined, 'drag:1'],
    ])
    expect(plan.elements[0].x).toBe(100)
  })

  it('should drag the whole selection', async () => {
    const view = renderCanvas(['e1', 'e2'])

    await fireEvent.pointerDown(screen.getByTestId('element-e2'), {
      pointerId: 1,
      clientX: 0,
      clientY: 0,
    })
    await fireEvent.pointerMove(window, {
      pointerId: 1,
      clientX: 0,
      clientY: 100,
    })

    expect(view.emitted('change')).toEqual([
      [moveElements(plan, ['e1', 'e2'], 0, 100), undefined, 'drag:1'],
    ])
  })

  it('should nudge the selection by one grid step with the arrow keys', async () => {
    const view = renderCanvas(['e1'])

    await fireEvent.keyDown(canvas(), { key: 'ArrowRight' })
    await fireEvent.keyDown(canvas(), { key: 'ArrowUp' })

    expect(view.emitted('change')).toEqual([
      [moveElements(plan, ['e1'], 10, 0)],
      [moveElements(plan, ['e1'], 0, -10)],
    ])
  })

  it('should remove the selection with Delete', async () => {
    const view = renderCanvas(['e1'])

    await fireEvent.keyDown(canvas(), { key: 'Delete' })

    expect(view.emitted('change')).toEqual([[removeElements(plan, ['e1'])]])
  })

  it('should do nothing on keys without a selection', async () => {
    const view = renderCanvas()

    await fireEvent.keyDown(canvas(), { key: 'ArrowRight' })
    await fireEvent.keyDown(canvas(), { key: 'Delete' })

    expect(view.emitted('change')).toBeUndefined()
  })

  it('should clear the selection with Escape and a click into the hall', async () => {
    const view = renderCanvas(['e1'])

    await fireEvent.keyDown(canvas(), { key: 'Escape' })
    await fireEvent.click(canvas().querySelector('.seating-plan__hall')!)

    expect(view.emitted('clearSelection')).toEqual([[], []])
  })

  it('should keep the selection after dragging it', async () => {
    const view = renderCanvas(['e1'])

    await fireEvent.pointerDown(screen.getByTestId('element-e1'), {
      pointerId: 1,
      clientX: 0,
      clientY: 0,
    })
    await fireEvent.pointerMove(window, {
      pointerId: 1,
      clientX: 100,
      clientY: 0,
    })
    await fireEvent.pointerUp(window, { pointerId: 1 })
    await fireEvent.click(canvas().querySelector('.seating-plan__hall')!)

    expect(view.emitted('clearSelection')).toBeUndefined()
  })

  it('should select the table of a clicked chair', async () => {
    const view = renderCanvas()

    await fireEvent.click(screen.getByTestId('seat-2'))

    expect(view.emitted('select')).toEqual([['e2', false]])
    expect(view.emitted('clearSelection')).toBeUndefined()
  })

  it('should select an element also while the clock stands still as in the visual tests', async () => {
    vi.useFakeTimers({
      toFake: ['Date'],
      now: new Date('2019-11-22T13:00:00Z'),
    })
    try {
      const view = renderCanvas()

      await fireEvent.pointerDown(screen.getByTestId('element-e1'), {
        pointerId: 1,
      })

      expect(view.emitted('select')).toEqual([['e1', false]])
    } finally {
      vi.useRealTimers()
    }
  })
})
