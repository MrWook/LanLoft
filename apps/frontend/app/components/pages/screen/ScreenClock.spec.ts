// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import renderComponent from '~~/tests/utils/renderComponent'
import useSettings from '~/composables/useSettings'
import ScreenClock from './ScreenClock.vue'

const now = new Date('2019-11-22T13:00:00.000Z')

describe('screen clock', () => {
  it('should show the time in the time zone of the party', () => {
    renderComponent(ScreenClock, { props: { now } })

    expect(screen.getByTestId('screen-clock-time')).toHaveTextContent('14:00')
  })

  it('should follow the time zone setting, not the one of the device', () => {
    useSettings().settings.value.config.timeZone = 'Asia/Tokyo'

    renderComponent(ScreenClock, { props: { now } })

    expect(screen.getByTestId('screen-clock-time')).toHaveTextContent('22:00')
  })

  it('should show the day next to the time', () => {
    renderComponent(ScreenClock, { props: { now } })

    expect(screen.getByTestId('screen-clock-date')).toHaveTextContent(
      'weekDayShort',
    )
  })
})
