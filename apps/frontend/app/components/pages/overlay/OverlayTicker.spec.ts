// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import type { AnnouncementEntry } from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import OverlayTicker from './OverlayTicker.vue'

const now = new Date('2019-11-22T13:00:00.000Z')

const announcement = (
  id: number,
  message: string,
  hoursAgo: number,
  overrides: Partial<AnnouncementEntry> = {},
): AnnouncementEntry => ({
  id,
  message,
  createdAt: new Date(now.getTime() - hoursAgo * 3_600_000).toISOString(),
  personal: false,
  silent: false,
  takeoverUntil: null,
  ...overrides,
})

const texts = () =>
  screen
    .getAllByTestId('overlay-ticker-item')
    .map((item) => item.textContent.trim())

describe('OverlayTicker', () => {
  it('scrolls the announcements of the last hours, the newest first', () => {
    renderComponent(OverlayTicker, {
      props: {
        now,
        announcements: [
          announcement(1, 'Older', 3),
          announcement(2, 'Newest', 1),
          announcement(3, 'Yesterday', 7),
        ],
      },
    })

    // the list is there twice for the loop
    expect(texts()).toEqual(['Newest', 'Older', 'Newest', 'Older'])
  })

  it('leaves out a targeted announcement', () => {
    renderComponent(OverlayTicker, {
      props: {
        now,
        announcements: [
          announcement(1, 'For everyone', 1),
          announcement(2, 'Only for you', 1, { personal: true }),
        ],
      },
    })

    expect(texts()).not.toContain('Only for you')
    expect(texts()).toContain('For everyone')
  })

  it('shows nothing without an announcement', () => {
    renderComponent(OverlayTicker, { props: { now, announcements: [] } })

    expect(screen.queryByTestId('overlay-ticker')).not.toBeInTheDocument()
  })
})
