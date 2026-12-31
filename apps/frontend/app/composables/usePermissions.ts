import useSettings from './useSettings'
import type { MenuRoutes } from './useSettings'
import useUser from './useUser'

export default () => {
  const { user } = useUser()
  const { menu } = useSettings()

  // The pages without children, each active only while its parents are, as the menu hides the children of a parent
  // that is switched off
  const getActiveMenuEntries = (
    entries: MenuRoutes[],
    isParentActive = true,
  ): { entry: MenuRoutes; isActive: boolean }[] => {
    return entries.flatMap((entry) => {
      const isActive = isParentActive && Boolean(entry.isActive)
      return entry.children
        ? getActiveMenuEntries(entry.children, isActive)
        : [{ entry, isActive }]
    })
  }

  // A page below a menu entry (a tournament, a food run, the seating editor) belongs to that entry, so it takes the
  // entry with the longest path that ends at a segment boundary of the page's path. Vue Router matches a path whatever
  // its case, so the paths are compared lower-cased, or /Admin/Users would pass as a page outside the menu.
  const getMenuEntry = (entries: MenuRoutes[], pathTo: string) => {
    const path = pathTo.toLowerCase()
    let searched: { entry: MenuRoutes; isActive: boolean } | null = null
    let searchedLength = 0
    getActiveMenuEntries(entries).forEach((candidate) => {
      const to = candidate.entry.props?.to?.toLowerCase()
      if (!to || (path !== to && !path.startsWith(`${to}/`))) {
        return
      }
      if (!searched || to.length > searchedLength) {
        searched = candidate
        searchedLength = to.length
      }
    })
    return searched as { entry: MenuRoutes; isActive: boolean } | null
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
    const found = getMenuEntry(menu.value, pathTo)
    // if route doesn't exist it won't navigate there
    if (!found) {
      return true
    }
    // a page switched off in the menu is off for everyone, also by its URL
    if (!found.isActive) {
      return false
    }
    if (!found.entry.needPermission) {
      return true
    }

    return checkMenuEntryPermission(found.entry)
  }

  return {
    userMenu,
    checkIfRouteIsAllowed,
    checkPermissionByRouteName,
  }
}
