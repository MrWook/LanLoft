// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { BoardPostKind } from '@repo/shared/src/api/general/board/boardFields.schema'
import type { BoardPostEntry } from '@repo/shared/src/api/general/board/listBoard.schema'
import type { AttendeeEntry } from '@repo/shared/src/api/general/attendees/listAttendees.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogBoardLend from './DialogBoardLend.vue'

const { lend, load, attendees } = vi.hoisted(() => ({
  lend: vi.fn(),
  load: vi.fn(),
  attendees: { value: [] as unknown[] },
}))
vi.mock('~/composables/pages/general/useBoard', () => ({
  default: () => ({ lend }),
}))
vi.mock('~/composables/pages/general/useAttendees', () => ({
  default: () => ({ load, attendees }),
}))

const attendee = (id: number, displayName: string): AttendeeEntry => ({
  id,
  displayName,
  username: displayName,
  clanTag: null,
  steam: null,
  discord: null,
  battleNet: null,
  epic: null,
  seat: null,
  playing: [],
  tournaments: [],
})

const post: BoardPostEntry = {
  id: 4,
  kind: BoardPostKind.LEND,
  title: 'Screwdriver',
  body: null,
  resolvedAt: null,
  createdAt: '2019-11-22T10:00:00.000Z',
  author: { id: 1, displayName: 'Gordon' },
  borrower: null,
  lentAt: null,
  canManage: false,
}

describe('DialogBoardLend', () => {
  beforeEach(() => {
    lend.mockReset().mockResolvedValue(true)
    load.mockReset().mockResolvedValue(undefined)
    attendees.value = [attendee(1, 'Gordon'), attendee(2, 'Alyx')]
  })

  it('lends to the picked attendee and leaves the owner out of the choice', async () => {
    const view = renderComponent(DialogBoardLend, {
      props: { modelValue: true, data: post },
    })

    await userEvent.click(
      screen.getByLabelText('pages.board.lendDialog.borrower'),
    )
    const options = await screen.findAllByRole('option')
    expect(options.map(({ textContent }) => textContent)).toEqual(['Alyx'])
    await userEvent.click(options[0])
    await userEvent.click(
      screen.getByRole('button', { name: 'pages.board.lendDialog.submit' }),
    )

    expect(lend).toHaveBeenCalledWith(4, 2)
    expect(view.emitted('lend')).toHaveLength(1)
  })

  it('finds the borrower by typing a part of the name', async () => {
    attendees.value = [
      attendee(1, 'Gordon'),
      attendee(2, 'Alyx'),
      attendee(3, 'Barney'),
      attendee(5, 'Eli'),
    ]
    renderComponent(DialogBoardLend, {
      props: { modelValue: true, data: post },
    })

    await userEvent.type(
      screen.getByLabelText('pages.board.lendDialog.borrower'),
      'arn',
    )
    const options = await screen.findAllByRole('option')
    expect(options.map(({ textContent }) => textContent)).toEqual(['Barney'])
    await userEvent.click(options[0])
    await userEvent.click(
      screen.getByRole('button', { name: 'pages.board.lendDialog.submit' }),
    )

    expect(lend).toHaveBeenCalledWith(4, 3)
  })

  it('does not lend without a borrower', async () => {
    renderComponent(DialogBoardLend, {
      props: { modelValue: true, data: post },
    })

    await userEvent.click(
      screen.getByRole('button', { name: 'pages.board.lendDialog.submit' }),
    )

    expect(lend).not.toHaveBeenCalled()
  })
})
