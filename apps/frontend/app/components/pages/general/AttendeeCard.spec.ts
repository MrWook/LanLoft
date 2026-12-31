// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { useClipboard } from '@vueuse/core'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import type { AttendeeEntry } from '@repo/shared/src/api/general/attendees/listAttendees.schema'
import useToast, { ToastType } from '~/composables/utils/useToast'
import AttendeeCard from './AttendeeCard.vue'

// jsdom has no clipboard api
vi.mock('@vueuse/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@vueuse/core')>()),
  useClipboard: vi.fn(),
}))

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

const mockClipboard = () => {
  const copy = vi.fn()
  vi.mocked(useClipboard).mockReturnValue({
    copy,
    copied: ref(false),
    isSupported: ref(true),
  } as unknown as ReturnType<typeof useClipboard>)
  return copy
}

describe('AttendeeCard', () => {
  beforeEach(() => {
    vi.mocked(useClipboard).mockReset()
    mockClipboard()
    useToast().dismiss()
  })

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

    expect(
      screen.queryByRole('link', { name: /pages\.attendees\.seat/ }),
    ).not.toBeInTheDocument()
  })

  it('should show the games and tournaments', () => {
    renderComponent(AttendeeCard, { props: { attendee } })

    expect(screen.getByText('Counter-Strike')).toBeInTheDocument()
    expect(screen.getByText('Winter Cup')).toBeInTheDocument()
  })

  it('should link a tournament to its page', () => {
    renderComponent(AttendeeCard, { props: { attendee } })

    expect(screen.getByRole('link', { name: 'Winter Cup' })).toHaveAttribute(
      'href',
      '/gaming/tournaments/5',
    )
  })

  it('should keep the link the only focus stop of a tournament and let a long name wrap', () => {
    renderComponent(AttendeeCard, {
      props: {
        attendee: {
          ...attendee,
          tournaments: [
            { id: 5, name: 'The very long autumn invitational of the LAN' },
          ],
        },
      },
    })

    const link = screen.getByRole('link', {
      name: 'The very long autumn invitational of the LAN',
    })
    const chip = link.querySelector('.attendee-tournament-chip')
    expect(chip).not.toBeNull()
    // a chip with link would be a second focusable element inside the link
    expect(chip).not.toHaveClass('v-chip--link')
    expect(chip).not.toHaveAttribute('tabindex')
  })

  it('should copy a handle with the legacy fallback for plain http', async () => {
    const copy = mockClipboard()
    renderComponent(AttendeeCard, { props: { attendee } })

    await userEvent.click(screen.getByTestId('copy-to-clipboard'))

    // navigator.clipboard is missing on http://<lan-ip>, so only useClipboard with legacy copies there
    expect(useClipboard).toHaveBeenCalledWith(
      expect.objectContaining({ legacy: true }),
    )
    expect(copy).toHaveBeenCalledExactlyOnceWith('Name#1234')
    expect(useToast().type.value).toBe(ToastType.SUCCESS)
    expect(useToast().message.value).toBe('pages.attendees.copied')
  })

  it('should name every copy button after its handle for screen readers', () => {
    renderComponent(AttendeeCard, {
      props: { attendee: { ...attendee, steam: 'gfreeman' } },
      global: {
        mocks: {
          $t: (key: string, params?: Record<string, string>) =>
            params ? `${key} ${Object.values(params).join(' ')}` : key,
        },
      },
    })

    expect(
      screen
        .getAllByTestId('copy-to-clipboard')
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual([
      'pages.attendees.copyHandle pages.attendees.platforms.steam',
      'pages.attendees.copyHandle pages.attendees.platforms.discord',
    ])
  })

  it('should only list the handles that are set', () => {
    renderComponent(AttendeeCard, { props: { attendee } })

    expect(screen.getAllByTestId('attendee-handle')).toHaveLength(1)
  })
})
