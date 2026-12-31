// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { fireEvent, screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { NotificationPreferencesPayload } from '@repo/shared/src/api/profile/notificationPreferences.schema'
import {
  NotificationArea,
  QuietHoursMode,
} from '@repo/shared/src/api/notificationAreas'
import renderComponent from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useApiCall from '~/composables/utils/useApiCall'
import useUser from '~/composables/useUser'
import { useChatPingPreferences } from '~/composables/utils/useChatPing'
import setMenu from '~~/tests/utils/setMenu'
import NotificationPreferences from './NotificationPreferences.vue'

vi.mock('~/composables/utils/useApiCall')
vi.mock('~/utils/getMenu')

const payload = (
  overrides: Partial<NotificationPreferencesPayload> = {},
): NotificationPreferencesPayload => ({
  mutedAreas: [],
  quietHours: { mode: QuietHoursMode.DEFAULT },
  defaultQuietHours: { start: '01:00', end: '09:00' },
  ...overrides,
})

const render = async (loaded = payload()) => {
  vi.mocked(useApiCall).mockResolvedValue(loaded)
  renderComponent(NotificationPreferences, {
    global: {
      // shows the parameters, so a label that builds its text around a part can't pass for a whole one
      mocks: {
        $t: (key: string, params?: Record<string, string>) =>
          params ? `${key} ${JSON.stringify(params)}` : key,
      },
    },
  })
  await screen.findAllByRole('checkbox')
}

const lastPut = () => {
  const call = vi
    .mocked(useApiCall)
    .mock.calls.findLast(([, options]) => options.method === 'put')
  return call?.[1].body as unknown
}

describe('NotificationPreferences', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    useUser().user.value.mustChangePassword = false
    grantPermissions('profileNotificationsDetail', 'profileNotificationsEdit')
    setMenu([])
  })

  it('should list a switch per area from the stored preferences', async () => {
    await render(payload({ mutedAreas: [NotificationArea.ORDERS] }))

    expect(useApiCall).toHaveBeenCalledWith(
      '/profile/notifications',
      { method: 'get' },
      expect.any(String),
    )
    expect(screen.getAllByRole('checkbox')).toHaveLength(14)
    expect(
      screen.getByRole('checkbox', {
        name: 'pages.profile.notifications.areas.orders',
      }),
    ).not.toBeChecked()
    expect(
      screen.getByRole('checkbox', {
        name: 'pages.profile.notifications.areas.tournaments',
      }),
    ).toBeChecked()
  })

  it('should leave out the areas whose pages the user cannot open', async () => {
    setMenu([
      {
        id: 1,
        key: 'helpDesk',
        isActive: false,
        props: { to: '/general/help-desk' },
      },
      {
        id: 2,
        key: 'duty',
        isActive: true,
        needPermission: true,
        permissionRouteName: 'dutyList',
        props: { to: '/general/duty' },
      },
      {
        id: 3,
        key: 'orders',
        isActive: true,
        props: { to: '/general/orders' },
      },
    ])

    await render()

    expect(screen.getAllByRole('checkbox')).toHaveLength(12)
    for (const area of ['helpDesk', 'duty']) {
      expect(
        screen.queryByRole('checkbox', {
          name: `pages.profile.notifications.areas.${area}`,
        }),
      ).not.toBeInTheDocument()
    }
    for (const area of ['orders', 'account', 'announcements']) {
      expect(
        screen.getByRole('checkbox', {
          name: `pages.profile.notifications.areas.${area}`,
        }),
      ).toBeInTheDocument()
    }
  })

  it('should show the storage area only to a user who gets its notifications', async () => {
    await render()

    expect(
      screen.queryByRole('checkbox', {
        name: 'pages.profile.notifications.areas.storage',
      }),
    ).not.toBeInTheDocument()
  })

  it('should show the storage area to a user with the storage permission', async () => {
    grantPermissions(
      'profileNotificationsDetail',
      'profileNotificationsEdit',
      'settingsStorage',
    )

    await render()

    expect(
      screen.getByRole('checkbox', {
        name: 'pages.profile.notifications.areas.storage',
      }),
    ).toBeInTheDocument()
  })

  it('should keep a hidden muted area muted when another one is toggled', async () => {
    setMenu([
      {
        id: 1,
        key: 'helpDesk',
        isActive: false,
        props: { to: '/general/help-desk' },
      },
    ])
    await render(payload({ mutedAreas: [NotificationArea.HELP_DESK] }))
    vi.mocked(useApiCall).mockResolvedValue(payload())

    await userEvent.click(
      screen.getByRole('checkbox', {
        name: 'pages.profile.notifications.areas.orders',
      }),
    )

    await waitFor(() => {
      expect(lastPut()).toEqual({
        mutedAreas: [NotificationArea.HELP_DESK, NotificationArea.ORDERS],
        quietHours: { mode: QuietHoursMode.DEFAULT },
      })
    })
  })

  it('should save a muted area with the current night', async () => {
    await render(payload({ quietHours: { mode: QuietHoursMode.OFF } }))

    await userEvent.click(
      screen.getByRole('checkbox', {
        name: 'pages.profile.notifications.areas.tournaments',
      }),
    )

    await waitFor(() => {
      expect(lastPut()).toEqual({
        mutedAreas: [NotificationArea.TOURNAMENTS],
        quietHours: { mode: QuietHoursMode.OFF },
      })
    })
  })

  it('should hand the loaded and the saved preferences to the chat blip', async () => {
    const loaded = payload()
    await render(loaded)
    expect(useChatPingPreferences().value).toEqual(loaded)

    const saved = payload({ mutedAreas: [NotificationArea.CHAT] })
    vi.mocked(useApiCall).mockResolvedValue(saved)
    await userEvent.click(
      screen.getByRole('checkbox', {
        name: 'pages.profile.notifications.areas.chat',
      }),
    )

    await waitFor(() => {
      expect(useChatPingPreferences().value).toEqual(saved)
    })
  })

  it('should name the hours of the orga on the default option', async () => {
    await render()

    expect(
      screen.getByText(
        'pages.profile.notifications.quietDefault {"hours":"01:00–09:00"}',
      ),
    ).toBeInTheDocument()
  })

  it('should say that equal own hours mean no night', async () => {
    await render(
      payload({
        quietHours: {
          mode: QuietHoursMode.CUSTOM,
          start: '22:00',
          end: '22:00',
        },
      }),
    )

    expect(
      screen.getByText('pages.profile.notifications.quietCustomHint'),
    ).toBeInTheDocument()
  })

  it('should say that no hours are set when the party has no default night', async () => {
    await render(payload({ defaultQuietHours: null }))

    expect(
      screen.getByText(
        'pages.profile.notifications.quietDefault {"hours":"pages.profile.notifications.quietDefaultNone"}',
      ),
    ).toBeInTheDocument()
  })

  it('should save the own hours once both fields hold a time', async () => {
    await render()

    await userEvent.click(
      screen.getByRole('radio', {
        name: 'pages.profile.notifications.quietCustom',
      }),
    )
    // an incomplete choice is kept, not sent: the backend would refuse it
    expect(lastPut()).toBeUndefined()

    await fireEvent.update(
      screen.getByLabelText('pages.profile.notifications.quietStart'),
      '22:30',
    )
    expect(lastPut()).toBeUndefined()
    await fireEvent.update(
      screen.getByLabelText('pages.profile.notifications.quietEnd'),
      '07:15',
    )

    await waitFor(() => {
      expect(lastPut()).toEqual({
        mutedAreas: [],
        quietHours: {
          mode: QuietHoursMode.CUSTOM,
          start: '22:30',
          end: '07:15',
        },
      })
    })
  })

  it('should save no night at once', async () => {
    await render()

    await userEvent.click(
      screen.getByRole('radio', {
        name: 'pages.profile.notifications.quietOff',
      }),
    )

    await waitFor(() => {
      expect(lastPut()).toEqual({
        mutedAreas: [],
        quietHours: { mode: QuietHoursMode.OFF },
      })
    })
  })

  it('should show the stored own hours', async () => {
    await render(
      payload({
        quietHours: {
          mode: QuietHoursMode.CUSTOM,
          start: '23:00',
          end: '06:00',
        },
      }),
    )

    expect(
      screen.getByLabelText('pages.profile.notifications.quietStart'),
    ).toHaveValue('23:00')
    expect(
      screen.getByLabelText('pages.profile.notifications.quietEnd'),
    ).toHaveValue('06:00')
  })

  it('should keep the newest hours when the answers arrive out of order', async () => {
    await render()
    await userEvent.click(
      screen.getByRole('radio', {
        name: 'pages.profile.notifications.quietCustom',
      }),
    )
    const answers: ((value: NotificationPreferencesPayload) => void)[] = []
    vi.mocked(useApiCall).mockImplementation(
      () =>
        new Promise((resolve) => {
          answers.push(resolve)
        }),
    )
    const start = screen.getByLabelText(
      'pages.profile.notifications.quietStart',
    )
    const end = screen.getByLabelText('pages.profile.notifications.quietEnd')
    await fireEvent.update(start, '22:00')
    await fireEvent.update(end, '06:00')
    await fireEvent.update(end, '07:00')
    expect(answers).toHaveLength(2)

    const custom = (to: string) =>
      payload({
        quietHours: { mode: QuietHoursMode.CUSTOM, start: '22:00', end: to },
      })
    answers[1](custom('07:00'))
    answers[0](custom('06:00'))

    await waitFor(() => {
      expect(end).toHaveValue('07:00')
    })
    expect(start).toHaveValue('22:00')
  })

  it('should keep the own hours choice when an area is toggled meanwhile', async () => {
    await render()
    await userEvent.click(
      screen.getByRole('radio', {
        name: 'pages.profile.notifications.quietCustom',
      }),
    )
    await fireEvent.update(
      screen.getByLabelText('pages.profile.notifications.quietStart'),
      '22:00',
    )
    vi.mocked(useApiCall).mockResolvedValue(
      payload({ mutedAreas: [NotificationArea.ORDERS] }),
    )

    await userEvent.click(
      screen.getByRole('checkbox', {
        name: 'pages.profile.notifications.areas.orders',
      }),
    )

    await waitFor(() => {
      expect(lastPut()).toEqual({
        mutedAreas: [NotificationArea.ORDERS],
        quietHours: { mode: QuietHoursMode.DEFAULT },
      })
    })
    expect(
      screen.getByRole('radio', {
        name: 'pages.profile.notifications.quietCustom',
      }),
    ).toBeChecked()
    expect(
      screen.getByLabelText('pages.profile.notifications.quietStart'),
    ).toHaveValue('22:00')
  })

  it('should not load nor show anything without the permission', () => {
    grantPermissions()
    renderComponent(NotificationPreferences)

    expect(useApiCall).not.toHaveBeenCalled()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('should load only once the password was changed', async () => {
    // the backend refuses everything but the password change meanwhile, and its toast would cover the login's
    useUser().user.value.mustChangePassword = true
    const loaded = render()
    await nextTick()

    expect(useApiCall).not.toHaveBeenCalled()

    useUser().user.value.mustChangePassword = false
    await loaded

    expect(useApiCall).toHaveBeenCalledExactlyOnceWith(
      '/profile/notifications',
      { method: 'get' },
      expect.any(String),
    )
  })
})
