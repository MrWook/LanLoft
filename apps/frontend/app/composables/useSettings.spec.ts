import { describe, expect, it, vi } from 'vitest'
import { HOME_SECTIONS } from '@repo/shared/src/api/admin/settings/settingsTypes'
import useApiCall from '~/composables/utils/useApiCall'
import { Language } from '~/types'
import useSettings, { type MenuRoutes } from './useSettings'

vi.mock('~/composables/utils/useApiCall')

const settingsResponse = {
  settings: {
    lanPartyStart: '2026-10-16T16:00:00.000Z',
    lanPartyEnd: '2026-10-18T12:00:00.000Z',
    language: Language.EN,
    name: 'Rock n Frag',
    livestreamUrl: 'http://stream.lan/live/lanloft.flv',
    timeZone: 'America/New_York',
    selfRegistration: 'true',
    selfRegistrationApproval: 'false',
    screenPanels: 'livestream,nowNext',
    screenInterval: '45',
    screenQrCorner: 'true',
    chatFeatureGroups: 'true',
    timetableShowTournaments: 'false',
    homeSections: 'faq,nowNext',
  },
  menu: ['general', 'rules', 'downloads', 'admin', 'settings'],
}

const findEntry = (menu: MenuRoutes[], key: string): MenuRoutes | undefined => {
  for (const entry of menu) {
    if (entry.key === key) {
      return entry
    }
    const child = findEntry(entry.children ?? [], key)
    if (child) {
      return child
    }
  }
  return undefined
}

describe('useSettings', () => {
  it('should start with the default settings', () => {
    const { settings, menu } = useSettings()

    expect(settings.value.config).toMatchObject({
      language: Language.DE,
      name: 'LanPage',
      livestreamUrl: '',
      timeZone: 'Europe/Berlin',
      selfRegistration: false,
      selfRegistrationApproval: true,
      screenPanels: ['nowNext', 'announcement', 'tournaments', 'playing'],
      screenInterval: 20,
      screenQrCorner: false,
      chatFeatureGroups: false,
      timetableShowTournaments: true,
    })
    expect(menu.value).toEqual([])
  })

  describe('getSettings', () => {
    it('should load the settings', async () => {
      vi.mocked(useApiCall).mockResolvedValue(settingsResponse)
      const { settings, getSettings } = useSettings()

      await getSettings()

      expect(useApiCall).toHaveBeenCalledWith('/admin/settings', {
        method: 'get',
      })
      expect(settings.value.config).toEqual({
        lanPartyStart: new Date('2026-10-16T16:00:00.000Z'),
        lanPartyEnd: new Date('2026-10-18T12:00:00.000Z'),
        language: Language.EN,
        name: 'Rock n Frag',
        livestreamUrl: 'http://stream.lan/live/lanloft.flv',
        timeZone: 'America/New_York',
        selfRegistration: true,
        selfRegistrationApproval: false,
        screenPanels: ['livestream', 'nowNext'],
        screenInterval: 45,
        screenQrCorner: true,
        chatFeatureGroups: true,
        timetableShowTournaments: false,
        announcementsChatRoomId: '',
        // the sections the setting lacks follow the one before them in the default order
        homeSections: [
          'faq',
          'server',
          'gameInformation',
          'rules',
          'nowNext',
          'weekend',
          'firstSteps',
          'gameSearch',
          'tournaments',
          'playing',
        ],
        // the default night is no public setting, so a visitor's response has none
        quietHoursStart: '',
        quietHoursEnd: '',
        helpDeskReminderMinutes: 10,
        dutyReminderMinutes: 15,
        gameServerPollAgentToken: '',
        shopClosed: false,
        shopClosedReason: '',
        shopReopensAt: '',
        shopOpeningHours: '',
      })
    })

    it('should fall back to the default screen settings while they are missing', async () => {
      const response: {
        settings: Partial<typeof settingsResponse.settings>
        menu: string[]
      } = structuredClone(settingsResponse)
      delete response.settings.screenPanels
      delete response.settings.screenInterval
      delete response.settings.screenQrCorner
      delete response.settings.homeSections
      vi.mocked(useApiCall).mockResolvedValue(response)
      const { settings: state, getSettings } = useSettings()

      await getSettings()

      expect(state.value.config).toMatchObject({
        screenPanels: ['nowNext', 'announcement', 'tournaments', 'playing'],
        screenInterval: 20,
        screenQrCorner: false,
        homeSections: HOME_SECTIONS,
      })
    })

    it('should show the tournaments in the timetable while the setting is missing', async () => {
      const response: {
        settings: Partial<typeof settingsResponse.settings>
        menu: string[]
      } = structuredClone(settingsResponse)
      delete response.settings.timetableShowTournaments
      vi.mocked(useApiCall).mockResolvedValue(response)
      const { settings: state, getSettings } = useSettings()

      await getSettings()

      expect(state.value.config.timetableShowTournaments).toBe(true)
    })

    it('should keep signing up off and ask for the approval while the settings are missing', async () => {
      const response: {
        settings: Partial<typeof settingsResponse.settings>
        menu: string[]
      } = structuredClone(settingsResponse)
      delete response.settings.selfRegistration
      delete response.settings.selfRegistrationApproval
      vi.mocked(useApiCall).mockResolvedValue(response)
      const { settings: state, getSettings } = useSettings()

      await getSettings()

      expect(state.value.config).toMatchObject({
        selfRegistration: false,
        selfRegistrationApproval: true,
      })
    })

    it('should only activate the menu entries of the settings', async () => {
      vi.mocked(useApiCall).mockResolvedValue(settingsResponse)
      const { menu: state, getSettings } = useSettings()

      await getSettings()

      const menu = state.value
      expect(findEntry(menu, 'general')?.isActive).toBe(true)
      expect(findEntry(menu, 'rules')?.isActive).toBe(true)
      expect(findEntry(menu, 'faq')?.isActive).toBe(false)
      expect(findEntry(menu, 'downloads')?.isActive).toBe(true)
      expect(findEntry(menu, 'gaming')?.isActive).toBe(false)
      expect(findEntry(menu, 'playing')?.isActive).toBe(false)
    })

    it('should keep only the keys of the active menu entries in the state', async () => {
      vi.mocked(useApiCall).mockResolvedValue(settingsResponse)
      const { settings, getSettings } = useSettings()

      await getSettings()

      // the state goes into the payload of every page, the menu with its icons and titles is built from the keys
      expect(settings.value).toEqual({
        config: expect.any(Object) as unknown,
        activeMenuKeys: ['general', 'rules', 'downloads', 'admin', 'settings'],
      })
    })

    it('should follow a change of the active keys', async () => {
      vi.mocked(useApiCall).mockResolvedValue(settingsResponse)
      const { settings, menu, getSettings } = useSettings()
      await getSettings()

      settings.value.activeMenuKeys = ['general', 'faq']

      expect(findEntry(menu.value, 'faq')?.isActive).toBe(true)
      expect(findEntry(menu.value, 'rules')?.isActive).toBe(false)
    })

    it.each([
      ['general', 'menu.general.title'],
      ['rules', 'menu.general.rules'],
      ['downloads', 'menu.general.downloads'],
      ['settings', 'menu.system.settings'],
    ])('should translate the title of %s from %s', async (key, title) => {
      vi.mocked(useApiCall).mockResolvedValue(settingsResponse)
      const { menu, getSettings } = useSettings()

      await getSettings()

      expect(findEntry(menu.value, key)?.title).toBe(title)
    })

    it('should keep the permission config of the menu entries', async () => {
      vi.mocked(useApiCall).mockResolvedValue(settingsResponse)
      const { menu, getSettings } = useSettings()

      await getSettings()

      expect(findEntry(menu.value, 'settings')).toMatchObject({
        needPermission: true,
        permissionRouteName: 'settingsEdit',
        props: { to: '/admin/settings' },
      })
      expect(findEntry(menu.value, 'rules')?.needPermission).toBeUndefined()
    })

    it('should keep the defaults when the request failed', async () => {
      vi.mocked(useApiCall).mockResolvedValue(null)
      const { settings, menu, getSettings } = useSettings()

      await getSettings()

      expect(settings.value.config.name).toBe('LanPage')
      expect(menu.value).toEqual([])
    })
  })

  describe('isPageActive', () => {
    const menu: MenuRoutes[] = [
      {
        id: 1,
        key: 'general',
        isActive: true,
        children: [
          { id: 2, key: 'rules', isActive: true, props: { to: '/rules' } },
          { id: 3, key: 'faq', isActive: false, props: { to: '/faq' } },
        ],
      },
      {
        id: 4,
        key: 'gaming',
        isActive: false,
        children: [
          { id: 5, key: 'server', isActive: true, props: { to: '/server' } },
        ],
      },
      { id: 6, key: 'timetable', isActive: true, props: { to: '/timetable' } },
    ]

    it.each([
      ['/rules', true],
      ['/timetable', true],
      ['/faq', false],
      // a page is hidden with its parent
      ['/server', false],
      ['/unknown', false],
    ])('should report %s as active: %s', (path, isActive) => {
      expect(useSettings().isPageActive(path, menu)).toBe(isActive)
    })
  })
})
