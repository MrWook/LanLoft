// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import type { AttendeeEntry } from '@repo/shared/src/api/general/attendees/listAttendees.schema'
import AttendeeCard from './AttendeeCard.vue'

const attendee: AttendeeEntry = {
  id: 1,
  displayName: 'Gordon',
  username: 'gfreeman',
  clanTag: 'HL',
  steam: null,
  discord: 'Name#1234',
  battleNet: null,
  epic: null,
  seat: { id: 12, label: 'A3' },
  playing: ['Counter-Strike'],
  tournaments: [{ id: 5, name: 'Winter Cup' }],
}

describe('AttendeeCard', () => {
  it('should show the clan tag and nickname with the username below', () => {
    renderComponent(AttendeeCard, { props: { attendee } })

    expect(screen.getByTestId('attendee-name')).toHaveTextContent('[HL] Gordon')
    expect(screen.getByTestId('attendee-username')).toHaveTextContent(
      'gfreeman',
    )
  })

  it('should show the username only once without a nickname', () => {
    renderComponent(AttendeeCard, {
      props: {
        attendee: {
          ...attendee,
          displayName: 'gfreeman',
          clanTag: null,
        },
      },
    })

    expect(screen.getByTestId('attendee-name')).toHaveTextContent(/^gfreeman$/)
    expect(screen.queryByTestId('attendee-username')).not.toBeInTheDocument()
  })

  it('should show the initials of the display name', () => {
    renderComponent(AttendeeCard, {
      props: { attendee: { ...attendee, displayName: 'gordon freeman' } },
    })

    expect(screen.getByTestId('attendee-avatar')).toHaveTextContent('GF')
  })

  it('should link the seat to the seating plan', () => {
    renderComponent(AttendeeCard, { props: { attendee } })

    expect(
      screen.getByRole('link', { name: /pages\.attendees\.seat/ }),
    ).toHaveAttribute('href', '/general/seating?seat=12')
  })

  it('should not show a seat link without a seat', () => {
    renderComponent(AttendeeCard, {
      props: { attendee: { ...attendee, seat: null } },
    })

    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('should show the games and tournaments', () => {
    renderComponent(AttendeeCard, { props: { attendee } })

    expect(screen.getByText('Counter-Strike')).toBeInTheDocument()
    expect(screen.getByText('Winter Cup')).toBeInTheDocument()
  })

  it('should copy a handle', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
    renderComponent(AttendeeCard, { props: { attendee } })

    await userEvent.click(
      screen.getByRole('button', { name: /pages\.attendees\.copy/ }),
    )

    expect(writeText).toHaveBeenCalledExactlyOnceWith('Name#1234')
  })

  it('should only list the handles that are set', () => {
    renderComponent(AttendeeCard, { props: { attendee } })

    expect(screen.getAllByTestId('attendee-handle')).toHaveLength(1)
  })
})
