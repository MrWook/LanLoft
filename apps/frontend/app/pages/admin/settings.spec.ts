// @vitest-environment jsdom
import { HOME_SECTIONS } from '@repo/shared/src/api/admin/settings/settingsTypes'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import useSettings, {
  type Config,
  type MenuRoutes,
} from '~/composables/useSettings'
import useApiCall from '~/composables/utils/useApiCall'
import useToast, { ToastType } from '~/composables/utils/useToast'
import download from '~/utils/download'
import { Language } from '~/types'
import type { VersionPayloadSchema } from '@repo/shared/src/api/admin/settings/version.schema'
import type { SimulationStatusPayload } from '@repo/shared/src/api/admin/simulation/simulation.schema'
import type { ScreenPanelItem } from '@repo/shared/src/api/general/screen/screenPanels.schema'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useUser from '~/composables/useUser'
import Settings from './settings.vue'
import setMenu from '~~/tests/utils/setMenu'
import { pageTitle } from '~~/tests/utils/pageTitle'

vi.mock('~/utils/getMenu')
vi.mock('~/composables/utils/useApiCall')
vi.mock('~/utils/download', () => ({
  default: vi.fn(),
}))

// The form copies the settings on setup, so a test changes them through config before the page renders.
const renderPage = async (
  menu: MenuRoutes[] = [],
  config: Partial<Config> = {},
) => {
  const { settings } = useSettings()
  settings.value.config = {
    // a party day is stored as midnight UTC
    lanPartyStart: new Date('2026-10-16T00:00:00Z'),
    lanPartyEnd: new Date('2026-10-18T00:00:00Z'),
    language: Language.EN,
    name: 'LanLoft',
    livestreamUrl: 'http://stream.lan/live/lanloft.flv',
    timeZone: 'Europe/Berlin',
    selfRegistration: false,
    selfRegistrationApproval: true,
    screenPanels: ['nowNext', 'playing'],
    screenInterval: 20,
    screenQrCorner: false,
    chatFeatureGroups: false,
    timetableShowTournaments: true,
    announcementsChatRoomId: '',
    homeSections: [...HOME_SECTIONS],
    quietHoursStart: '01:00',
    quietHoursEnd: '09:00',
    helpDeskReminderMinutes: 10,
    dutyReminderMinutes: 15,
    gameServerPollAgentToken: '',
    shopClosed: false,
    shopClosedReason: '',
    shopReopensAt: '',
    shopOpeningHours: '',
    ...config,
  }
  setMenu(menu)
  renderComponent(Settings)
  // The menu tree is filled on mount
  await screen.findByTestId('tree-menu-hint')
  // the page loads the settings with the rights of the admin on mount, which the tests below don't count
  await waitFor(() => {
    expect(useApiCall).toHaveBeenCalledWith('/admin/settings', {
      method: 'get',
    })
  })
  vi.mocked(useApiCall).mockClear()
  return settings
}

const save = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'form.save' }))
  await waitFor(() => {
    expect(useApiCall).toHaveBeenCalled()
  })
}

// A tab with unsaved edits adds the label of its marker to its name.
const openTab = async (key: string) => {
  await userEvent.click(
    screen.getByRole('tab', {
      name: new RegExp(`^pages\\.settings\\.tabs\\.${key}`),
    }),
  )
}

const simulationStatus = (
  status: Partial<SimulationStatusPayload>,
): SimulationStatusPayload => ({
  available: false,
  running: false,
  startedAt: null,
  counts: {},
  refused: 0,
  errors: 0,
  ...status,
})

// Answers the status of the simulation and nothing else, and collects the urls asked for.
const answerSimulation = (status: SimulationStatusPayload) => {
  const urls: string[] = []
  vi.mocked(useApiCall).mockImplementation((url) => {
    urls.push(url)
    return Promise.resolve(url === '/admin/simulation/' ? status : null)
  })
  return urls
}

const toggleMenuEntry = async (name: string) => {
  await userEvent.click(
    within(screen.getByRole('treeitem', { name })).getByRole('checkbox', {
      hidden: true,
    }),
  )
}

// Save stays disabled while the form holds the stored settings, so a test that saves edits a field first.
const editName = async () => {
  await userEvent.type(screen.getByLabelText('pages.settings.name'), '!')
}

const tabNames = () =>
  screen.queryAllByRole('tab').map((tab) => tab.textContent.trim())

const sentBody = () => {
  return vi.mocked(useApiCall).mock.lastCall![1].body as {
    settings: Record<string, unknown>
    menu: number[]
  }
}

describe('settings page', () => {
  it('should set the page title', async () => {
    await renderPage()

    expect(pageTitle()).toBe('menu.system.settings')
  })

  it('should head the page like the other pages', async () => {
    await renderPage()

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'pages.settings.header',
    )
  })

  it('should show the current settings', async () => {
    await renderPage()

    expect(screen.getByLabelText('pages.settings.lanPartyStart')).toHaveValue(
      '2026-10-16',
    )
    expect(screen.getByLabelText('pages.settings.lanPartyEnd')).toHaveValue(
      '2026-10-18',
    )
    expect(screen.getByLabelText('pages.settings.name')).toHaveValue('LanLoft')
    expect(screen.getByText('English')).toBeInTheDocument()
    expect(screen.getByText('Europe/Berlin')).toBeInTheDocument()
    expect(screen.getByLabelText('pages.settings.livestreamUrl')).toHaveValue(
      'http://stream.lan/live/lanloft.flv',
    )
  })

  it('should offer the languages by their own names', async () => {
    await renderPage()

    await userEvent.click(screen.getByLabelText('pages.settings.language'))

    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual([
      'Deutsch',
      'English',
    ])
  })

  it('should save the selected language by its code', async () => {
    await renderPage()

    await userEvent.click(screen.getByLabelText('pages.settings.language'))
    await userEvent.click(
      await screen.findByRole('option', { name: 'Deutsch' }),
    )
    await save()

    expect(sentBody().settings.language).toBe(Language.DE)
  })

  it('should keep Save disabled while nothing changed', async () => {
    await renderPage()

    expect(screen.getByRole('button', { name: 'form.save' })).toBeDisabled()

    await editName()

    expect(screen.getByRole('button', { name: 'form.save' })).toBeEnabled()
  })

  it('should save the settings', async () => {
    await renderPage()

    await editName()
    await save()

    expect(useApiCall).toHaveBeenCalledExactlyOnceWith('/admin/settings', {
      method: 'put',
      body: {
        settings: {
          lanPartyStart: '2026-10-16',
          lanPartyEnd: '2026-10-18',
          language: Language.EN,
          name: 'LanLoft!',
          livestreamUrl: 'http://stream.lan/live/lanloft.flv',
          timeZone: 'Europe/Berlin',
          selfRegistration: 'false',
          selfRegistrationApproval: 'true',
          screenPanels: 'nowNext,playing',
          screenInterval: '20',
          screenQrCorner: 'false',
          chatFeatureGroups: 'false',
          timetableShowTournaments: 'true',
          announcementsChatRoomId: '',
          homeSections: HOME_SECTIONS.join(','),
          quietHoursStart: '01:00',
          quietHoursEnd: '09:00',
          helpDeskReminderMinutes: '10',
          dutyReminderMinutes: '15',
          shopOpeningHours: '',
          gameServerPollAgentToken: '',
        },
        menu: [],
      },
    })
  })

  it('should save the changed settings', async () => {
    const settings = await renderPage()

    await fireEvent.update(
      screen.getByLabelText('pages.settings.lanPartyStart'),
      '2026-10-20',
    )
    await fireEvent.update(
      screen.getByLabelText('pages.settings.lanPartyEnd'),
      '2026-10-22',
    )
    await userEvent.clear(screen.getByLabelText('pages.settings.name'))
    await userEvent.type(screen.getByLabelText('pages.settings.name'), 'Frag')
    await userEvent.clear(screen.getByLabelText('pages.settings.livestreamUrl'))
    await userEvent.type(
      screen.getByLabelText('pages.settings.livestreamUrl'),
      'http://obs.lan/live/stage.flv',
    )
    await save()

    expect(sentBody().settings).toEqual({
      announcementsChatRoomId: '',
      lanPartyStart: '2026-10-20',
      lanPartyEnd: '2026-10-22',
      language: Language.EN,
      name: 'Frag',
      livestreamUrl: 'http://obs.lan/live/stage.flv',
      timeZone: 'Europe/Berlin',
      selfRegistration: 'false',
      selfRegistrationApproval: 'true',
      screenPanels: 'nowNext,playing',
      screenInterval: '20',
      screenQrCorner: 'false',
      chatFeatureGroups: 'false',
      timetableShowTournaments: 'true',
      homeSections: HOME_SECTIONS.join(','),
      quietHoursStart: '01:00',
      quietHoursEnd: '09:00',
      helpDeskReminderMinutes: '10',
      dutyReminderMinutes: '15',
      shopOpeningHours: '',
      gameServerPollAgentToken: '',
    })
    // the app keeps the stored settings until the backend took the new ones
    expect(settings.value.config.name).toBe('LanLoft')
  })

  it('should show the stored settings after a save', async () => {
    const settings = await renderPage()
    vi.mocked(useApiCall)
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce({
        settings: {
          lanPartyStart: '2026-10-20',
          lanPartyEnd: '2026-10-22',
          language: Language.EN,
          name: 'Frag',
          livestreamUrl: '',
          timeZone: 'Europe/Berlin',
        },
        menu: [],
      })

    await userEvent.clear(screen.getByLabelText('pages.settings.name'))
    await userEvent.type(screen.getByLabelText('pages.settings.name'), 'Frag')
    await save()

    await waitFor(() => {
      expect(useApiCall).toHaveBeenLastCalledWith('/admin/settings', {
        method: 'get',
      })
    })
    await waitFor(() => {
      expect(settings.value.config.name).toBe('Frag')
    })
    expect(screen.getByLabelText('pages.settings.lanPartyStart')).toHaveValue(
      '2026-10-20',
    )
  })

  it('should not change the settings of the app while editing', async () => {
    const settings = await renderPage()

    await userEvent.clear(screen.getByLabelText('pages.settings.name'))
    await userEvent.type(screen.getByLabelText('pages.settings.name'), 'Frag')

    expect(settings.value.config.name).toBe('LanLoft')
  })

  // West of Greenwich, the device's zone would read midnight UTC as the day before.
  it('should show the party days as stored whatever the zone of the device', async () => {
    vi.stubEnv('TZ', 'America/Los_Angeles')
    try {
      await renderPage()

      expect(screen.getByLabelText('pages.settings.lanPartyStart')).toHaveValue(
        '2026-10-16',
      )
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('should save the default night', async () => {
    await renderPage()

    await fireEvent.update(
      screen.getByLabelText('pages.settings.quietHoursStart'),
      '02:30',
    )
    await fireEvent.update(
      screen.getByLabelText('pages.settings.quietHoursEnd'),
      '08:00',
    )
    await save()

    expect(sentBody().settings).toMatchObject({
      quietHoursStart: '02:30',
      quietHoursEnd: '08:00',
    })
  })

  it('should save helpDeskReminderMinutes', async () => {
    await renderPage()

    await fireEvent.update(
      screen.getByLabelText('pages.settings.helpDeskReminderMinutes'),
      '15',
    )
    await save()

    expect(sentBody().settings).toMatchObject({ helpDeskReminderMinutes: '15' })
  })

  it('should save dutyReminderMinutes', async () => {
    await renderPage()

    await fireEvent.update(
      screen.getByLabelText('pages.settings.dutyReminderMinutes'),
      '30',
    )
    await save()

    expect(sentBody().settings).toMatchObject({ dutyReminderMinutes: '30' })
  })

  it('should refuse a dutyReminderMinutes above 240', async () => {
    await renderPage()

    await fireEvent.update(
      screen.getByLabelText('pages.settings.dutyReminderMinutes'),
      '241',
    )

    expect(
      await screen.findByText('pages.settings.dutyReminderMinutesRange'),
    ).toBeInTheDocument()
  })

  it('should save two windows', async () => {
    await renderPage()

    await userEvent.click(screen.getByTestId('shop-window-add'))
    await userEvent.click(screen.getByTestId('shop-window-add'))
    const from = document.querySelectorAll<HTMLInputElement>(
      'input[name^="shopWindowFrom"]',
    )
    const until = document.querySelectorAll<HTMLInputElement>(
      'input[name^="shopWindowUntil"]',
    )
    await fireEvent.update(from[0], '10:00')
    await fireEvent.update(until[0], '12:00')
    await fireEvent.update(from[1], '14:00')
    await fireEvent.update(until[1], '22:00')
    await save()

    expect(sentBody().settings).toMatchObject({
      shopOpeningHours: '10:00-12:00,14:00-22:00',
    })
  })

  it('should not save while a window is empty', async () => {
    await renderPage()

    // another unsaved edit, so the button isn't disabled for lack of changes alone
    await fireEvent.update(
      screen.getByLabelText('pages.settings.helpDeskReminderMinutes'),
      '5',
    )
    expect(screen.getByRole('button', { name: 'form.save' })).toBeEnabled()
    await userEvent.click(screen.getByTestId('shop-window-add'))

    expect(screen.getByRole('button', { name: 'form.save' })).toBeDisabled()
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should keep the other windows when the first one is removed', async () => {
    await renderPage()

    await userEvent.click(screen.getByTestId('shop-window-add'))
    await userEvent.click(screen.getByTestId('shop-window-add'))
    const from = document.querySelectorAll<HTMLInputElement>(
      'input[name^="shopWindowFrom"]',
    )
    const until = document.querySelectorAll<HTMLInputElement>(
      'input[name^="shopWindowUntil"]',
    )
    await fireEvent.update(from[0], '08:00')
    await fireEvent.update(until[0], '09:00')
    await fireEvent.update(from[1], '14:00')
    await fireEvent.update(until[1], '22:00')
    await userEvent.click(screen.getAllByTestId('shop-window-remove')[0])
    await save()

    expect(sentBody().settings).toMatchObject({
      shopOpeningHours: '14:00-22:00',
    })
  })

  it('should save 0 to switch the help desk reminder off', async () => {
    await renderPage()

    await fireEvent.update(
      screen.getByLabelText('pages.settings.helpDeskReminderMinutes'),
      '0',
    )
    await save()

    expect(sentBody().settings).toMatchObject({ helpDeskReminderMinutes: '0' })
  })

  it('should refuse a help desk reminder delay above 120 minutes', async () => {
    await renderPage()

    await fireEvent.update(
      screen.getByLabelText('pages.settings.helpDeskReminderMinutes'),
      '121',
    )

    expect(
      await screen.findByText('pages.settings.helpDeskReminderMinutesRange'),
    ).toBeInTheDocument()
  })

  it('should refuse a negative help desk reminder delay', async () => {
    await renderPage()

    await fireEvent.update(
      screen.getByLabelText('pages.settings.helpDeskReminderMinutes'),
      '-1',
    )

    expect(
      await screen.findByText('pages.settings.helpDeskReminderMinutesRange'),
    ).toBeInTheDocument()
  })

  it('should refuse a fractional help desk reminder delay', async () => {
    await renderPage()

    await fireEvent.update(
      screen.getByLabelText('pages.settings.helpDeskReminderMinutes'),
      '2.5',
    )

    expect(
      await screen.findByText('pages.settings.helpDeskReminderMinutesRange'),
    ).toBeInTheDocument()
  })

  it('should show the stored help desk reminder delay in the field', async () => {
    await renderPage(undefined, { helpDeskReminderMinutes: 25 })

    expect(
      screen.getByLabelText('pages.settings.helpDeskReminderMinutes'),
    ).toHaveValue(25)
  })

  it('should save no default night with both fields empty', async () => {
    await renderPage(undefined, { quietHoursStart: '', quietHoursEnd: '' })

    await editName()
    await save()

    expect(sentBody().settings).toMatchObject({
      quietHoursStart: '',
      quietHoursEnd: '',
    })
  })

  it('should not wipe the stored night when the settings were loaded as a guest', async () => {
    // a guest got no night, the admin's own request returns it
    vi.mocked(useApiCall).mockResolvedValueOnce({
      settings: {
        lanPartyStart: '2026-10-16',
        lanPartyEnd: '2026-10-18',
        language: Language.EN,
        name: 'LanLoft',
        livestreamUrl: '',
        timeZone: 'Europe/Berlin',
        quietHoursStart: '01:00',
        quietHoursEnd: '09:00',
      },
      menu: [],
    })
    await renderPage(undefined, { quietHoursStart: '', quietHoursEnd: '' })
    await waitFor(() => {
      expect(
        screen.getByLabelText('pages.settings.quietHoursStart'),
      ).toHaveValue('01:00')
    })

    await editName()
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    await waitFor(() => {
      expect(useApiCall).toHaveBeenCalledWith(
        '/admin/settings',
        expect.objectContaining({ method: 'put' }),
      )
    })
    const putCall = vi
      .mocked(useApiCall)
      .mock.calls.find(([, options]) => options.method === 'put')!
    expect(
      (putCall[1].body as { settings: Record<string, unknown> }).settings,
    ).toMatchObject({ quietHoursStart: '01:00', quietHoursEnd: '09:00' })
  })

  it('should not save a night with only one time', async () => {
    await renderPage(undefined, { quietHoursStart: '01:00', quietHoursEnd: '' })

    await editName()
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    expect(
      await screen.findAllByText('pages.settings.quietHoursPair'),
    ).not.toHaveLength(0)
    expect(useApiCall).not.toHaveBeenCalledWith(
      '/admin/settings',
      expect.objectContaining({ method: 'put' }),
    )
  })

  it('should clear the error of the other time once both are empty', async () => {
    await renderPage(undefined, { quietHoursStart: '01:00', quietHoursEnd: '' })
    await editName()
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))
    expect(
      await screen.findAllByText('pages.settings.quietHoursPair'),
    ).toHaveLength(2)

    await userEvent.clear(
      screen.getByLabelText('pages.settings.quietHoursStart'),
    )

    await waitFor(() => {
      expect(
        screen.queryByText('pages.settings.quietHoursPair'),
      ).not.toBeInTheDocument()
    })
  })

  it('should keep the approval switch disabled while signing up is off', async () => {
    await renderPage()

    expect(
      screen.getByLabelText('pages.settings.selfRegistrationApproval'),
    ).toBeDisabled()
  })

  it('should save signing up without the approval', async () => {
    await renderPage()

    await userEvent.click(
      screen.getByLabelText('pages.settings.selfRegistration'),
    )
    const approval = screen.getByLabelText(
      'pages.settings.selfRegistrationApproval',
    )
    await waitFor(() => {
      expect(approval).toBeEnabled()
    })
    await userEvent.click(approval)
    await save()

    expect(sentBody().settings).toMatchObject({
      selfRegistration: 'true',
      selfRegistrationApproval: 'false',
    })
  })

  it('should save the QR code in the corner of the big screen', async () => {
    await renderPage()

    await userEvent.click(
      screen.getByLabelText('pages.settings.screenQrCorner'),
    )
    await save()

    expect(sentBody().settings.screenQrCorner).toBe('true')
  })

  it('should save chatFeatureGroups', async () => {
    await renderPage()

    await userEvent.click(
      screen.getByLabelText('pages.settings.chatFeatureGroups'),
    )
    await save()

    expect(sentBody().settings.chatFeatureGroups).toBe('true')
  })

  it('should save timetableShowTournaments', async () => {
    await renderPage()

    await userEvent.click(
      screen.getByLabelText('pages.settings.timetableShowTournaments'),
    )
    await save()

    expect(sentBody().settings.timetableShowTournaments).toBe('false')
  })

  it('should list only read-only rooms for the announcement room', async () => {
    grantPermissions('chatRoomsManage')
    const chatRoom = (id: number, name: string, isReadOnly: boolean) => ({
      id,
      name,
      position: id,
      ownerFeature: null,
      ownerFeatureId: null,
      lastMessageId: null,
      isReadOnly,
      createdAt: '2026-12-22T10:00:00.000Z',
    })
    vi.mocked(useApiCall).mockImplementation((url) =>
      Promise.resolve(
        url === '/admin/chat-rooms'
          ? {
              rooms: [chatRoom(1, 'Hall', false), chatRoom(2, 'News', true)],
            }
          : null,
      ),
    )
    await renderPage()

    await userEvent.click(
      await screen.findByLabelText('pages.settings.announcementsChatRoom'),
    )

    expect(await screen.findByRole('option', { name: 'News' })).toBeVisible()
    expect(screen.queryByRole('option', { name: 'Hall' })).toBeNull()
  })

  it('should show the select as loading until the rooms are there', async () => {
    grantPermissions('chatRoomsManage')
    let finishLoad: (value: null) => void = () => undefined
    vi.mocked(useApiCall).mockImplementation((url) =>
      url === '/admin/chat-rooms'
        ? new Promise((resolve) => {
            finishLoad = resolve
          })
        : Promise.resolve(null),
    )
    await renderPage()
    const select = await screen.findByLabelText(
      'pages.settings.announcementsChatRoom',
    )
    const field = select.closest('.v-select')
    const bar = field?.querySelector('[role="progressbar"]')

    expect(bar).toHaveAttribute('aria-hidden', 'false')

    finishLoad(null)

    await waitFor(() => expect(bar).toHaveAttribute('aria-hidden', 'true'))
  })

  it('should save the screen panels in the order they were selected', async () => {
    await renderPage([], { screenPanels: [] })

    await userEvent.click(screen.getByLabelText('pages.settings.screenPanels'))
    await userEvent.click(
      await screen.findByRole('option', {
        name: 'pages.settings.screenPanel.playing',
      }),
    )
    await userEvent.click(
      await screen.findByRole('option', {
        name: 'pages.settings.screenPanel.nowNext',
      }),
    )
    await save()

    expect(sentBody().settings.screenPanels).toBe('playing,nowNext')
  })

  it('should not save without a screen panel', async () => {
    await renderPage([], { screenPanels: [] })

    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    expect(
      await screen.findByText('pages.settings.screenPanelsRequired'),
    ).toBeInTheDocument()
    expect(useApiCall).not.toHaveBeenCalled()
  })

  describe('custom panels', () => {
    const wifi: ScreenPanelItem = {
      id: 3,
      title: 'Wi-Fi',
      markup: 'Network LanLoft',
      imageUrl: null,
      showFrom: null,
      showUntil: null,
    }

    // answers the list of the panels and a create, and nothing else
    const answerPanels = (initial: ScreenPanelItem[]) => {
      const panels = [...initial]
      vi.mocked(useApiCall).mockImplementation((url, options) => {
        // the admin route, as the public one leaves out the panels the setting doesn't name yet
        if (url === '/admin/screen/panels' && options.method === undefined) {
          return Promise.resolve({ panels: [...panels] })
        }
        if (url === '/admin/screen/panels' && options.method === 'post') {
          panels.push(wifi)
          return Promise.resolve(wifi)
        }
        return Promise.resolve(null)
      })
    }

    const panelOptions = async () => {
      await userEvent.click(
        screen.getByLabelText('pages.settings.screenPanels'),
      )
      const options = await screen.findAllByRole('option')
      return options.map((option) => option.textContent.trim())
    }

    it('should create a panel and list it in the picker', async () => {
      grantPermissions('settingsEdit')
      answerPanels([])
      await renderPage()

      await userEvent.click(
        screen.getByRole('button', { name: 'pages.settings.customPanels.add' }),
      )
      await userEvent.type(
        await screen.findByLabelText(
          'pages.settings.customPanels.dialog.title',
        ),
        'Wi-Fi',
      )
      await userEvent.type(
        screen.getByLabelText('pages.settings.customPanels.dialog.markup'),
        'Network LanLoft',
      )
      await userEvent.click(screen.getByRole('button', { name: 'form.submit' }))

      await waitFor(() => {
        expect(useApiCall).toHaveBeenCalledWith('/admin/screen/panels', {
          method: 'post',
          body: {
            title: 'Wi-Fi',
            markup: 'Network LanLoft',
            showFrom: null,
            showUntil: null,
          },
        })
      })
      expect(
        await screen.findByTestId('custom-panel-title-3'),
      ).toHaveTextContent('Wi-Fi')
      expect((await panelOptions()).at(-1)).toBe('Wi-Fi')
    })

    it('should list the custom panels after the fixed ones by their title', async () => {
      grantPermissions('settingsEdit')
      answerPanels([
        { ...wifi, id: 4, title: 'Quiet hours' },
        { ...wifi, id: 5, title: 'Hall' },
      ])
      await renderPage()
      await screen.findByTestId('custom-panel-title-4')

      const options = await panelOptions()

      expect(options.slice(-2)).toEqual(['Hall', 'Quiet hours'])
      expect(options.at(0)).toBe('pages.settings.screenPanel.nowNext')
    })

    it('should save a custom panel picked in the order it was picked', async () => {
      grantPermissions('settingsEdit')
      answerPanels([wifi])
      await renderPage([], { screenPanels: ['playing'] })
      await screen.findByTestId('custom-panel-title-3')

      await userEvent.click(
        screen.getByLabelText('pages.settings.screenPanels'),
      )
      await userEvent.click(
        await screen.findByRole('option', { name: 'Wi-Fi' }),
      )
      await save()

      expect(sentBody().settings.screenPanels).toBe('playing,custom:3')
    })

    it('should keep a custom panel of the setting without the list', async () => {
      await renderPage([], { screenPanels: ['custom:3', 'playing'] })

      await editName()
      await save()

      expect(sentBody().settings.screenPanels).toBe('custom:3,playing')
    })
  })

  it('should save the screen interval in seconds', async () => {
    await renderPage()

    await fireEvent.update(
      screen.getByLabelText('pages.settings.screenInterval'),
      '45',
    )
    await save()

    expect(sentBody().settings.screenInterval).toBe('45')
  })

  it('should not save a screen interval outside of 5 to 300 seconds', async () => {
    await renderPage()

    await fireEvent.update(
      screen.getByLabelText('pages.settings.screenInterval'),
      '3',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    expect(
      await screen.findByText('pages.settings.screenIntervalRange'),
    ).toBeInTheDocument()
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should not save without a name', async () => {
    await renderPage()

    await userEvent.clear(screen.getByLabelText('pages.settings.name'))
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    expect(
      await screen.findByText('form.validation.required'),
    ).toBeInTheDocument()
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should save the time zone picked from the known ones', async () => {
    await renderPage()

    const field = screen.getByRole('combobox', {
      name: 'pages.settings.timeZone',
    })
    await userEvent.clear(field)
    await userEvent.type(field, 'New_York')
    await userEvent.click(
      await screen.findByRole('option', { name: 'America/New_York' }),
    )
    await save()

    expect(sentBody().settings.timeZone).toBe('America/New_York')
  })

  it('should not save without a time zone', async () => {
    await renderPage([], { timeZone: '' })

    await editName()
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    expect(
      await screen.findByText('form.validation.required'),
    ).toBeInTheDocument()
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should save without a livestream', async () => {
    await renderPage()

    await userEvent.clear(screen.getByLabelText('pages.settings.livestreamUrl'))
    await save()

    expect(sentBody().settings.livestreamUrl).toBe('')
  })

  it('should warn of an http stream on an https LanLoft', async () => {
    // a URL has the fields of a location the page and the router read
    vi.stubGlobal(
      'location',
      new URL('https://lanloft.example.org/admin/settings'),
    )
    await renderPage()

    expect(screen.getByTestId('livestream-mixed-content')).toHaveTextContent(
      'pages.settings.livestreamUrlMixedContent',
    )
    await userEvent.clear(screen.getByLabelText('pages.settings.livestreamUrl'))
    await userEvent.type(
      screen.getByLabelText('pages.settings.livestreamUrl'),
      'https://stream.example.org/live/lanloft.flv',
    )
    expect(
      screen.queryByTestId('livestream-mixed-content'),
    ).not.toBeInTheDocument()
  })

  it('should not warn of an http stream on an http LanLoft', async () => {
    await renderPage()

    expect(
      screen.queryByTestId('livestream-mixed-content'),
    ).not.toBeInTheDocument()
  })

  it('should head the general settings in the groups of the docs', async () => {
    await renderPage()

    expect(
      screen
        .getAllByRole('heading', { level: 2 })
        .map((heading) => heading.dataset.testid),
    ).toEqual([
      'settings-group-party',
      'settings-group-accounts',
      'settings-group-screen',
      'settings-group-shop',
      'settings-group-home',
      'settings-group-timetable',
      'settings-group-notifications',
      'settings-group-chat',
      'settings-group-integrations',
    ])
  })

  it('should save the default order of the home sections as moved', async () => {
    await renderPage()

    await userEvent.click(screen.getByTestId('home-section-weekend-up'))
    await save()

    expect(sentBody().settings.homeSections).toBe(
      ['weekend', 'nowNext', ...HOME_SECTIONS.slice(2)].join(','),
    )
  })

  it('should reset the default order to the shipped one', async () => {
    await renderPage([], { homeSections: [...HOME_SECTIONS].reverse() })

    await userEvent.click(
      screen.getByRole('button', { name: 'pages.settings.homeSectionsReset' }),
    )
    await save()

    expect(sentBody().settings.homeSections).toBe(HOME_SECTIONS.join(','))
  })

  it('should not save without a start of the party', async () => {
    await renderPage()

    await userEvent.clear(screen.getByLabelText('pages.settings.lanPartyStart'))
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    expect(
      await screen.findByText('form.validation.required'),
    ).toBeInTheDocument()
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should not save an end before the start', async () => {
    await renderPage()

    await userEvent.clear(screen.getByLabelText('pages.settings.lanPartyEnd'))
    await userEvent.type(
      screen.getByLabelText('pages.settings.lanPartyEnd'),
      '2026-10-15',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    expect(
      await screen.findAllByText('pages.settings.lanPartyEndBeforeStart'),
    ).not.toHaveLength(0)
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should clear the error of the end once an earlier start fixes the days', async () => {
    await renderPage()
    await userEvent.clear(screen.getByLabelText('pages.settings.lanPartyEnd'))
    await userEvent.type(
      screen.getByLabelText('pages.settings.lanPartyEnd'),
      '2026-10-15',
    )
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))
    expect(
      await screen.findAllByText('pages.settings.lanPartyEndBeforeStart'),
    ).toHaveLength(2)

    await userEvent.clear(screen.getByLabelText('pages.settings.lanPartyStart'))
    await userEvent.type(
      screen.getByLabelText('pages.settings.lanPartyStart'),
      '2026-10-14',
    )

    await waitFor(() => {
      expect(
        screen.queryByText('pages.settings.lanPartyEndBeforeStart'),
      ).not.toBeInTheDocument()
    })
  })

  it.each<[string, MenuRoutes[], number[]]>([
    [
      'the active entries',
      [
        { id: 1, key: 'home', isActive: true },
        { id: 2, key: 'faq', isActive: false },
      ],
      [1],
    ],
    [
      'a group with its active children',
      [
        {
          id: 1,
          key: 'general',
          isActive: true,
          children: [
            { id: 2, key: 'rules', isActive: false },
            { id: 3, key: 'faq', isActive: true },
          ],
        },
      ],
      [1, 3],
    ],
    [
      'no group without active children',
      [
        {
          id: 1,
          key: 'general',
          children: [{ id: 2, key: 'rules', isActive: false }],
        },
      ],
      [],
    ],
    [
      'every group above an active entry',
      [
        {
          id: 1,
          key: 'admin',
          isActive: true,
          children: [
            { id: 2, key: 'users', isActive: false },
            {
              id: 3,
              key: 'settings',
              isActive: true,
              children: [{ id: 4, key: 'menu', isActive: true }],
            },
          ],
        },
        { id: 5, key: 'home', isActive: true },
      ],
      [1, 3, 4, 5],
    ],
    [
      'a group stored active without an active child',
      [
        {
          id: 1,
          key: 'general',
          isActive: true,
          children: [{ id: 2, key: 'rules', isActive: false }],
        },
      ],
      [1],
    ],
  ])('should save the menu with %s', async (_, menu, menuIds) => {
    await renderPage(menu)

    await editName()
    await save()

    expect(sentBody().menu).toEqual(menuIds)
  })

  it('should show the tabs the admin may open', async () => {
    grantPermissions('settingsEdit')
    await renderPage()

    expect(tabNames()).toEqual([
      'pages.settings.tabs.general',
      'pages.settings.tabs.menu',
    ])
  })

  // the export route refuses an admin without its own permission, and its button sits on the maintenance tab
  it('should show the maintenance tab with the permission to export alone', async () => {
    grantPermissions('settingsEdit', 'settingsExportDatabase')
    await renderPage()

    expect(tabNames()).toEqual([
      'pages.settings.tabs.general',
      'pages.settings.tabs.menu',
      'pages.settings.tabs.maintenance',
    ])
  })

  it('hides the tab without the permission', async () => {
    grantPermissions('settingsEdit', 'settingsWebhooksEdit')
    await renderPage()

    expect(tabNames()).not.toContain('pages.settings.tabs.webhooks')
  })

  it('shows the webhooks on their tab with the permission to list them', async () => {
    grantPermissions('settingsEdit', 'settingsWebhooksList')
    await renderPage()

    await userEvent.click(
      screen.getByRole('tab', { name: 'pages.settings.tabs.webhooks' }),
    )

    expect(await screen.findByTestId('settings-webhooks')).toBeInTheDocument()
    expect(useApiCall).toHaveBeenCalledWith('/admin/settings/webhooks', {})
  })

  it('should show every tab with all the permissions', async () => {
    grantPermissions(
      'settingsEdit',
      'settingsWebhooksList',
      'settingsExportDatabase',
      'settingsVersion',
      'partiesArchive',
      'simulationStatus',
    )
    answerSimulation(simulationStatus({ available: true }))
    await renderPage()
    await screen.findByRole('tab', { name: 'pages.settings.tabs.simulation' })

    expect(tabNames()).toEqual([
      'pages.settings.tabs.general',
      'pages.settings.tabs.menu',
      'pages.settings.tabs.webhooks',
      'pages.settings.tabs.maintenance',
      'pages.settings.tabs.archive',
      'pages.settings.tabs.simulation',
    ])
  })

  describe('simulation tab', () => {
    it('should hide the tab while the simulation is switched off', async () => {
      grantPermissions('settingsEdit', 'simulationStatus')
      const urls = answerSimulation(simulationStatus({}))
      await renderPage()

      await waitFor(() => {
        expect(urls).toContain('/admin/simulation/')
      })
      expect(tabNames()).not.toContain('pages.settings.tabs.simulation')
    })

    it('should show the tab while the simulation is available', async () => {
      grantPermissions('settingsEdit', 'simulationStatus')
      answerSimulation(simulationStatus({ available: true }))
      await renderPage()

      expect(
        await screen.findByRole('tab', {
          name: 'pages.settings.tabs.simulation',
        }),
      ).toBeInTheDocument()
    })

    it('should show the tab while a simulation still runs', async () => {
      grantPermissions('settingsEdit', 'simulationStatus')
      answerSimulation(simulationStatus({ running: true }))
      await renderPage()

      expect(
        await screen.findByRole('tab', {
          name: 'pages.settings.tabs.simulation',
        }),
      ).toBeInTheDocument()
    })

    it('should not ask for the status without the permission', async () => {
      grantPermissions('settingsEdit')
      const urls = answerSimulation(simulationStatus({ available: true }))
      await renderPage()

      expect(urls).not.toContain('/admin/simulation/')
      expect(tabNames()).not.toContain('pages.settings.tabs.simulation')
    })

    it('should open the tab of the address once the status says available', async () => {
      useRoute().query.tab = 'simulation'
      grantPermissions('settingsEdit', 'simulationStatus')
      answerSimulation(simulationStatus({ available: true }))
      await renderPage()

      expect(await screen.findByTestId('settings-simulation')).toBeVisible()
      expect(
        screen.getByRole('tab', { name: 'pages.settings.tabs.simulation' }),
      ).toHaveAttribute('aria-selected', 'true')
    })

    it('should open the general settings from the address while the simulation is off', async () => {
      useRoute().query.tab = 'simulation'
      grantPermissions('settingsEdit', 'simulationStatus')
      const urls = answerSimulation(simulationStatus({}))
      await renderPage()

      await waitFor(() => {
        expect(urls).toContain('/admin/simulation/')
      })
      expect(
        screen.getByRole('tab', { name: 'pages.settings.tabs.general' }),
      ).toHaveAttribute('aria-selected', 'true')
      expect(screen.getByLabelText('pages.settings.name')).toBeVisible()
    })

    it('should open no tab from the address while the status loads', async () => {
      useRoute().query.tab = 'simulation'
      grantPermissions('settingsEdit', 'simulationStatus')
      let answer: (status: SimulationStatusPayload) => void = () => undefined
      vi.mocked(useApiCall).mockImplementation((url) =>
        url === '/admin/simulation/'
          ? new Promise<SimulationStatusPayload>((resolve) => {
              answer = resolve
            })
          : Promise.resolve(null),
      )
      await renderPage()

      expect(
        screen
          .getAllByRole('tab')
          .filter((tab) => tab.getAttribute('aria-selected') === 'true'),
      ).toEqual([])
      expect(screen.getByLabelText('pages.settings.name')).not.toBeVisible()

      // the card asks again once it shows
      answerSimulation(simulationStatus({ available: true }))
      answer(simulationStatus({ available: true }))

      expect(await screen.findByTestId('settings-simulation')).toBeVisible()
      expect(
        screen.getByRole('tab', { name: 'pages.settings.tabs.simulation' }),
      ).toHaveAttribute('aria-selected', 'true')
    })

    // taking the open tab away under the cursor would leave the admin without the reason the start is disabled
    it('should keep the tab once a run of a switched off simulation is stopped', async () => {
      useRoute().query.tab = 'simulation'
      useUser().user.value.isSuper = true
      grantPermissions('settingsEdit', 'simulationStatus')
      answerSimulation(simulationStatus({ running: true }))
      await renderPage()
      const stop = await screen.findByRole('button', {
        name: 'pages.settings.simulation.stop',
      })

      // the stop answers with the new status
      vi.mocked(useApiCall).mockImplementation((url) =>
        Promise.resolve(
          url.startsWith('/admin/simulation/') ? simulationStatus({}) : null,
        ),
      )
      await userEvent.click(stop)

      expect(await screen.findByTestId('simulation-switched-off')).toBeVisible()
      expect(
        screen.getByRole('tab', { name: 'pages.settings.tabs.simulation' }),
      ).toHaveAttribute('aria-selected', 'true')
      expect(screen.getByTestId('simulation-start')).toBeDisabled()
    })
  })

  describe('unsaved marker', () => {
    const storedSettings = (name: string) => ({
      settings: {
        lanPartyStart: '2026-10-16',
        lanPartyEnd: '2026-10-18',
        language: Language.EN,
        name,
        livestreamUrl: 'http://stream.lan/live/lanloft.flv',
        timeZone: 'Europe/Berlin',
        selfRegistration: 'false',
        selfRegistrationApproval: 'true',
        screenPanels: 'nowNext,playing',
        screenInterval: '20',
        screenQrCorner: 'false',
        chatFeatureGroups: 'false',
        quietHoursStart: '01:00',
        quietHoursEnd: '09:00',
        gameServerPollAgentToken: '',
      },
      menu: ['home'],
    })
    const menu: MenuRoutes[] = [
      { id: 1, key: 'home', isActive: true },
      { id: 2, key: 'faq', isActive: false },
    ]

    it('should mark no tab without an edit', async () => {
      await renderPage(menu)

      expect(
        screen.queryByTestId('settings-tab-unsaved-general'),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByTestId('settings-tab-unsaved-menu'),
      ).not.toBeInTheDocument()
    })

    it('should mark the general tab after an edit, with a label', async () => {
      await renderPage(menu)

      await userEvent.type(screen.getByLabelText('pages.settings.name'), '!')

      expect(
        screen.getByTestId('settings-tab-unsaved-general'),
      ).toBeInTheDocument()
      expect(
        screen.getByRole('tab', { name: /pages\.settings\.tabs\.general/ }),
      ).toHaveAccessibleName(
        'pages.settings.tabs.general pages.settings.tabs.unsaved',
      )
      expect(
        screen.getByTitle('pages.settings.tabs.unsaved'),
      ).toBeInTheDocument()
      expect(
        screen.queryByTestId('settings-tab-unsaved-menu'),
      ).not.toBeInTheDocument()
    })

    it('should unmark the general tab once the edit is reverted', async () => {
      await renderPage(menu)

      await userEvent.type(screen.getByLabelText('pages.settings.name'), '!')
      await userEvent.type(
        screen.getByLabelText('pages.settings.name'),
        '{Backspace}',
      )

      expect(
        screen.queryByTestId('settings-tab-unsaved-general'),
      ).not.toBeInTheDocument()
    })

    it('should unmark the general tab after a save', async () => {
      await renderPage(menu)
      vi.mocked(useApiCall)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(storedSettings('LanLoft!'))

      await userEvent.type(screen.getByLabelText('pages.settings.name'), '!')
      await save()

      await waitFor(() => {
        expect(
          screen.queryByTestId('settings-tab-unsaved-general'),
        ).not.toBeInTheDocument()
      })
      expect(screen.getByLabelText('pages.settings.name')).toHaveValue(
        'LanLoft!',
      )
    })

    describe('when the stored settings change meanwhile', () => {
      // as an archive does, which renames the party and moves its days
      const archive = (settings: Awaited<ReturnType<typeof renderPage>>) => {
        settings.value.config = {
          ...settings.value.config,
          name: 'Next party',
          lanPartyStart: new Date('2027-04-02T00:00:00Z'),
          lanPartyEnd: new Date('2027-04-04T00:00:00Z'),
        }
      }

      it('should show the new values in a form without an edit', async () => {
        const settings = await renderPage(menu)

        archive(settings)

        await waitFor(() => {
          expect(screen.getByLabelText('pages.settings.name')).toHaveValue(
            'Next party',
          )
        })
        expect(
          screen.getByLabelText('pages.settings.lanPartyStart'),
        ).toHaveValue('2027-04-02')
        expect(
          screen.queryByTestId('settings-tab-unsaved-general'),
        ).not.toBeInTheDocument()
        expect(
          screen.queryByTestId('settings-changed-meanwhile'),
        ).not.toBeInTheDocument()
      })

      it('should keep the edits, take the new values into the other fields and say so', async () => {
        const settings = await renderPage(menu)
        await userEvent.clear(screen.getByLabelText('pages.settings.name'))
        await userEvent.type(
          screen.getByLabelText('pages.settings.name'),
          'Frag',
        )

        archive(settings)

        expect(
          await screen.findByTestId('settings-changed-meanwhile'),
        ).toHaveTextContent('pages.settings.changedMeanwhile')
        expect(screen.getByLabelText('pages.settings.name')).toHaveValue('Frag')
        expect(
          screen.getByLabelText('pages.settings.lanPartyStart'),
        ).toHaveValue('2027-04-02')
        expect(
          screen.getByTestId('settings-tab-unsaved-general'),
        ).toBeInTheDocument()
      })

      it('should save the edits with the new values of the other fields', async () => {
        const settings = await renderPage(menu)
        await userEvent.clear(
          screen.getByLabelText('pages.settings.livestreamUrl'),
        )
        await userEvent.type(
          screen.getByLabelText('pages.settings.livestreamUrl'),
          'http://stream.lan/live/next.flv',
        )
        archive(settings)
        await screen.findByTestId('settings-changed-meanwhile')

        await save()

        expect(sentBody().settings).toMatchObject({
          name: 'Next party',
          lanPartyStart: '2027-04-02',
          livestreamUrl: 'http://stream.lan/live/next.flv',
        })
      })

      it('should load the stored values when the edits are discarded', async () => {
        const settings = await renderPage(menu)
        await userEvent.type(screen.getByLabelText('pages.settings.name'), '!')
        archive(settings)

        await userEvent.click(
          await screen.findByRole('button', {
            name: 'pages.settings.changedMeanwhileDiscard',
          }),
        )

        expect(screen.getByLabelText('pages.settings.name')).toHaveValue(
          'Next party',
        )
        expect(
          screen.queryByTestId('settings-changed-meanwhile'),
        ).not.toBeInTheDocument()
        expect(
          screen.queryByTestId('settings-tab-unsaved-general'),
        ).not.toBeInTheDocument()
      })

      it('should drop the notice once the admin undoes the edit', async () => {
        const settings = await renderPage(menu)
        await userEvent.type(screen.getByLabelText('pages.settings.name'), '!')
        archive(settings)
        await screen.findByTestId('settings-changed-meanwhile')

        await userEvent.clear(screen.getByLabelText('pages.settings.name'))
        await userEvent.type(
          screen.getByLabelText('pages.settings.name'),
          'Next party',
        )

        expect(
          screen.queryByTestId('settings-changed-meanwhile'),
        ).not.toBeInTheDocument()
        expect(
          screen.queryByTestId('settings-tab-unsaved-general'),
        ).not.toBeInTheDocument()
      })

      it('should say nothing when the reload brings what the form holds', async () => {
        const settings = await renderPage(menu)
        await userEvent.clear(screen.getByLabelText('pages.settings.name'))
        await userEvent.type(
          screen.getByLabelText('pages.settings.name'),
          'Frag',
        )

        settings.value.config = { ...settings.value.config, name: 'Frag' }

        await waitFor(() => {
          expect(
            screen.queryByTestId('settings-tab-unsaved-general'),
          ).not.toBeInTheDocument()
        })
        expect(
          screen.queryByTestId('settings-changed-meanwhile'),
        ).not.toBeInTheDocument()
      })
    })

    describe('when the stored menu changes meanwhile', () => {
      // as another admin's save or the archive's reload does
      const switchOnFaq = () => {
        useSettings().settings.value.activeMenuKeys = ['home', 'faq']
      }
      const faqCheckbox = () =>
        within(screen.getByRole('treeitem', { name: 'menu.faq' })).getByRole(
          'checkbox',
          { hidden: true },
        )
      const homeCheckbox = () =>
        within(screen.getByRole('treeitem', { name: 'menu.home' })).getByRole(
          'checkbox',
          { hidden: true },
        )

      it('should take the stored menu over without an edit', async () => {
        await renderPage(menu)
        await openTab('menu')

        switchOnFaq()

        await waitFor(() => {
          expect(faqCheckbox()).toBeChecked()
        })
        expect(
          screen.queryByTestId('settings-tab-unsaved-menu'),
        ).not.toBeInTheDocument()
        expect(
          screen.queryByTestId('settings-menu-changed-meanwhile'),
        ).not.toBeInTheDocument()
      })

      it('should keep the edit, take the other entries over and say so', async () => {
        await renderPage(menu)
        await openTab('menu')
        await toggleMenuEntry('menu.home')

        switchOnFaq()

        expect(
          await screen.findByTestId('settings-menu-changed-meanwhile'),
        ).toHaveTextContent('pages.settings.menuChangedMeanwhile')
        expect(faqCheckbox()).toBeChecked()
        expect(homeCheckbox()).not.toBeChecked()
        expect(
          screen.getByTestId('settings-tab-unsaved-menu'),
        ).toBeInTheDocument()
      })

      it('should load the stored menu when the edit is discarded', async () => {
        await renderPage(menu)
        await openTab('menu')
        await toggleMenuEntry('menu.home')
        switchOnFaq()

        await userEvent.click(
          within(
            await screen.findByTestId('settings-menu-changed-meanwhile'),
          ).getByRole('button', {
            name: 'pages.settings.changedMeanwhileDiscard',
          }),
        )

        expect(homeCheckbox()).toBeChecked()
        expect(faqCheckbox()).toBeChecked()
        expect(
          screen.queryByTestId('settings-menu-changed-meanwhile'),
        ).not.toBeInTheDocument()
        expect(
          screen.queryByTestId('settings-tab-unsaved-menu'),
        ).not.toBeInTheDocument()
      })
    })

    describe('leaving the page', () => {
      const leaveGuard = () => {
        const [[guard]] = vi.mocked(onBeforeRouteLeave).mock.calls as [
          [() => boolean],
        ]
        return guard
      }

      it('should leave without asking when nothing is unsaved', async () => {
        await renderPage(menu)
        const confirm = vi.spyOn(window, 'confirm')

        expect(leaveGuard()()).toBe(true)
        expect(confirm).not.toHaveBeenCalled()
      })

      it('should ask before leaving with an unsaved edit of the general settings', async () => {
        await renderPage(menu)
        await userEvent.type(screen.getByLabelText('pages.settings.name'), '!')
        const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)

        expect(leaveGuard()()).toBe(false)
        expect(confirm).toHaveBeenCalledExactlyOnceWith(
          'pages.settings.leaveConfirm',
        )
      })

      it('should ask before leaving with an unsaved edit of the menu', async () => {
        await renderPage(menu)
        await openTab('menu')
        await toggleMenuEntry('menu.faq')
        const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)

        expect(leaveGuard()()).toBe(true)
        expect(confirm).toHaveBeenCalledOnce()
      })

      it('should leave without asking once the edit is saved', async () => {
        await renderPage(menu)
        vi.mocked(useApiCall)
          .mockResolvedValueOnce(true)
          .mockResolvedValueOnce(storedSettings('LanLoft!'))
        await userEvent.type(screen.getByLabelText('pages.settings.name'), '!')
        await save()
        await waitFor(() => {
          expect(
            screen.queryByTestId('settings-tab-unsaved-general'),
          ).not.toBeInTheDocument()
        })
        const confirm = vi.spyOn(window, 'confirm')

        expect(leaveGuard()()).toBe(true)
        expect(confirm).not.toHaveBeenCalled()
      })

      it('should ask the browser before closing with an unsaved edit', async () => {
        await renderPage(menu)

        const clean = new Event('beforeunload', { cancelable: true })
        window.dispatchEvent(clean)
        expect(clean.defaultPrevented).toBe(false)

        await userEvent.type(screen.getByLabelText('pages.settings.name'), '!')
        const edited = new Event('beforeunload', { cancelable: true })
        window.dispatchEvent(edited)
        expect(edited.defaultPrevented).toBe(true)
      })
    })

    it('should mark the menu tab after an edit', async () => {
      await renderPage(menu)
      await openTab('menu')

      await toggleMenuEntry('menu.faq')

      expect(
        screen.getByTestId('settings-tab-unsaved-menu'),
      ).toBeInTheDocument()
      expect(
        screen.queryByTestId('settings-tab-unsaved-general'),
      ).not.toBeInTheDocument()
    })

    it('should unmark the menu tab once the edit is reverted', async () => {
      await renderPage(menu)
      await openTab('menu')

      await toggleMenuEntry('menu.faq')
      await toggleMenuEntry('menu.faq')

      expect(
        screen.queryByTestId('settings-tab-unsaved-menu'),
      ).not.toBeInTheDocument()
    })

    it('should unmark the menu tab after a save', async () => {
      await renderPage(menu)
      vi.mocked(useApiCall)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce({
          ...storedSettings('LanLoft'),
          menu: ['home', 'faq'],
        })
      await openTab('menu')

      await toggleMenuEntry('menu.faq')
      await save()

      await waitFor(() => {
        expect(
          screen.queryByTestId('settings-tab-unsaved-menu'),
        ).not.toBeInTheDocument()
      })
    })

    it('should keep the general tab marked after a save of the menu', async () => {
      await renderPage(menu)
      vi.mocked(useApiCall)
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce({
          ...storedSettings('LanLoft'),
          menu: ['home', 'faq'],
        })

      await userEvent.type(screen.getByLabelText('pages.settings.name'), '!')
      await openTab('menu')
      await toggleMenuEntry('menu.faq')
      await save()

      await waitFor(() => {
        expect(
          screen.queryByTestId('settings-tab-unsaved-menu'),
        ).not.toBeInTheDocument()
      })
      expect(
        screen.getByTestId('settings-tab-unsaved-general'),
      ).toBeInTheDocument()
    })
  })

  describe('update notice', () => {
    const upToDate: VersionPayloadSchema = {
      current: '1.4.0',
      latest: '1.4.0',
      isUpdateAvailable: false,
      releaseUrl: null,
    }
    const outdated: VersionPayloadSchema = {
      current: '1.4.0',
      latest: '1.5.0',
      isUpdateAvailable: true,
      releaseUrl: null,
    }
    const answerVersion = (version: VersionPayloadSchema) => {
      const urls: string[] = []
      vi.mocked(useApiCall).mockImplementation((url) => {
        urls.push(url)
        return Promise.resolve(
          url === '/admin/settings/version' ? version : null,
        )
      })
      return urls
    }

    it('should point to the maintenance on the general tab when an update is available', async () => {
      grantPermissions('settingsEdit', 'settingsVersion')
      answerVersion(outdated)
      await renderPage()

      const notice = await screen.findByTestId('settings-update-notice')
      expect(notice).toBeVisible()
      expect(notice).toHaveTextContent('pages.settings.updateNotice')
      expect(
        screen.queryByTestId('settings-maintenance'),
      ).not.toBeInTheDocument()

      await userEvent.click(
        screen.getByRole('button', { name: 'pages.settings.updateNoticeOpen' }),
      )

      expect(await screen.findByTestId('settings-maintenance')).toBeVisible()
    })

    // the button of the notice is hidden with the general tab, so the focus would be left nowhere
    it('should move the focus to the maintenance tab', async () => {
      grantPermissions('settingsEdit', 'settingsVersion')
      answerVersion(outdated)
      await renderPage()
      await screen.findByTestId('settings-update-notice')

      await userEvent.click(
        screen.getByRole('button', { name: 'pages.settings.updateNoticeOpen' }),
      )

      expect(screen.getByTestId('settings-tab-maintenance')).toHaveFocus()
    })

    it('should show no update notice without an update', async () => {
      grantPermissions('settingsEdit', 'settingsVersion')
      const urls = answerVersion(upToDate)
      await renderPage()

      await waitFor(() => {
        expect(urls).toContain('/admin/settings/version')
      })
      expect(
        screen.queryByTestId('settings-update-notice'),
      ).not.toBeInTheDocument()
    })

    it('should show no update notice without the permission', async () => {
      grantPermissions('settingsEdit')
      const urls = answerVersion(outdated)
      await renderPage()

      expect(urls).not.toContain('/admin/settings/version')
      expect(
        screen.queryByTestId('settings-update-notice'),
      ).not.toBeInTheDocument()
    })
  })

  it('should open the general settings without a tab in the address', async () => {
    await renderPage()

    expect(
      screen.getByRole('tab', { name: 'pages.settings.tabs.general' }),
    ).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByLabelText('pages.settings.name')).toBeVisible()
    expect(screen.queryByTestId('settings-maintenance')).not.toBeInTheDocument()
  })

  it('should open the tab of the address', async () => {
    useRoute().query.tab = 'maintenance'
    grantPermissions('settingsEdit', 'settingsExportDatabase')
    await renderPage()

    expect(screen.getByTestId('maintenance-export-database')).toBeVisible()
    expect(screen.getByLabelText('pages.settings.name')).not.toBeVisible()
  })

  it('should open the general settings for the maintenance tab of the address without a right of it', async () => {
    useRoute().query.tab = 'maintenance'
    grantPermissions('settingsEdit')
    await renderPage()

    expect(screen.queryByTestId('settings-maintenance')).not.toBeInTheDocument()
    expect(screen.getByLabelText('pages.settings.name')).toBeVisible()
  })

  it('should show the storage card with the permission to see the storage', async () => {
    useRoute().query.tab = 'maintenance'
    grantPermissions('settingsEdit', 'settingsStorage')
    await renderPage()

    expect(screen.getByTestId('settings-storage')).toBeVisible()
  })

  it('should hide the storage card without settingsStorage', async () => {
    useRoute().query.tab = 'maintenance'
    grantPermissions('settingsEdit', 'settingsExportDatabase')
    await renderPage()

    expect(screen.queryByTestId('settings-storage')).not.toBeInTheDocument()
  })

  // the export had a tab of its own before it moved into the maintenance tab
  it('should open the general settings for a link to the former database tab', async () => {
    useRoute().query.tab = 'database'
    grantPermissions('settingsEdit', 'settingsExportDatabase')
    await renderPage()

    expect(
      screen.getByRole('tab', { name: 'pages.settings.tabs.general' }),
    ).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByLabelText('pages.settings.name')).toBeVisible()
  })

  it('should save the menu from its own tab without the settings', async () => {
    await renderPage([
      { id: 1, key: 'home', isActive: true },
      { id: 2, key: 'faq', isActive: false },
    ])

    await openTab('menu')
    await toggleMenuEntry('menu.faq')
    await save()

    expect(useApiCall).toHaveBeenCalledExactlyOnceWith('/admin/settings', {
      method: 'put',
      body: { settings: {}, menu: [1, 2] },
    })
  })

  it('should reset the menu to the stored selection', async () => {
    await renderPage([
      { id: 1, key: 'home', isActive: true },
      { id: 2, key: 'faq', isActive: false },
    ])
    await openTab('menu')
    expect(
      screen.queryByRole('button', { name: 'pages.settings.menuReset' }),
    ).not.toBeInTheDocument()

    await toggleMenuEntry('menu.faq')
    await userEvent.click(
      screen.getByRole('button', { name: 'pages.settings.menuReset' }),
    )

    expect(screen.getByRole('treeitem', { name: 'menu.faq' })).toHaveAttribute(
      'aria-selected',
      'false',
    )
    expect(
      screen.queryByTestId('settings-tab-unsaved-menu'),
    ).not.toBeInTheDocument()
  })

  it('should save the stored menu with the general settings', async () => {
    await renderPage([
      { id: 1, key: 'home', isActive: true },
      { id: 2, key: 'faq', isActive: false },
    ])

    await openTab('menu')
    await toggleMenuEntry('menu.faq')
    await openTab('general')
    await editName()
    await save()

    expect(sentBody().menu).toEqual([1])
  })

  it('should keep unsaved general edits when the menu is saved', async () => {
    await renderPage([
      { id: 1, key: 'home', isActive: true },
      { id: 2, key: 'faq', isActive: false },
    ])
    // the menu's save succeeds and reloads the stored settings, which still hold the old name
    vi.mocked(useApiCall)
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce({
        settings: {
          lanPartyStart: '2026-10-16',
          lanPartyEnd: '2026-10-18',
          language: Language.EN,
          name: 'LanLoft',
          livestreamUrl: '',
          timeZone: 'Europe/Berlin',
        },
        menu: [],
      })

    await userEvent.clear(screen.getByLabelText('pages.settings.name'))
    await userEvent.type(screen.getByLabelText('pages.settings.name'), 'Frag')
    await openTab('menu')
    await toggleMenuEntry('menu.faq')
    await save()
    await waitFor(() => {
      expect(useApiCall).toHaveBeenLastCalledWith('/admin/settings', {
        method: 'get',
      })
    })
    await openTab('general')

    expect(screen.getByLabelText('pages.settings.name')).toHaveValue('Frag')
  })

  it('should download the exported database from the maintenance tab', async () => {
    const dump = new Blob(['CREATE TABLE users;'])
    grantPermissions('settingsEdit', 'settingsExportDatabase')
    await renderPage()
    // the dump is mocked after the render, so the settings loaded on mount don't receive it, and only once, as the
    // implementation would outlast the test
    vi.mocked(useApiCall).mockResolvedValueOnce(dump)
    await openTab('maintenance')

    await userEvent.click(screen.getByTestId('maintenance-export-database'))

    expect(useApiCall).toHaveBeenCalledExactlyOnceWith(
      '/admin/settings/export-database',
      { method: 'get', responseType: 'blob' },
    )
    expect(download).toHaveBeenCalledExactlyOnceWith(
      dump,
      expect.stringMatching(/^lanloft-\d{4}-\d{2}-\d{2}\.sql$/) as string,
    )
  })

  it('should save a generated token', async () => {
    await renderPage()

    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.settings.gameServerPollAgentTokenGenerate',
      }),
    )
    await save()

    const token = sentBody().settings.gameServerPollAgentToken as string
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(
      screen.getByLabelText('pages.settings.gameServerPollAgentToken'),
    ).toHaveValue(token)
  })

  it('should ask before replacing the stored token', async () => {
    const stored = 's'.repeat(43)
    await renderPage([], { gameServerPollAgentToken: stored })

    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.settings.gameServerPollAgentTokenGenerate',
      }),
    )

    const dialog = within(await screen.findByRole('dialog'))
    expect(dialog.getByTestId('dialog-confirm-text')).toHaveTextContent(
      'pages.settings.gameServerPollAgentTokenReplaceText',
    )
    expect(
      screen.getByLabelText('pages.settings.gameServerPollAgentToken'),
    ).toHaveValue(stored)

    await userEvent.click(
      dialog.getByRole('button', {
        name: 'pages.settings.gameServerPollAgentTokenGenerate',
      }),
    )

    expect(
      screen.getByLabelText('pages.settings.gameServerPollAgentToken'),
    ).not.toHaveValue(stored)
  })

  it('should replace a token that is not saved yet without asking', async () => {
    await renderPage()
    const button = screen.getByRole('button', {
      name: 'pages.settings.gameServerPollAgentTokenGenerate',
    })

    await userEvent.click(button)
    const first = screen.getByLabelText<HTMLInputElement>(
      'pages.settings.gameServerPollAgentToken',
    ).value
    await userEvent.click(button)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(
      screen.getByLabelText('pages.settings.gameServerPollAgentToken'),
    ).not.toHaveValue(first)
  })

  it('should save a pasted token of the length the backend demands', async () => {
    await renderPage()
    const token = 'p'.repeat(32)

    await userEvent.click(
      screen.getByLabelText('pages.settings.gameServerPollAgentToken'),
    )
    await userEvent.paste(token)
    await save()

    expect(sentBody().settings.gameServerPollAgentToken).toBe(token)
  })

  it('should save a pasted token without the spaces around it', async () => {
    await renderPage()
    const token = 'p'.repeat(32)

    await userEvent.click(
      screen.getByLabelText('pages.settings.gameServerPollAgentToken'),
    )
    await userEvent.paste(` ${token}\t`)
    await save()

    expect(sentBody().settings.gameServerPollAgentToken).toBe(token)
  })

  it('should drop the spaces around a pasted token once the field is left, so the copy has none', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
    await renderPage()
    const token = 'p'.repeat(32)
    const field = screen.getByLabelText(
      'pages.settings.gameServerPollAgentToken',
    )

    await userEvent.click(field)
    await userEvent.paste(` ${token}\n`)
    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.settings.gameServerPollAgentTokenCopy',
      }),
    )

    expect(field).toHaveValue(token)
    expect(writeText).toHaveBeenCalledWith(token)
  })

  it('should not save a token with a space inside', async () => {
    await renderPage()

    await userEvent.click(
      screen.getByLabelText('pages.settings.gameServerPollAgentToken'),
    )
    await userEvent.paste(`${'p'.repeat(16)} ${'p'.repeat(16)}`)
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    expect(
      await screen.findByText('pages.settings.gameServerPollAgentTokenInvalid'),
    ).toBeInTheDocument()
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should not save a token shorter than the backend demands', async () => {
    await renderPage()

    await userEvent.click(
      screen.getByLabelText('pages.settings.gameServerPollAgentToken'),
    )
    await userEvent.paste('p'.repeat(31))
    await userEvent.click(screen.getByRole('button', { name: 'form.save' }))

    expect(
      await screen.findByText('pages.settings.gameServerPollAgentTokenInvalid'),
    ).toBeInTheDocument()
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should clear the token', async () => {
    await renderPage(undefined, { gameServerPollAgentToken: 'a'.repeat(43) })

    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.settings.gameServerPollAgentTokenClear',
      }),
    )
    await save()

    expect(sentBody().settings.gameServerPollAgentToken).toBe('')
  })

  it('should copy the token', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
    await renderPage(undefined, { gameServerPollAgentToken: 'a'.repeat(43) })

    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.settings.gameServerPollAgentTokenCopy',
      }),
    )

    expect(writeText).toHaveBeenCalledWith('a'.repeat(43))
    expect(useToast().type.value).toBe(ToastType.SUCCESS)
    expect(useToast().message.value).toBe(
      'pages.settings.gameServerPollAgentTokenCopied',
    )
  })

  it('should tell the admin to copy by hand without a clipboard', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    })
    await renderPage(undefined, { gameServerPollAgentToken: 'a'.repeat(43) })

    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.settings.gameServerPollAgentTokenCopy',
      }),
    )

    expect(useToast().type.value).toBe(ToastType.ERROR)
    expect(useToast().message.value).toBe(
      'pages.settings.gameServerPollAgentTokenCopyFailed',
    )
  })

  it('should tell the admin to copy by hand when copying is refused', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'))
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
    await renderPage(undefined, { gameServerPollAgentToken: 'a'.repeat(43) })

    await userEvent.click(
      screen.getByRole('button', {
        name: 'pages.settings.gameServerPollAgentTokenCopy',
      }),
    )

    expect(writeText).toHaveBeenCalled()
    expect(useToast().type.value).toBe(ToastType.ERROR)
    expect(useToast().message.value).toBe(
      'pages.settings.gameServerPollAgentTokenCopyFailed',
    )
  })

  it('should link to the big screen, which opens in a new tab', async () => {
    await renderPage()

    const link = screen.getByRole('link', {
      name: 'pages.settings.openScreen',
    })

    expect(link).toHaveAttribute('href', '/screen')
    expect(link).toHaveAttribute('target', '_blank')
  })

  it('should tell where the screen stays awake next to the link', async () => {
    await renderPage()

    expect(screen.getByText('pages.settings.openScreenHint')).toBeVisible()
  })

  it('should open the archive dialog from its own section', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    grantPermissions('partiesArchive')
    await renderPage()
    await openTab('archive')
    const section = screen.getByTestId('settings-archive-party')
    expect(section).toHaveTextContent('pages.settings.archiveParty')

    await userEvent.click(
      within(section).getByRole('button', {
        name: /pages.settings.archiveParty$/,
      }),
    )

    expect(
      await screen.findByText('pages.settings.archive.title'),
    ).toBeVisible()
  })

  it('should hide the archive without the permission to archive', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    grantPermissions('settingsEdit')
    await renderPage()

    expect(
      screen.queryByTestId('settings-archive-party'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText('pages.settings.archive.title'),
    ).not.toBeInTheDocument()
  })
})
