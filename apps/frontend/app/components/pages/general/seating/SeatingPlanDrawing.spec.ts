// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import type { DraftPlan } from '~/utils/seating/draft'
import SeatingPlanDrawing from './SeatingPlanDrawing.vue'

const plan: DraftPlan = {
  name: 'Halle',
  widthCm: 1200,
  depthCm: 1960,
  elements: [
    {
      id: 1,
      key: 'e1',
      kind: SeatingElementKind.AREA,
      label: 'Bühne',
      x: 0,
      y: 0,
      widthCm: 1200,
      depthCm: 150,
      seats: [],
    },
    {
      id: 2,
      key: 'e2',
      kind: SeatingElementKind.WALL,
      label: '',
      x: 450,
      y: 1420,
      widthCm: 750,
      depthCm: 30,
      seats: [],
    },
    {
      id: 3,
      key: 'e3',
      kind: SeatingElementKind.TABLE,
      label: '',
      x: 130,
      y: 160,
      widthCm: 80,
      depthCm: 180,
      seats: [
        {
          id: 10,
          key: 's10',
          side: SeatingSide.LEFT,
          position: 0,
          label: '1',
          occupant: { id: 4, username: 'anna', nickname: null, clanTag: null },
        },
        {
          id: 11,
          key: 's11',
          side: SeatingSide.LEFT,
          position: 1,
          label: '2',
          occupant: null,
        },
      ],
    },
  ],
}

type Props = InstanceType<typeof SeatingPlanDrawing>['$props']

const renderDrawing = (props: Partial<Props> = {}) =>
  renderComponent(SeatingPlanDrawing, { props: { plan, ...props } })

describe('SeatingPlanDrawing', () => {
  it('should draw a chair with its label for every seat', () => {
    renderDrawing()

    expect(screen.getByTestId('seat-1')).toHaveTextContent('1')
    expect(screen.getByTestId('seat-2')).toHaveTextContent('2')
  })

  it('should name the occupant of a taken seat and mark a free one as free', () => {
    renderDrawing()

    expect(screen.getByText('anna')).toBeInTheDocument()
    expect(screen.getByTestId('seat-1')).toHaveClass('seat--taken')
    expect(screen.getByTestId('seat-2')).toHaveClass('seat--free')
    expect(screen.getByTestId('seat-2')).toHaveAttribute(
      'aria-label',
      'pages.seating.seatFree',
    )
  })

  it('should name the occupant by the nickname', () => {
    const table = plan.elements[2]
    const seat = table.seats[0]
    renderDrawing({
      plan: {
        ...plan,
        elements: [
          {
            ...table,
            seats: [
              { ...seat, occupant: { ...seat.occupant!, nickname: 'Ace' } },
            ],
          },
        ],
      },
    })

    expect(screen.getByText('Ace')).toBeInTheDocument()
    expect(screen.queryByText('anna')).not.toBeInTheDocument()
  })

  it('should hide the names when asked to', () => {
    renderDrawing({ showNames: false })

    expect(screen.queryByText('anna')).not.toBeInTheDocument()
  })

  it('should mark the seat of the viewer', () => {
    renderDrawing({ ownUserId: 4 })

    expect(screen.getByTestId('seat-1')).toHaveClass('seat--own')
    expect(screen.getByTestId('seat-2')).not.toHaveClass('seat--own')
  })

  it('should mark the highlighted seat', () => {
    renderDrawing({ highlightedSeatKey: 's11' })

    expect(screen.getByTestId('seat-2')).toHaveClass('seat--highlighted')
    expect(screen.getByTestId('seat-1')).not.toHaveClass('seat--highlighted')
  })

  it('should draw a ring per state', () => {
    renderDrawing({
      marks: {
        s10: { state: 'untaken', count: 2, ticketIds: [1, 2] },
        s11: { state: 'claimed', count: 1, ticketIds: [3] },
      },
    })

    expect(screen.getByTestId('seat-mark-1')).toHaveClass('seat__mark--untaken')
    expect(screen.getByTestId('seat-mark-2')).toHaveClass('seat__mark--claimed')
    expect(screen.getByTestId('seat-mark-count-1')).toHaveTextContent('2')
    expect(screen.queryByTestId('seat-mark-count-2')).not.toBeInTheDocument()
  })

  it('should draw no ring without marks', () => {
    renderDrawing()

    expect(screen.queryByTestId('seat-mark-1')).not.toBeInTheDocument()
  })

  it('should tell which seat was clicked', async () => {
    const view = renderDrawing()

    await userEvent.click(screen.getByTestId('seat-2'))

    const emitted = view.emitted<[string, SVGElement]>('seatClick')
    expect(emitted).toHaveLength(1)
    expect(emitted[0][0]).toBe('s11')
    expect(emitted[0][1]).toBe(screen.getByTestId('seat-2'))
  })

  it('should label an area and leave a wall without text', () => {
    renderDrawing()

    expect(screen.getByText('Bühne')).toBeInTheDocument()
    expect(screen.getByTestId('element-e2')).toHaveTextContent('')
  })

  it('should show the whole hall with the chairs around it', () => {
    renderDrawing()

    expect(screen.getByRole('img')).toHaveAttribute(
      'viewBox',
      '-55 -55 1310 2070',
    )
  })

  it('should show the part of the plan it is given', () => {
    renderDrawing({ viewBox: '100 200 300 400' })

    expect(screen.getByRole('img')).toHaveAttribute(
      'viewBox',
      '100 200 300 400',
    )
  })

  it('should mark the selected elements', () => {
    renderDrawing({ selectedKeys: ['e3'] })

    expect(screen.getByTestId('element-e3')).toHaveClass('element--selected')
    expect(screen.getByTestId('element-e2')).not.toHaveClass(
      'element--selected',
    )
  })
})
