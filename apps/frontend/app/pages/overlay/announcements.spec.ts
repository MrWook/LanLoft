// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import type { AnnouncementEntry } from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useApiCall from '~/composables/utils/useApiCall'
import AnnouncementsPage from './announcements.vue'

vi.mock('~/composables/utils/useApiCall')

const now = new Date('2019-11-22T13:00:00.000Z')

const announcement = (
  id: number,
  message: string,
  overrides: Partial<AnnouncementEntry> = {},
): AnnouncementEntry => ({
  id,
  message,
  createdAt: '2019-11-22T12:00:00.000Z',
  personal: false,
  silent: false,
  takeoverUntil: null,
  ...overrides,
})

const respond = (announcements: AnnouncementEntry[]) =>
  vi.mocked(useApiCall).mockResolvedValue({
    serverTime: now.toISOString(),
    announcements,
    quiet: false,
  })

const messages = () =>
  screen
    .queryAllByTestId('overlay-ticker-item')
    .map((item) => item.textContent.trim())

describe('overlay announcements page', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    vi.setSystemTime(now)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('asks for the public announcements only', async () => {
    respond([announcement(1, 'Pizza is here')])

    await renderAsyncComponent(AnnouncementsPage)

    expect(useApiCall).toHaveBeenCalledWith('/general/announcements', {
      query: { publicOnly: true },
    })
    expect(messages()).toContain('Pizza is here')
  })

  it('leaves out a targeted announcement, even after a live update', async () => {
    respond([announcement(1, 'Pizza is here')])
    await renderAsyncComponent(AnnouncementsPage)

    respond([
      announcement(1, 'Pizza is here'),
      announcement(2, 'Only for you', { personal: true }),
      announcement(3, 'Doors open', { createdAt: '2019-11-22T12:30:00.000Z' }),
    ])
    publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)

    await waitFor(() => {
      expect(messages()).toContain('Doors open')
    })
    expect(messages()).not.toContain('Only for you')
  })

  it('keeps an announcement by the server clock when the device clock is ahead', async () => {
    // the stream PC is seven hours ahead, by its own clock the announcement of an hour ago would be too old
    vi.setSystemTime(new Date(now.getTime() + 7 * 60 * 60_000))
    respond([announcement(1, 'Pizza is here')])

    await renderAsyncComponent(AnnouncementsPage)

    expect(messages()).toContain('Pizza is here')
  })

  it('drops an old announcement by the server clock when the device clock is behind', async () => {
    // the stream PC is six hours behind, by its own clock the announcement of seven hours ago would be one hour old
    vi.setSystemTime(new Date(now.getTime() - 6 * 60 * 60_000))
    respond([
      announcement(1, 'Pizza is here', {
        createdAt: '2019-11-22T06:00:00.000Z',
      }),
    ])

    await renderAsyncComponent(AnnouncementsPage)

    expect(messages()).not.toContain('Pizza is here')
  })
})
