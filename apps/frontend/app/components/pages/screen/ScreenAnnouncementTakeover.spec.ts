// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import type { AnnouncementEntry } from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import ScreenAnnouncementTakeover from './ScreenAnnouncementTakeover.vue'

const announcement: AnnouncementEntry = {
  id: 1,
  message: 'Dinner is ready',
  createdAt: '2019-11-22T13:00:00.000Z',
  personal: false,
  silent: false,
  takeoverUntil: '2019-11-22T13:01:00.000Z',
}

describe('screen announcement takeover', () => {
  it('should show the message and the time that is left', () => {
    renderComponent(ScreenAnnouncementTakeover, {
      props: {
        announcement,
        now: new Date('2019-11-22T13:00:45.000Z'),
        clockOffset: 0,
      },
    })

    expect(screen.getByTestId('screen-takeover-message')).toHaveTextContent(
      'Dinner is ready',
    )
    expect(screen.getByTestId('screen-takeover-remaining').style.width).toBe(
      '25%',
    )
  })

  it('should count with the clock of the server', () => {
    renderComponent(ScreenAnnouncementTakeover, {
      props: {
        announcement,
        // the clock of the screen is 2 minutes behind
        now: new Date('2019-11-22T12:58:30.000Z'),
        clockOffset: 120_000,
      },
    })

    expect(screen.getByTestId('screen-takeover-remaining').style.width).toBe(
      '50%',
    )
  })
})
