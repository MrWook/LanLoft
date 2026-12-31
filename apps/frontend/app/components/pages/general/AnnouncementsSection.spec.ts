// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import type {
  AnnouncementEntry,
  ListAnnouncementsPayloadSchema,
} from '@repo/shared/src/api/general/announcements/listAnnouncements.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import {
  publishLiveUpdate,
  setLiveUpdatesConnected,
} from '~~/tests/utils/liveUpdates'
import pollInterval from '~/utils/pollInterval'
import useSettings from '~/composables/useSettings'
import useUser from '~/composables/useUser'
import AnnouncementsSection from './AnnouncementsSection.vue'

const { apiList, apiCreate, apiDelete } = vi.hoisted(() => ({
  apiList: vi.fn(),
  apiCreate: vi.fn(),
  apiDelete: vi.fn(),
}))
// The requests are mocked, the permissions follow the logged in user like in the app
vi.mock(
  '~/composables/pages/general/useAnnouncements',
  async (importOriginal) => {
    const { default: useAnnouncements } =
      await importOriginal<
        typeof import('~/composables/pages/general/useAnnouncements')
      >()
    return {
      default: () => ({
        ...useAnnouncements(),
        apiList,
        apiCreate,
        apiDelete,
      }),
    }
  },
)

// Stands in for the posting dialog, which has its own spec
const DialogAnnouncement = defineComponent({
  props: { modelValue: { type: Boolean, default: false } },
  emits: ['save'],
  setup: (props, { emit }) => {
    const save = () => {
      emit('save')
    }
    return () =>
      props.modelValue
        ? h('div', { 'data-testid': 'dialog-announcement' }, [
            h('button', { onClick: save }, 'dialog save'),
          ])
        : null
  },
})

// Times in Europe/Berlin (UTC+1 in November), the time zone of the LAN party unless a spec sets another
const inBerlin = (time: string) => new Date(`${time}+01:00`)
const at = (time: string) => inBerlin(time).toISOString()
const now = inBerlin('2019-11-22T14:00:00')

const announcement = (
  id: number,
  message: string,
  createdAt: string,
): AnnouncementEntry => ({
  id,
  message,
  createdAt,
  personal: false,
  silent: false,
  takeoverUntil: null,
})

// the api sends the newest first
const announcements = [
  announcement(6, 'Pizza ist da', at('2019-11-22T13:50:00')),
  announcement(5, 'Turnier startet', at('2019-11-22T13:00:00')),
  announcement(4, 'Strom ist wieder da', at('2019-11-22T12:00:00')),
  announcement(3, 'Frühstück um 10', at('2019-11-22T10:00:00')),
  announcement(2, 'Bitte Müll mitnehmen', at('2019-11-22T09:00:00')),
  announcement(1, 'Willkommen', at('2019-11-22T08:00:00')),
]

const payload = (
  entries: AnnouncementEntry[] = announcements,
): ListAnnouncementsPayloadSchema => ({
  serverTime: now.toISOString(),
  announcements: entries,
  quiet: false,
})

const renderSection = (
  entries: AnnouncementEntry[] = announcements,
  props: InstanceType<typeof AnnouncementsSection>['$props'] = {},
) => {
  apiList.mockResolvedValue(payload(entries))
  return renderAsyncComponent(AnnouncementsSection, {
    props,
    global: { stubs: { DialogAnnouncement } },
  })
}

const getEntries = () => screen.getAllByTestId('announcement-entry')

describe('AnnouncementsSection', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now, toFake: ['Date'] })
    apiList.mockReset()
    apiCreate.mockReset()
    apiDelete.mockReset()
    apiDelete.mockResolvedValue({ id: 5 })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should list the newest five, newest first', async () => {
    await renderSection()

    expect(getEntries()).toHaveLength(5)
    expect(
      getEntries().map((entry) =>
        entry.textContent.includes(announcements[0].message),
      ),
    ).toEqual([true, false, false, false, false])
    expect(getEntries()[0]).toHaveClass('announcement-entry--newest')
    expect(getEntries()[1]).not.toHaveClass('announcement-entry--newest')
    expect(screen.queryByText('Willkommen')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent(
      'pages.announcements.header',
    )
  })

  it('should show as many announcements as maxEntries', async () => {
    await renderSection(announcements, { maxEntries: 2 })

    expect(getEntries()).toHaveLength(2)
  })

  it('should show the time of the announcement, the newest one highlighted', async () => {
    await renderSection()

    const times = screen.getAllByTestId('announcement-time')
    expect(times[0]).toHaveTextContent('13:50')
    expect(times[1]).toHaveTextContent('13:00')
    expect(times[0]).toHaveClass('text-announcement')
    expect(times[1]).not.toHaveClass('text-announcement')
  })

  it('should show the weekday for an earlier day', async () => {
    await renderSection([
      announcement(2, 'Pizza ist da', at('2019-11-22T13:50:00')),
      announcement(1, 'Gestern', at('2019-11-21T20:15:00')),
    ])

    const [today, yesterday] = screen.getAllByTestId('announcement-time')
    expect(today).not.toHaveTextContent('weekDayShort')
    expect(yesterday).toHaveTextContent('weekDayShort')
    expect(yesterday).toHaveTextContent('20:15')
  })

  // 05:00 of the same day in Berlin, 23:00 of the day before in New York, where it is 08:00 now
  it.each([
    ['Europe/Berlin', '05:00', false],
    ['America/New_York', '23:00', true],
  ])(
    'should show the time and the day in %s, the time zone of the LAN party',
    async (timeZone, time, isEarlierDay) => {
      useSettings().settings.value.config.timeZone = timeZone

      await renderSection([
        announcement(1, 'Frühstück', at('2019-11-22T05:00:00')),
      ])

      const shown = screen.getByTestId('announcement-time')
      expect(shown).toHaveTextContent(time)
      expect(shown.textContent.includes('weekDayShort')).toBe(isEarlierDay)
    },
  )

  it('should name the weekday once the day is over', async () => {
    vi.useFakeTimers({ now, toFake: ['Date', 'setInterval', 'clearInterval'] })
    await renderSection([
      announcement(1, 'Pizza ist da', at('2019-11-22T13:50:00')),
    ])
    expect(screen.getByTestId('announcement-time')).not.toHaveTextContent(
      'weekDayShort',
    )

    vi.setSystemTime(inBerlin('2019-11-23T00:30:00'))
    await vi.advanceTimersByTimeAsync(pollInterval)

    expect(screen.getByTestId('announcement-time')).toHaveTextContent(
      'weekDayShort',
    )
  })

  it('should show markup in a message as text', async () => {
    await renderSection([
      announcement(1, '<b>Pizza</b>', at('2019-11-22T13:50:00')),
    ])

    expect(screen.getByText('<b>Pizza</b>')).toBeInTheDocument()
    expect(
      screen.getByTestId('announcements-section').querySelector('b'),
    ).toBeNull()
  })

  it('should refresh when an announcement is published', async () => {
    setLiveUpdatesConnected(true)
    await renderSection()
    apiList.mockResolvedValue(
      payload([
        announcement(7, 'Preisverleihung', at('2019-11-22T13:59:00')),
        ...announcements,
      ]),
    )

    publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
    await flushPromises()

    expect(apiList).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Preisverleihung')).toBeInTheDocument()
  })

  it('should render nothing for an attendee without announcements', async () => {
    await renderSection([])

    expect(
      screen.queryByTestId('announcements-section'),
    ).not.toBeInTheDocument()
    expect(screen.queryByTestId('page-header')).not.toBeInTheDocument()
  })

  it('should render nothing when the first load fails', async () => {
    apiList.mockResolvedValue(null)
    await renderAsyncComponent(AnnouncementsSection)

    expect(
      screen.queryByTestId('announcements-section'),
    ).not.toBeInTheDocument()
  })

  // the api calls resolve null on an error, e.g. while the backend restarts
  it('should keep the last loaded announcements when a live update refresh fails', async () => {
    setLiveUpdatesConnected(true)
    await renderSection()
    apiList.mockResolvedValue(null)

    publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
    await flushPromises()

    expect(apiList).toHaveBeenCalledTimes(2)
    expect(getEntries()).toHaveLength(5)
    expect(screen.getByText('Pizza ist da')).toBeInTheDocument()
  })

  it('should keep the last loaded announcements when polling fails while the live updates are down', async () => {
    vi.useFakeTimers({ now, toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    await renderSection()
    apiList.mockResolvedValue(null)

    await vi.advanceTimersByTimeAsync(pollInterval)

    expect(apiList).toHaveBeenCalledTimes(2)
    expect(getEntries()).toHaveLength(5)
  })

  // Nuxt does not run the handler of useAsyncData in the browser while hydrating the page, the server delivered the data
  describe('after the server delivered the announcements', () => {
    const hydrateWith = (hydrated: ListAnnouncementsPayloadSchema) => {
      vi.stubGlobal(
        'useAsyncData',
        vi.fn(async (_key: string, handler: () => Promise<unknown>) => {
          const data = ref<unknown>(hydrated)
          return {
            data,
            status: ref('success'),
            refresh: vi.fn(async () => {
              data.value = await handler()
            }),
          }
        }),
      )
      apiList.mockResolvedValue(null)
    }

    it('should keep them when the first live update refresh fails', async () => {
      hydrateWith(payload())
      setLiveUpdatesConnected(true)
      await renderAsyncComponent(AnnouncementsSection)
      expect(apiList).not.toHaveBeenCalled()
      expect(getEntries()).toHaveLength(5)

      publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
      await flushPromises()

      expect(apiList).toHaveBeenCalledOnce()
      expect(getEntries()).toHaveLength(5)
    })

    it('should keep them when the first poll fails while the live updates are down', async () => {
      vi.useFakeTimers({ now, toFake: ['Date', 'setTimeout', 'clearTimeout'] })
      hydrateWith(payload())
      grantPermissions('announcementsCreate')
      await renderAsyncComponent(AnnouncementsSection)

      await vi.advanceTimersByTimeAsync(pollInterval)

      expect(apiList).toHaveBeenCalledOnce()
      expect(getEntries()).toHaveLength(5)
      expect(
        screen.queryByText('pages.announcements.empty'),
      ).not.toBeInTheDocument()
    })
  })

  it('should not tell organizers there are no announcements when a refresh fails', async () => {
    grantPermissions('announcementsCreate')
    setLiveUpdatesConnected(true)
    await renderSection()
    apiList.mockResolvedValue(null)

    publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
    await flushPromises()

    expect(getEntries()).toHaveLength(5)
    expect(
      screen.queryByText('pages.announcements.empty'),
    ).not.toBeInTheDocument()
  })

  it('should not tell organizers there are no announcements before a load succeeded', async () => {
    grantPermissions('announcementsCreate')
    setLiveUpdatesConnected(true)
    apiList.mockResolvedValue(null)
    await renderAsyncComponent(AnnouncementsSection, {
      global: { stubs: { DialogAnnouncement } },
    })

    expect(screen.getByTestId('announcements-section')).toBeInTheDocument()
    expect(screen.getByTestId('dialog-open-add')).toBeVisible()
    expect(
      screen.queryByText('pages.announcements.empty'),
    ).not.toBeInTheDocument()

    apiList.mockResolvedValue(payload([]))
    publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
    await flushPromises()

    expect(screen.getByText('pages.announcements.empty')).toBeInTheDocument()
  })

  it('should show the announcements of the next successful refresh after a failed one', async () => {
    setLiveUpdatesConnected(true)
    await renderSection()
    apiList.mockResolvedValue(null)
    publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
    await flushPromises()
    apiList.mockResolvedValue(
      payload([announcement(7, 'Preisverleihung', at('2019-11-22T13:59:00'))]),
    )

    publishLiveUpdate(LiveUpdateTopic.ANNOUNCEMENTS)
    await flushPromises()

    expect(getEntries()).toHaveLength(1)
    expect(screen.getByText('Preisverleihung')).toBeInTheDocument()
  })

  it('should show the empty state and the add button to organizers', async () => {
    grantPermissions('announcementsCreate')

    await renderSection([])

    expect(screen.getByTestId('announcements-section')).toBeInTheDocument()
    expect(screen.getByText('pages.announcements.empty')).toBeInTheDocument()
    expect(screen.getByTestId('dialog-open-add')).toBeVisible()
  })

  it('should not show the empty state while there are announcements', async () => {
    grantPermissions('announcementsCreate')

    await renderSection()

    expect(
      screen.queryByText('pages.announcements.empty'),
    ).not.toBeInTheDocument()
  })

  it('should hide the add button from attendees', async () => {
    await renderSection()

    expect(screen.queryByTestId('dialog-open-add')).not.toBeInTheDocument()
  })

  it('should open the dialog to post and reload the announcements after it saved', async () => {
    grantPermissions('announcementsCreate')
    await renderSection()
    expect(screen.queryByTestId('dialog-announcement')).not.toBeInTheDocument()

    await userEvent.click(screen.getByTestId('dialog-open-add'))
    await userEvent.click(screen.getByRole('button', { name: 'dialog save' }))

    expect(apiList).toHaveBeenCalledTimes(2)
  })

  it('should delete an announcement after confirming', async () => {
    grantPermissions('announcementsDelete')
    await renderSection()

    await userEvent.click(within(getEntries()[1]).getByTestId('button-delete'))
    expect(
      await screen.findByText('dialog.confirm.textNamed'),
    ).toBeInTheDocument()
    expect(useI18n().t).toHaveBeenCalledWith('dialog.confirm.textNamed', {
      name: 'Turnier startet',
    })
    await userEvent.click(screen.getByRole('button', { name: 'form.delete' }))

    expect(apiDelete).toHaveBeenCalledExactlyOnceWith(5)
    expect(apiList).toHaveBeenCalledTimes(2)
  })

  it('should not delete an announcement when the confirmation is cancelled', async () => {
    grantPermissions('announcementsDelete')
    await renderSection()

    await userEvent.click(within(getEntries()[1]).getByTestId('button-delete'))
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.cancel' }),
    )

    expect(apiDelete).not.toHaveBeenCalled()
  })

  it('should not reload the announcements when deleting fails', async () => {
    grantPermissions('announcementsDelete')
    apiDelete.mockResolvedValue(null)
    await renderSection()

    await userEvent.click(within(getEntries()[1]).getByTestId('button-delete'))
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )

    expect(apiDelete).toHaveBeenCalledExactlyOnceWith(5)
    expect(apiList).toHaveBeenCalledTimes(1)
  })

  it('should hide the delete buttons from attendees', async () => {
    await renderSection()

    expect(screen.queryByTestId('button-delete')).not.toBeInTheDocument()
  })

  it.each([
    ['logs in', null, 5],
    ['logs out', 5, null],
  ])(
    'should reload the announcements when the user %s',
    async (_name, userIdBefore, userIdAfter) => {
      // the ones targeted at the user come with the list
      const { user } = useUser()
      user.value.userId = userIdBefore
      await renderSection()
      apiList.mockResolvedValue(payload([announcements[1]]))

      user.value.userId = userIdAfter
      await flushPromises()

      expect(apiList).toHaveBeenCalledTimes(2)
      expect(getEntries()).toHaveLength(1)
    },
  )
})
