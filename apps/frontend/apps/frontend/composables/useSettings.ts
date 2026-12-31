import { addDays } from 'date-fns'
import useApiCall from '~/composables/utils/useApiCall'
import { Language } from '~/types'

export interface Config {
  lanPartyStart: Date | null
  lanPartyEnd: Date | null
  language: Language
  name: string
}

export interface MenuRoutes {
  id: number
  key: string
  title?: string
  children?: MenuRoutes[]
  props?: {
    prependIcon?: string
    appendIcon?: string
    to?: string
    fluid?: boolean
  }
  needPermission?: boolean
  isActive?: boolean
}

export interface Settings {
  config: Config
  menu: MenuRoutes[]
}

interface SettingsResponse {
  settings: {
    lanPartyStart: string
    lanPartyEnd: string
    language: Language
    name: string
  }
  menu: string[]
}

const state = reactive<Settings>({
  config: {
    lanPartyStart: new Date(),
    lanPartyEnd: addDays(new Date(), 3),
    language: Language.DE,
    name: 'LanPage',
  },
  menu: [],
})

const normalizeMenuEntry = (
  menu: MenuRoutes[],
  menuSettings: string[],
  $i18n: any,
): MenuRoutes[] => {
  return menu.map((entry) => {
    return {
      ...entry,
      isActive: menuSettings.includes(entry.key),
      title: $i18n.t(`menu.${entry.key}`),
      ...(entry.needPermission && {
        needPermission: Boolean(entry.needPermission),
      }),
      ...(entry.children && {
        children: normalizeMenuEntry(entry.children, menuSettings, $i18n),
      }),
    }
  })
}

export default () => {
  const { $i18n } = useNuxtApp()
  const $config = useRuntimeConfig()
  const getSettings = async () => {
    const apiConfig = {
      route: '/admin/settings',
      method: 'get' as const,
    }

    const response = await useApiCall<SettingsResponse>(apiConfig.route, {
      method: apiConfig.method,
    })
    if (response) {
      state.config.lanPartyStart = new Date(response.settings.lanPartyStart)
      state.config.lanPartyEnd = new Date(response.settings.lanPartyEnd)
      state.config.language = response.settings.language
      state.config.name = response.settings.name

      // @ts-expect-error
      state.menu = normalizeMenuEntry($config.public.menu, response.menu, $i18n)
    }
  }

  const isPageActive = (path: string, menu: MenuRoutes[]): boolean => {
    return menu.some((entry) => {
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
    ...toRefs(state),
    getSettings,
    isPageActive,
  }
}
