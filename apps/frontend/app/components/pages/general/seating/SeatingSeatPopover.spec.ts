// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { SeatingSide } from '@repo/shared/src/api/general/seating/seatingTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import type { DraftSeat } from '~/utils/seating/draft'
import SeatingSeatPopover from './SeatingSeatPopover.vue'

const freeSeat: DraftSeat = {
  id: 11,
  key: 's11',
  side: SeatingSide.LEFT,
  position: 1,
  label: 'B4',
  occupant: null,
}

const takenSeat: DraftSeat = {
  ...freeSeat,
  occupant: { id: 4, username: 'anna', nickname: null, clanTag: null },
}

const users = [
  { id: 3, username: 'alyx' },
  { id: 5, username: 'gordon' },
]

type Props = InstanceType<typeof SeatingSeatPopover>['$props']

const renderPopover = (props: Partial<Props> = {}) =>
  renderComponent(SeatingSeatPopover, {
    props: {
      seat: freeSeat,
      ownUserId: null,
      isAllowedToCheckIn: false,
      isAllowedToAssign: false,
      users,
      ...props,
    },
    global: {
      mocks: {
        $t: (key: string, params?: Record<string, unknown>) =>
          params ? `${key} ${JSON.stringify(params)}` : key,
      },
    },
  })

describe('SeatingSeatPopover', () => {
  it('should offer a free seat to sit on', async () => {
    const view = renderPopover({ isAllowedToCheckIn: true })

    expect(
      screen.getByText('pages.seating.free {"label":"B4"}'),
    ).toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('button', { name: 'pages.seating.sitHere' }),
    )

    expect(view.emitted('checkIn')).toEqual([[11]])
  })

  it('should let the viewer leave their own seat', async () => {
    const view = renderPopover({
      seat: takenSeat,
      ownUserId: 4,
      isAllowedToCheckIn: true,
    })

    expect(
      screen.queryByRole('button', { name: 'pages.seating.sitHere' }),
    ).not.toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('button', { name: 'pages.seating.leave' }),
    )

    expect(view.emitted('leave')).toEqual([[]])
  })

  it('should not offer a seat someone else holds to sit on', () => {
    renderPopover({ seat: takenSeat, ownUserId: 5, isAllowedToCheckIn: true })

    expect(screen.getByText('anna')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('should let the desk assign a free seat to an attendee', async () => {
    const view = renderPopover({ isAllowedToAssign: true })

    const assign = screen.getByRole('button', { name: 'pages.seating.assign' })
    expect(assign).toBeDisabled()
    await userEvent.click(
      screen.getByRole('combobox', { name: 'pages.seating.attendee' }),
    )
    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual([
      'alyx',
      'gordon',
    ])
    await userEvent.click(screen.getByRole('option', { name: 'gordon' }))
    await userEvent.click(assign)

    expect(view.emitted('assign')).toEqual([[11, 5]])
  })

  it('should let the desk clear a taken seat', async () => {
    const view = renderPopover({ seat: takenSeat, isAllowedToAssign: true })

    expect(screen.getByText('anna')).toBeInTheDocument()
    expect(
      screen.queryByRole('combobox', { name: 'pages.seating.attendee' }),
    ).not.toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('button', { name: 'pages.seating.clear' }),
    )

    expect(view.emitted('clear')).toEqual([[11, 4]])
  })

  it('should only tell the label and the occupant without a permission', () => {
    renderPopover({ seat: takenSeat })

    expect(
      screen.getByText('pages.seating.seat {"label":"B4"}'),
    ).toBeInTheDocument()
    expect(screen.getByText('anna')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  })

  it('should show no button to a logged out viewer of a free seat', () => {
    renderPopover()

    expect(
      screen.getByText('pages.seating.free {"label":"B4"}'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
