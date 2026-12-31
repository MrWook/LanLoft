// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { fireEvent, screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { AnnouncementEntry } from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import { ANNOUNCEMENT_DISPLAY_MS } from '~/composables/useAnnouncementStrip'
import useSettings from '~/composables/useSettings'
import AnnouncementStrip from './AnnouncementStrip.vue'

// The countdown and the queue have their own spec, here the state is set by hand
const strip = {
  current: ref<AnnouncementEntry | null>(null),
  waitingCount: ref(0),
  remaining: ref(ANNOUNCEMENT_DISPLAY_MS),
  isHovered: ref(false),
  isFocused: ref(false),
  dismiss: vi.fn(),
}
vi.mock('~/composables/useAnnouncementStrip', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('~/composables/useAnnouncementStrip')
  >()),
  default: () => strip,
}))

const showAnnouncement = (announcement: Partial<AnnouncementEntry> = {}) => {
  strip.current.value = {
    id: 1,
    message: 'Pizza is here',
    createdAt: '2019-11-22T12:02:00.000Z',
    personal: false,
    silent: false,
    takeoverUntil: null,
    ...announcement,
  }
}

describe('AnnouncementStrip', () => {
  beforeEach(() => {
    strip.current.value = null
    strip.waitingCount.value = 0
    strip.remaining.value = ANNOUNCEMENT_DISPLAY_MS
    strip.isHovered.value = false
    strip.isFocused.value = false
  })

  it('should render nothing while there is no announcement', () => {
    renderComponent(AnnouncementStrip)

    expect(screen.queryByTestId('announcement-strip')).not.toBeInTheDocument()
  })

  it('should show the label, the time and the message', () => {
    showAnnouncement({
      message: 'Pizza is here',
      // 13:02 in Europe/Berlin, the time zone of the LAN party
      createdAt: '2019-11-22T12:02:00.000Z',
    })

    renderComponent(AnnouncementStrip)

    const element = screen.getByTestId('announcement-strip')
    expect(element).toHaveTextContent('pages.announcements.strip.label')
    expect(element).toHaveTextContent('13:02')
    expect(element).toHaveTextContent('Pizza is here')
  })

  it('should show the time in the time zone of the LAN party', () => {
    useSettings().settings.value.config.timeZone = 'America/New_York'
    showAnnouncement({ createdAt: '2019-11-22T12:02:00.000Z' })

    renderComponent(AnnouncementStrip)

    expect(screen.getByTestId('announcement-strip')).toHaveTextContent('07:02')
  })

  it('should show markup in the message as text', () => {
    showAnnouncement({ message: '<script>alert(1)</script>' })

    renderComponent(AnnouncementStrip)

    const element = screen.getByTestId('announcement-strip')
    expect(element).toHaveTextContent('<script>alert(1)</script>')
    expect(element.querySelector('script')).toBeNull()
  })

  it('should show how many are waiting', async () => {
    showAnnouncement()
    strip.waitingCount.value = 2
    const t = vi.fn((key: string) => key)

    renderComponent(AnnouncementStrip, { global: { mocks: { $t: t } } })

    // the number is for the eyes, screen readers read the sentence next to it
    expect(screen.getByText('+2')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText('pages.announcements.strip.waiting')).toHaveClass(
      'd-sr-only',
    )
    expect(t).toHaveBeenCalledWith(
      'pages.announcements.strip.waiting',
      { count: 2 },
      2,
    )

    strip.waitingCount.value = 0
    await vi.waitFor(() => {
      expect(screen.queryByText(/^\+/)).not.toBeInTheDocument()
    })
    expect(
      screen.queryByText('pages.announcements.strip.waiting'),
    ).not.toBeInTheDocument()
  })

  it('should show no pill while nobody is waiting', () => {
    showAnnouncement()

    renderComponent(AnnouncementStrip)

    expect(screen.queryByText(/^\+/)).not.toBeInTheDocument()
  })

  it('should close with the close button', async () => {
    showAnnouncement()
    renderComponent(AnnouncementStrip)

    const button = screen.getByTestId('announcement-strip-close')
    expect(button).toHaveAttribute(
      'aria-label',
      'pages.announcements.strip.close',
    )
    await userEvent.click(button)

    expect(strip.dismiss).toHaveBeenCalledOnce()
  })

  it('should pause while hovered or focused', async () => {
    showAnnouncement()
    renderComponent(AnnouncementStrip)
    const element = screen.getByTestId('announcement-strip')

    await fireEvent.mouseEnter(element)
    expect(strip.isHovered.value).toBe(true)
    await fireEvent.mouseLeave(element)
    expect(strip.isHovered.value).toBe(false)

    await fireEvent.focusIn(screen.getByTestId('announcement-strip-close'))
    expect(strip.isFocused.value).toBe(true)
    await fireEvent.focusOut(screen.getByTestId('announcement-strip-close'))
    expect(strip.isFocused.value).toBe(false)
  })

  it('should shorten the countdown line with the remaining time', async () => {
    showAnnouncement()
    renderComponent(AnnouncementStrip)
    const progress = screen.getByTestId('announcement-strip-progress')
    expect(progress).toHaveStyle({ transform: 'scaleX(1)' })

    strip.remaining.value = 2_500

    await vi.waitFor(() => {
      expect(progress).toHaveStyle({ transform: 'scaleX(0.25)' })
    })
  })

  it('should measure the countdown line of a long message by its longer time', async () => {
    // 200 characters are shown for 16 seconds
    showAnnouncement({ message: 'x'.repeat(200) })
    renderComponent(AnnouncementStrip)
    const progress = screen.getByTestId('announcement-strip-progress')

    strip.remaining.value = 4_000

    await vi.waitFor(() => {
      expect(progress).toHaveStyle({ transform: 'scaleX(0.25)' })
    })
  })

  it('should sit in a live region', () => {
    showAnnouncement()

    renderComponent(AnnouncementStrip)

    const region = screen.getByTestId('announcement-strip').parentElement
    expect(region).toHaveAttribute('aria-live', 'assertive')
    expect(region).toHaveAttribute('aria-atomic', 'true')
  })

  it('should keep the live region while there is no announcement', () => {
    const view = renderComponent(AnnouncementStrip)

    // a region that appears together with its content is not announced reliably
    expect(
      view.container.querySelector('[aria-live="assertive"]'),
    ).not.toBeNull()
  })
})
