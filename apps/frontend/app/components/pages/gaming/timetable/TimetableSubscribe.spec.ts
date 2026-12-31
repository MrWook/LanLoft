// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import TimetableSubscribe from './TimetableSubscribe.vue'

describe('TimetableSubscribe', () => {
  it('should link to the ics feed of the host with webcal', async () => {
    renderComponent(TimetableSubscribe)

    expect(
      await screen.findByTestId('timetable-subscribe-link'),
    ).toHaveAttribute(
      'href',
      `webcal://${window.location.host}/api/gaming/timetable.ics`,
    )
  })

  it('should link to the configured api url', async () => {
    useRuntimeConfig().public.apiUrl = 'https://api.example.org:3000/'
    renderComponent(TimetableSubscribe)

    expect(
      await screen.findByTestId('timetable-subscribe-link'),
    ).toHaveAttribute(
      'href',
      'webcal://api.example.org:3000/api/gaming/timetable.ics',
    )
  })

  it('should copy the link', async () => {
    const execCommand = vi.fn().mockReturnValue(true)
    Object.assign(document, { execCommand })
    renderComponent(TimetableSubscribe)

    const copy = await screen.findByTestId('copy-to-clipboard')
    expect(copy).toHaveAccessibleName('pages.timetable.subscribe.copy')
    await userEvent.click(copy)

    // jsdom has no clipboard api, so the legacy copy runs
    expect(execCommand).toHaveBeenCalledWith('copy')
  })
})
