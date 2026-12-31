import { vi } from 'vitest'
import useSettings, { type MenuRoutes } from '~/composables/useSettings'
import getMenu from '~/utils/getMenu'

const activeKeys = (menu: MenuRoutes[]): string[] => {
  return menu.flatMap((entry) => [
    ...(entry.isActive ? [entry.key] : []),
    ...activeKeys(entry.children ?? []),
  ])
}

// The settings keep only the keys of the active entries and build the menu from getMenu, so a spec with a menu of its
// own mocks getMenu (`vi.mock('~/utils/getMenu')`) and passes its tree here, with the isActive of each entry
export default function setMenu(menu: MenuRoutes[]) {
  vi.mocked(getMenu).mockReturnValue(menu)
  useSettings().settings.value.activeMenuKeys = activeKeys(menu)
}
