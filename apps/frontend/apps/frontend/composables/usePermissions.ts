import useSettings from './useSettings'
import type { MenuRoutes } from './useSettings'
import useUser from './useUser'

export default () => {
  const { user } = useUser()
  const { menu } = useSettings()

  const getMenuEntries = (entries: MenuRoutes[]): MenuRoutes[] => {
    return entries.flatMap((entry) => {
      return entry.children ? getMenuEntries(entry.children) : [entry]
    })
  }

  // A page below a menu entry (a tournament, a food run, the seating editor) belongs to that entry, so it takes the
  // entry with the longest path that ends at a segment boundary of the page's path
  const getMenuEntry = (entries: MenuRoutes[], path: string) => {
    let searchedEntry: MenuRoutes | null = null
    getMenuEntries(entries).forEach((entry) => {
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

  const checkPermissionByRouteName = (routeName: string) => {
    return user.value.permissions.includes(routeName)
  }

  // A page that needs a permission names the route that grants access to it, an entry without one (a parent of
  // other entries) is shown only for its children
  const checkMenuEntryPermission = (entry: MenuRoutes) => {
    return entry.permissionRouteName
      ? checkPermissionByRouteName(entry.permissionRouteName)
      : false
  }

  // const checkBtnPermission = () => {}

  const parseMenuWithPermissions = (entries: MenuRoutes[]) => {
    return entries.reduce<MenuRoutes[]>((filtered, entry) => {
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
  const userMenu = computed(() => parseMenuWithPermissions(menu.value))

  const checkIfRouteIsAllowed = (pathTo: string) => {
    // home is always allowed
    if (pathTo === '/') {
      return true
    }
    const menuEntry = getMenuEntry(menu.value, pathTo)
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
    checkIfRouteIsAllowed,
    checkPermissionByRouteName,
  }
}
