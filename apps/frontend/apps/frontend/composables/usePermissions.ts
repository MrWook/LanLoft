import useSettings from './useSettings'
import type { MenuRoutes } from './useSettings'
import useUser from './useUser'

interface PermissionState {
  userMenu: MenuRoutes[]
}

const state = reactive<PermissionState>({
  userMenu: [],
})

export default () => {
  const { user } = useUser()
  const { settings } = useSettings()

  const getMenuEntry = (
    menu: MenuRoutes[],
    path: string,
  ): MenuRoutes | null => {
    let searchedEntry: MenuRoutes | null = null
    menu.forEach((entry) => {
      if (entry.children) {
        const temp = getMenuEntry(entry.children, path)
        if (temp) {
          searchedEntry = temp
        }
      } else if (entry.props?.to === path) {
        searchedEntry = entry
      }
    })
    return searchedEntry
  }

  const checkRoutePermission = (path: string, method: string) => {
    const route = user.value.permissions.find((value) => {
      return value.method.toLowerCase() === method && value.url === path
    })
    return Boolean(route)
  }

  const getUserMenuEntryPermission = (path: string) => {
    return checkRoutePermission(`/api${path}`, 'get')
  }

  const checkPermissionByRouteName = (routeName: string) => {
    const route = user.value.permissions.find((value) => {
      return value.name === routeName
    })
    return Boolean(route)
  }

  // const checkBtnPermission = () => {}

  const parseMenuWithPermissions = (menu: MenuRoutes[]) => {
    // eslint-disable-next-line complexity,max-statements
    return menu.reduce<MenuRoutes[]>((filtered, entry) => {
      let filteredChildren
      let hasChildren = false
      if (entry.children) {
        filteredChildren = parseMenuWithPermissions(entry.children)
        hasChildren = filteredChildren.length > 0
      }
      if (entry.needPermission) {
        const permissionData = getUserMenuEntryPermission(entry.props?.to ?? '')

        if ((Boolean(permissionData) || hasChildren) && entry.isActive)
          filtered.push({
            ...entry,
            ...(hasChildren && { children: filteredChildren }),
          })
      } else if (entry.isActive) {
        filtered.push({
          ...entry,
          ...(hasChildren && { children: filteredChildren }),
        })
      }
      return filtered
    }, [])
  }

  watch(
    [() => settings.value.menu, () => user.value.isLoggedIn],
    () => {
      state.userMenu = parseMenuWithPermissions(settings.value.menu)
    },
    { immediate: true, deep: true },
  )

  // eslint-disable-next-line max-statements
  const checkIfRouteIsAllowed = (pathTo: string) => {
    // home is always allowed
    if (pathTo === '/') {
      return true
    }
    const menuEntry = getMenuEntry(settings.value.menu, pathTo)
    // if route doesn't exist it won't navigate there
    if (!menuEntry) {
      return true
    }
    if (!menuEntry.needPermission) {
      return true
    }
    const permissionData = getUserMenuEntryPermission(pathTo)

    return Boolean(permissionData)
  }

  return {
    ...toRefs(state),
    checkRoutePermission,
    checkIfRouteIsAllowed,
    checkPermissionByRouteName,
  }
}
