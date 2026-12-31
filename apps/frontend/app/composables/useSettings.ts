import { addDays } from 'date-fns'
import useApiCall from '~/composables/utils/useApiCall'
import getMenu from '~/utils/getMenu'
import { Language } from '~/types'
import type { HomeSection } from '@repo/shared/src/api/admin/settings/settingsTypes'
import { parseHomeSections } from '@repo/shared/src/homeSections/resolveHomeSections'
import {
  parseScreenInterval,
  parseScreenPanels,
  type ScreenPanelEntry,
} from '~/composables/pages/general/useScreenRotation'

// The delay of the help desk reminder in minutes while the backend sends none, as its own default
const DEFAULT_HELP_DESK_REMINDER_MINUTES = 10

export interface Config {
  lanPartyStart: Date
  lanPartyEnd: Date
  language: Language
  name: string
  // the FLV stream of the livestream page, empty while there is none
  livestreamUrl: string
  // the IANA time zone of the LAN party, see useTimeZone
  timeZone: string
  // visitors may sign up on their own, else only an admin creates accounts
  selfRegistration: boolean
  // a signed up account waits until an admin activates it
  selfRegistrationApproval: boolean
  // the panels of the big screen in the order they rotate
  screenPanels: ScreenPanelEntry[]
  // the seconds a panel of the big screen stays on show
  screenInterval: number
  // every panel of the big screen carries a small QR code of LanLoft in its corner
  screenQrCorner: boolean
  // the teams of a tournament and the searches of a game open a chat group of their own
  chatFeatureGroups: boolean
  // the timetable lists the starts of the tournaments, which also decides whether their starts are reminded of
  timetableShowTournaments: boolean
  // the id of the read-only chat room that announcements to everyone are posted into, empty for none
  announcementsChatRoomId: string
  // the party's order of the sections of the home page, the order of a player who set none
  homeSections: HomeSection[]
  // the default night of the push notifications as HH:mm, both empty while there is none
  quietHoursStart: string
  quietHoursEnd: string
  // the minutes an open help request waits before it reminds the duty (twice as long for the orga), 0 switches it off
  helpDeskReminderMinutes: number
  // the minutes before a duty shift starts that its holder is reminded, 0 switches it off
  dutyReminderMinutes: number
  // the secret of the game server poll agent, empty while the server polls itself; only a holder of settingsEdit gets it
  gameServerPollAgentToken: string
  // the counter's switch of the shop, with the reason and the expected reopening (ISO, empty without one)
  shopClosed: boolean
  shopClosedReason: string
  shopReopensAt: string
  // the daily windows the shop is open as HH:MM-HH:MM, comma separated, empty means always open
  shopOpeningHours: string
}

export interface MenuRoutes {
  id: number
  key: string
  title?: string
  children?: MenuRoutes[]
  props?: {
    prependIcon?: string
    to?: string
  }
  needPermission?: boolean
  // Route config name that grants access to the page, for pages whose GET route is public (see usePermissions)
  permissionRouteName?: string
  isActive?: boolean
}

export interface Settings {
  config: Config
  // the keys of the menu entries an admin switched on, null until the settings loaded; the menu is built from them
  activeMenuKeys: string[] | null
}

interface SettingsResponse {
  settings: {
    lanPartyStart: string
    lanPartyEnd: string
    language: Language
    name: string
    livestreamUrl: string
    timeZone: string
    // 'true' or 'false', the settings are strings; missing before their migration ran
    selfRegistration?: string
    selfRegistrationApproval?: string
    screenPanels?: string
    screenInterval?: string
    screenQrCorner?: string
    chatFeatureGroups?: string
    timetableShowTournaments?: string
    announcementsChatRoomId?: string
    homeSections?: string
    quietHoursStart?: string
    quietHoursEnd?: string
    helpDeskReminderMinutes?: string
    dutyReminderMinutes?: string
    gameServerPollAgentToken?: string
    shopClosed?: string
    shopClosedReason?: string
    shopReopensAt?: string
    shopOpeningHours?: string
  }
  menu: string[]
}

export default () => {
  const { $i18n } = useNuxtApp()

  const settings = useState<Settings>('settings', () => {
    return {
      config: {
        lanPartyStart: new Date(),
        lanPartyEnd: addDays(new Date(), 3),
        language: Language.DE,
        name: 'LanPage',
        livestreamUrl: '',
        timeZone: 'Europe/Berlin',
        selfRegistration: false,
        selfRegistrationApproval: true,
        screenPanels: parseScreenPanels(undefined),
        screenInterval: parseScreenInterval(undefined),
        screenQrCorner: false,
        chatFeatureGroups: false,
        timetableShowTournaments: true,
        announcementsChatRoomId: '',
        homeSections: parseHomeSections(undefined),
        quietHoursStart: '',
        quietHoursEnd: '',
        helpDeskReminderMinutes: DEFAULT_HELP_DESK_REMINDER_MINUTES,
        dutyReminderMinutes: 15,
        gameServerPollAgentToken: '',
        shopClosed: false,
        shopClosedReason: '',
        shopReopensAt: '',
        shopOpeningHours: '',
      },
      activeMenuKeys: null,
    }
  })

  const normalizeMenuEntry = (
    menu: MenuRoutes[],
    menuSettings: string[],
    parentKey = '',
  ): MenuRoutes[] => {
    return menu.map((entry) => {
      let title = `menu`
      if (parentKey) {
        title += `.${parentKey}`
      }
      if (entry.children) {
        title += `.${entry.key}.title`
      }
      if (!entry.children) {
        title += `.${entry.key}`
      }
      return {
        ...entry,
        isActive: menuSettings.includes(entry.key),
        title: $i18n.t(title),
        ...(entry.needPermission && {
          needPermission: entry.needPermission,
        }),
        ...(entry.children && {
          children: normalizeMenuEntry(
            entry.children,
            menuSettings,
            parentKey ? `${parentKey}.${entry.key}` : entry.key,
          ),
        }),
      }
    })
  }

  const getSettings = async () => {
    const apiConfig = {
      route: '/admin/settings',
      method: 'get' as const,
    }

    const response = await useApiCall<SettingsResponse>(apiConfig.route, {
      method: apiConfig.method,
    })
    if (response) {
      settings.value.config.lanPartyStart = new Date(
        response.settings.lanPartyStart,
      )
      settings.value.config.lanPartyEnd = new Date(
        response.settings.lanPartyEnd,
      )
      settings.value.config.language = response.settings.language
      settings.value.config.name = response.settings.name
      settings.value.config.livestreamUrl = response.settings.livestreamUrl
      settings.value.config.timeZone = response.settings.timeZone
      settings.value.config.selfRegistration =
        response.settings.selfRegistration === 'true'
      // anything but an explicit 'false' asks for the approval, like the backend
      settings.value.config.selfRegistrationApproval =
        response.settings.selfRegistrationApproval !== 'false'
      settings.value.config.screenPanels = parseScreenPanels(
        response.settings.screenPanels,
      )
      settings.value.config.screenInterval = parseScreenInterval(
        response.settings.screenInterval,
      )
      settings.value.config.screenQrCorner =
        response.settings.screenQrCorner === 'true'
      settings.value.config.chatFeatureGroups =
        response.settings.chatFeatureGroups === 'true'
      // on unless turned off, like the backend's default
      settings.value.config.timetableShowTournaments =
        response.settings.timetableShowTournaments !== 'false'
      settings.value.config.announcementsChatRoomId =
        response.settings.announcementsChatRoomId ?? ''
      settings.value.config.homeSections = parseHomeSections(
        response.settings.homeSections,
      )

      settings.value.config.quietHoursStart =
        response.settings.quietHoursStart ?? ''
      settings.value.config.quietHoursEnd =
        response.settings.quietHoursEnd ?? ''
      // only a holder of settingsEdit gets it, the default is the backend's
      const reminderMinutes = Number(
        response.settings.helpDeskReminderMinutes ??
          String(DEFAULT_HELP_DESK_REMINDER_MINUTES),
      )
      settings.value.config.helpDeskReminderMinutes = Number.isInteger(
        reminderMinutes,
      )
        ? reminderMinutes
        : DEFAULT_HELP_DESK_REMINDER_MINUTES
      const dutyMinutes = Number(response.settings.dutyReminderMinutes ?? '15')
      settings.value.config.dutyReminderMinutes = Number.isInteger(dutyMinutes)
        ? dutyMinutes
        : 15
      settings.value.config.gameServerPollAgentToken =
        response.settings.gameServerPollAgentToken ?? ''
      settings.value.config.shopClosed = response.settings.shopClosed === 'true'
      settings.value.config.shopClosedReason =
        response.settings.shopClosedReason ?? ''
      settings.value.config.shopReopensAt =
        response.settings.shopReopensAt ?? ''
      settings.value.config.shopOpeningHours =
        response.settings.shopOpeningHours ?? ''

      settings.value.activeMenuKeys = response.menu
    }
  }

  // The state holds only the keys of the active entries, since it goes into the payload of every page, where the whole
  // tree with its icons and titles made up most of it. Until the settings loaded there is no menu.
  const menu = computed(() => {
    const keys = settings.value.activeMenuKeys
    return keys ? normalizeMenuEntry(getMenu(), keys) : []
  })

  const isPageActive = (path: string, entries: MenuRoutes[]): boolean => {
    return entries.some((entry) => {
      if (entry.isActive) {
        if (entry.props?.to === path) {
          return true
        }
        if (entry.children) {
          return isPageActive(path, entry.children)
        }
      }
      return false
    })
  }

  return {
    settings,
    menu,
    getSettings,
    isPageActive,
  }
}
