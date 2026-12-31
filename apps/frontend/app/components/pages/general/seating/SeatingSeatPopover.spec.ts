// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import {
  HelpDeskCategory,
  HelpDeskStatus,
  type HelpDeskTicketEntry,
} from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import { SeatingSide } from '@repo/shared/src/api/general/seating/seatingTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import translateWithParams from '~~/tests/utils/translateWithParams'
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
  { id: 3, username: 'alyx', nickname: null, seatLabel: null },
  { id: 5, username: 'gordon', nickname: null, seatLabel: null },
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

const request = (id: number, status: HelpDeskStatus): HelpDeskTicketEntry => ({
  id,
  category: HelpDeskCategory.HARDWARE,
  text: `Problem ${id}`,
  seat: 'B4',
  status,
  createdAt: '2019-11-22T10:00:00.000Z',
  claimedAt: null,
  closedAt: null,
  answer: null,
  userId: 4,
  claimedName: null,
  asker: { id: 4, displayName: 'anna' },
  claimer: null,
  imageUrl: null,
  currentSeat: { id: 11, label: 'B4' },
})

describe('SeatingSeatPopover', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('should list the requests and claim one', async () => {
    const view = renderPopover({
      seat: takenSeat,
      canClaim: true,
      requests: [
        request(1, HelpDeskStatus.OPEN),
        request(2, HelpDeskStatus.CLAIMED),
      ],
    })

    expect(screen.getAllByTestId('seat-request')).toHaveLength(2)
    expect(screen.getByText('Problem 2')).toBeInTheDocument()
    await userEvent.click(screen.getByTestId('seat-request-claim'))

    expect(view.emitted('claimRequest')).toEqual([[1]])
  })

  it('should offer no claim to someone who may not claim', () => {
    renderPopover({
      seat: takenSeat,
      requests: [request(1, HelpDeskStatus.OPEN)],
    })

    expect(screen.queryByTestId('seat-request-claim')).not.toBeInTheDocument()
  })

  it('should list no requests by default', () => {
    renderPopover({ seat: takenSeat })

    expect(screen.queryByTestId('seat-requests')).not.toBeInTheDocument()
  })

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

  it('should disable picking a seat offline', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    renderPopover({ isAllowedToCheckIn: true })

    expect(
      screen.getByRole('button', { name: 'pages.seating.sitHere' }),
    ).toBeDisabled()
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

  it('should name the attendees by their nickname with the username and the seat they hold below', async () => {
    renderPopover({
      isAllowedToAssign: true,
      users: [
        { id: 3, username: 'alyx', nickname: 'Zed', seatLabel: 'A2' },
        { id: 5, username: 'gordon', nickname: null, seatLabel: null },
      ],
    })

    await userEvent.click(
      screen.getByRole('combobox', { name: 'pages.seating.attendee' }),
    )
    const options = await screen.findAllByRole('option')

    expect(
      options.map(
        (option) => option.querySelector('.v-list-item-title')?.textContent,
      ),
    ).toEqual(['Zed', 'gordon'])
    expect(options[0].querySelector('.v-list-item-subtitle')?.textContent).toBe(
      'alyx · pages.seating.seat',
    )
  })

  it('should find an attendee by the username behind the nickname', async () => {
    renderPopover({
      isAllowedToAssign: true,
      users: [
        { id: 3, username: 'alyx', nickname: 'Zed', seatLabel: null },
        { id: 5, username: 'gordon', nickname: null, seatLabel: null },
      ],
    })

    await userEvent.type(
      screen.getByRole('combobox', { name: 'pages.seating.attendee' }),
      'aly',
    )

    expect(
      (await screen.findAllByRole('option')).map(
        (option) => option.querySelector('.v-list-item-title')?.textContent,
      ),
    ).toEqual(['Zed'])
  })

  it('should tell the desk that assigning a seated attendee moves them', async () => {
    renderPopover({
      isAllowedToAssign: true,
      users: [{ id: 3, username: 'alyx', nickname: 'Zed', seatLabel: 'A2' }],
    })

    expect(screen.queryByTestId('seat-assign-moves')).not.toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('combobox', { name: 'pages.seating.attendee' }),
    )
    await userEvent.click(await screen.findByRole('option', { name: /Zed/ }))

    expect(screen.getByTestId('seat-assign-moves')).toHaveTextContent(
      'pages.seating.assignMoves {"name":"Zed","label":"A2"}',
    )
  })

  it('should offer a viewer with a seat to move here and name the seat they leave', async () => {
    const view = renderPopover({ isAllowedToCheckIn: true, ownSeatLabel: 'A2' })

    expect(screen.getByTestId('seat-move-hint')).toHaveTextContent(
      'pages.seating.moveHint {"label":"A2"}',
    )
    expect(
      screen.queryByRole('button', { name: 'pages.seating.sitHere' }),
    ).not.toBeInTheDocument()
    await userEvent.click(
      screen.getByRole('button', { name: 'pages.seating.moveHere' }),
    )

    expect(view.emitted('checkIn')).toEqual([[11]])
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

    expect(view.emitted('clear')).toBeUndefined()
    expect(screen.getByTestId('seat-clear-confirm')).toHaveTextContent(
      translateWithParams('pages.seating.clearConfirm.text', {
        name: 'anna',
        label: takenSeat.label,
      }),
    )
    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.seating.clearConfirm.confirm',
      }),
    )

    expect(view.emitted('clear')).toEqual([[11, 4]])
  })

  it('should keep the occupant when the desk cancels the clearing', async () => {
    const view = renderPopover({ seat: takenSeat, isAllowedToAssign: true })

    await userEvent.click(
      screen.getByRole('button', { name: 'pages.seating.clear' }),
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'pages.seating.clearConfirm.cancel' }),
    )

    expect(view.emitted('clear')).toBeUndefined()
    expect(screen.queryByTestId('seat-clear-confirm')).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'pages.seating.clear' }),
    ).toBeInTheDocument()
  })

  // The clear button gives way to the question, so the focus moves to its safe answer.
  it('should move the focus to cancel and describe both answers by the question', async () => {
    renderPopover({ seat: takenSeat, isAllowedToAssign: true })

    await userEvent.click(
      screen.getByRole('button', { name: 'pages.seating.clear' }),
    )

    const cancel = screen.getByRole('button', {
      name: 'pages.seating.clearConfirm.cancel',
    })
    expect(cancel).toHaveFocus()
    const question = screen.getByTestId('seat-clear-confirm').textContent
    expect(cancel).toHaveAccessibleDescription(question)
    expect(
      screen.getByRole('button', {
        name: 'pages.seating.clearConfirm.confirm',
      }),
    ).toHaveAccessibleDescription(question)
  })

  // A live update that takes the occupant off the seat leaves nothing to confirm.
  it('should drop the question once the occupant leaves', async () => {
    const view = renderPopover({ seat: takenSeat, isAllowedToAssign: true })

    await userEvent.click(
      screen.getByRole('button', { name: 'pages.seating.clear' }),
    )
    await view.rerender({ seat: freeSeat })

    expect(
      screen.queryByRole('button', {
        name: 'pages.seating.clearConfirm.confirm',
      }),
    ).not.toBeInTheDocument()
    expect(screen.queryByTestId('seat-clear-confirm')).not.toBeInTheDocument()
  })

  // Someone else who sat down since is not the one the desk agreed to clear.
  it('should drop the question once someone else sits down', async () => {
    const view = renderPopover({ seat: takenSeat, isAllowedToAssign: true })

    await userEvent.click(
      screen.getByRole('button', { name: 'pages.seating.clear' }),
    )
    await view.rerender({
      seat: {
        ...takenSeat,
        occupant: { id: 5, username: 'gordon', nickname: null, clanTag: null },
      },
    })

    expect(screen.queryByTestId('seat-clear-confirm')).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'pages.seating.clear' }),
    ).toBeInTheDocument()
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
