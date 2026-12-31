// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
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
        },
      },
    })

    expect(screen.getByText('pages.screen.announcement')).toBeInTheDocument()
    expect(screen.getByText('Pizza is here')).toBeInTheDocument()
    expect(screen.getByTestId('screen-announcement-time')).toHaveTextContent(
      '14:05',
    )
  })

  it('should show nothing without an announcement', () => {
    renderComponent(ScreenAnnouncement, { props: { announcement: null } })

    expect(screen.queryByTestId('screen-announcement')).not.toBeInTheDocument()
  })
})
