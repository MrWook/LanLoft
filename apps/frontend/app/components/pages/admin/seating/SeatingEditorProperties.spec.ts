// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import { type DraftPlan, toDraft } from '~/utils/seating/draft'
import {
  duplicateElements,
  removeElements,
  renameSeat,
  resizeElement,
  rotateElement,
  setSeatCount,
} from '~/utils/seating/editLayout'
import SeatingEditorProperties from './SeatingEditorProperties.vue'

const seat = (id: number, side: SeatingSide, position: number) => ({
  id,
  side,
  position,
  label: String(id),
  occupant:
    id === 2
      ? { id: 7, username: 'anna', nickname: null, clanTag: null }
      : null,
})

const plan = toDraft({
  id: 5,
  name: 'Halle',
  widthCm: 1200,
  depthCm: 1960,
  isActive: false,
  version: 0,
  elements: [
    {
      id: 1,
      kind: SeatingElementKind.TABLE,
      label: '',
      x: 100,
      y: 100,
      widthCm: 180,
      depthCm: 80,
      seats: [
        seat(1, SeatingSide.TOP, 0),
        seat(2, SeatingSide.BOTTOM, 0),
        seat(3, SeatingSide.BOTTOM, 1),
      ],
    },
    {
      id: 2,
      kind: SeatingElementKind.AREA,
      label: 'Bühne',
      x: 0,
      y: 1800,
      widthCm: 1200,
      depthCm: 160,
      seats: [],
    },
  ],
})

const renderProperties = (selectedKeys: string[]) =>
  renderComponent(SeatingEditorProperties, { props: { plan, selectedKeys } })

const field = (label: string) =>
  screen.getByLabelText(`pages.seatingEditor.properties.${label}`)

const button = (name: string) =>
  screen.getByRole('button', { name: `pages.seatingEditor.properties.${name}` })

const lastChange = (view: ReturnType<typeof renderProperties>) => {
  const changes = view.emitted<[DraftPlan, string[]?]>('change')
  return changes[changes.length - 1]
}

describe('SeatingEditorProperties', () => {
  it('should explain how to select without a selection', () => {
    renderProperties([])

    expect(
      screen.getByText('pages.seatingEditor.properties.noSelection'),
    ).toBeInTheDocument()
  })

  it('should resize the selected table', async () => {
    const view = renderProperties(['e1'])
    expect(field('width')).toHaveValue(180)

    await userEvent.clear(field('width'))
    await userEvent.type(field('width'), '200')

    expect(lastChange(view)).toEqual([
      resizeElement(plan, 'e1', { widthCm: 200, depthCm: 80 }),
      undefined,
      'size:e1',
    ])
  })

  it('should turn the selected table', async () => {
    const view = renderProperties(['e1'])

    await userEvent.click(button('rotate'))

    expect(lastChange(view)).toEqual([rotateElement(plan, 'e1')])
  })

  it('should not turn an element that would no longer fit the hall', async () => {
    // Turned, the stage of 1200 cm would reach past the back wall of a hall 1100 cm deep.
    const view = renderComponent(SeatingEditorProperties, {
      props: {
        plan: { ...plan, depthCm: 1100, elements: [plan.elements[1]] },
        selectedKeys: ['e2'],
      },
    })

    expect(button('rotate')).toBeDisabled()
    expect(screen.getByTestId('seating-rotate-too-big')).toHaveTextContent(
      'pages.seatingEditor.properties.rotateTooBig',
    )
    await userEvent.click(button('rotate'), { pointerEventsCheck: 0 })
    expect(view.emitted('change')).toBeUndefined()
  })

  it('should set the chairs of a side', async () => {
    const view = renderProperties(['e1'])
    expect(field('sides.bottom')).toHaveValue(2)
    expect(field('sides.left')).toHaveValue(0)

    await userEvent.clear(field('sides.left'))
    await userEvent.type(field('sides.left'), '3')

    // the new chairs are numbered on from the highest number
    const [changed] = lastChange(view)
    expect(
      changed.elements[0].seats
        .filter(({ side }) => side === SeatingSide.LEFT)
        .map(({ position, label }) => [position, label]),
    ).toEqual([
      [0, '4'],
      [1, '5'],
      [2, '6'],
    ])
    expect(changed.elements[0].seats).toHaveLength(
      setSeatCount(plan, 'e1', SeatingSide.LEFT, 3).elements[0].seats.length,
    )
  })

  it('should rename a chair and say who sits on it', async () => {
    const view = renderProperties(['e1'])
    const labels = within(screen.getByTestId('seat-labels'))
    expect(labels.getByDisplayValue('2')).toBeInTheDocument()
    expect(labels.getByText('anna')).toBeInTheDocument()

    await userEvent.type(labels.getByDisplayValue('3'), 'A')

    expect(lastChange(view)).toEqual([
      renameSeat(plan, 's3', '3A'),
      undefined,
      'seat:s3',
    ])
  })

  it('should mark both chairs that have the same label', async () => {
    renderComponent(SeatingEditorProperties, {
      props: { plan: renameSeat(plan, 's3', '1'), selectedKeys: ['e1'] },
    })

    expect(
      await screen.findAllByText('pages.seatingEditor.properties.labelTaken'),
    ).toHaveLength(2)
  })

  it('should mark an empty label', async () => {
    renderComponent(SeatingEditorProperties, {
      props: { plan: renameSeat(plan, 's3', ' '), selectedKeys: ['e1'] },
    })

    expect(
      await screen.findByText('pages.seatingEditor.properties.labelRequired'),
    ).toBeInTheDocument()
  })

  it('should duplicate the selection and select the copy', async () => {
    const view = renderProperties(['e1'])

    await userEvent.click(button('duplicate'))

    const duplicated = duplicateElements(plan, ['e1'])
    const [changed, selectedKeys] = lastChange(view)
    expect(changed.elements).toHaveLength(3)
    expect(changed.elements[2]).toMatchObject({
      x: duplicated.plan.elements[2].x,
      y: duplicated.plan.elements[2].y,
    })
    expect(selectedKeys).toEqual([changed.elements[2].key])
  })

  it('should remove the selection', async () => {
    const view = renderProperties(['e1'])

    await userEvent.click(button('remove'))

    expect(lastChange(view)).toEqual([removeElements(plan, ['e1']), []])
  })

  it('should rename an area and offer no chairs for it', async () => {
    const view = renderProperties(['e2'])
    expect(screen.queryByTestId('seat-labels')).not.toBeInTheDocument()

    await userEvent.type(field('label'), '!')

    expect(lastChange(view)[0].elements[1].label).toBe('Bühne!')
  })

  it('should offer only duplicate and remove for several elements', () => {
    renderProperties(['e1', 'e2'])

    expect(
      screen.getByText('pages.seatingEditor.properties.several'),
    ).toBeInTheDocument()
    expect(button('duplicate')).toBeInTheDocument()
    expect(button('remove')).toBeInTheDocument()
    expect(
      screen.queryByRole('button', {
        name: 'pages.seatingEditor.properties.rotate',
      }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByLabelText('pages.seatingEditor.properties.width'),
    ).not.toBeInTheDocument()
  })
})
