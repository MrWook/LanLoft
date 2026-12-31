import useSettings from './useSettings'
import type { MenuRoutes } from './useSettings'
import useUser from './useUser'

export default () => {
  const { user } = useUser()
  const { settings } = useSettings()

  const getMenuEntries = (menu: MenuRoutes[]): MenuRoutes[] => {
    return menu.flatMap((entry) => {
      return entry.children ? getMenuEntries(entry.children) : [entry]
    })
  }

  // A page below a menu entry (a tournament, a food run, the seating editor) belongs to that entry, so it takes the
  // entry with the longest path that ends at a segment boundary of the page's path
  const getMenuEntry = (menu: MenuRoutes[], path: string) => {
    let searchedEntry: MenuRoutes | null = null
    getMenuEntries(menu).forEach((entry) => {
      const to = entry.props?.to
      if (!to || (path !== to && !path.startsWith(`${to}/`))) {
        return
      }
      if (
        !searchedEntry ||
        to.length > (searchedEntry.props?.to?.length ?? 0)
      ) {
        searchedEntry = entry
      }
    })
    return searchedEntry as MenuRoutes | null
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

  // A page is allowed when the user may load its data, unless its entry names the route that grants access
  const checkMenuEntryPermission = (entry: MenuRoutes) => {
    if (entry.permissionRouteName) {
      return checkPermissionByRouteName(entry.permissionRouteName)
    }
    return getUserMenuEntryPermission(entry.props?.to ?? '')
  }

  // const checkBtnPermission = () => {}

  const parseMenuWithPermissions = (menu: MenuRoutes[]) => {
    return menu.reduce<MenuRoutes[]>((filtered, entry) => {
      let filteredChildren
      let hasChildren = false
      if (entry.children) {
        filteredChildren = parseMenuWithPermissions(entry.children)
        hasChildren = filteredChildren.length > 0
      }
      if (entry.needPermission) {
        const hasPermissionData = checkMenuEntryPermission(entry)

        if ((hasPermissionData || hasChildren) && entry.isActive)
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

  // A computed of the request's own state, so a server render never shares a menu with another visitor, it follows a
  // change of the permissions too, and a call per navigation (the auth middleware) leaves no watcher behind
  const userMenu = computed(() => parseMenuWithPermissions(settings.value.menu))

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

    return checkMenuEntryPermission(menuEntry)
  }

  return {
    userMenu,
    checkRoutePermission,
    checkIfRouteIsAllowed,
    checkPermissionByRouteName,
  }
}
