// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import { ANNOUNCEMENT_MAX_LENGTH } from '@repo/shared/src/api/general/announcements/createAnnouncement.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import ScreenAnnouncement from './ScreenAnnouncement.vue'

describe('screen announcement', () => {
  it('should show the message with the time it was posted in the party zone', () => {
    renderComponent(ScreenAnnouncement, {
      props: {
        announcement: {
          id: 1,
          message: 'Pizza is here',
          createdAt: '2019-11-22T13:05:00.000Z',
          personal: false,
          silent: false,
          takeoverUntil: null,
        },
        now: new Date('2019-11-22T18:00:00.000Z'),
      },
    })

    expect(screen.getByText('pages.screen.announcement')).toBeInTheDocument()
    expect(screen.getByText('Pizza is here')).toBeInTheDocument()
    expect(
      screen.getByTestId('screen-announcement-time').textContent.trim(),
    ).toBe('14:05')
  })

  it('should add the day to an announcement of an earlier day', () => {
    renderComponent(ScreenAnnouncement, {
      props: {
        announcement: {
          id: 1,
          message: 'Pizza is here',
          createdAt: '2019-11-21T20:00:00.000Z',
          personal: false,
          silent: false,
          takeoverUntil: null,
        },
        now: new Date('2019-11-22T09:00:00.000Z'),
      },
    })

    const time = screen.getByTestId('screen-announcement-time')
    expect(time).toHaveTextContent('weekDayShort')
    expect(time).toHaveTextContent('21:00')
  })

  it('should count the day in the party zone', () => {
    renderComponent(ScreenAnnouncement, {
      props: {
        announcement: {
          id: 1,
          message: 'Pizza is here',
          // still the 21st in UTC, already the 22nd in Berlin
          createdAt: '2019-11-21T23:30:00.000Z',
          personal: false,
          silent: false,
          takeoverUntil: null,
        },
        now: new Date('2019-11-22T09:00:00.000Z'),
      },
    })

    expect(
      screen.getByTestId('screen-announcement-time').textContent.trim(),
    ).toBe('00:30')
  })

  it('should show nothing without an announcement', () => {
    renderComponent(ScreenAnnouncement, {
      props: { announcement: null, now: new Date() },
    })

    expect(screen.queryByTestId('screen-announcement')).not.toBeInTheDocument()
  })

  it.each([
    ['a short', 20, []],
    ['a long', 120, ['screen-announcement__message--long']],
    // the longest message the form takes has to reach the smallest size
    [
      'a very long',
      ANNOUNCEMENT_MAX_LENGTH,
      [
        'screen-announcement__message--long',
        'screen-announcement__message--very-long',
      ],
    ],
  ])('should shrink the font of %s message', (_, length, classes) => {
    renderComponent(ScreenAnnouncement, {
      props: {
        announcement: {
          id: 1,
          message: 'a'.repeat(length),
          createdAt: '2019-11-22T13:05:00.000Z',
          personal: false,
          silent: false,
          takeoverUntil: null,
        },
        now: new Date('2019-11-22T18:00:00.000Z'),
      },
    })

    const message = screen.getByTestId('screen-announcement-message')
    expect(
      [...message.classList].filter((name) => name.includes('--')),
    ).toEqual(classes)
  })
})
