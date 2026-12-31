import useSettings from './useSettings'
import type { MenuRoutes } from './useSettings'
import useUser from './useUser'

export type RouteAccess = 'allowed' | 'off' | 'denied'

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

  // An entry with children keeps only the children the user may see, as a spread of the entry would keep the
  // unfiltered list. A group left without children is dropped, and one that is a page of its own stays as a plain
  // link, since the sidebar and the flattened menu read any entry with children as a heading and skip its own page.
  const parseMenuWithPermissions = (
    entries: readonly MenuRoutes[],
  ): MenuRoutes[] => {
    return entries.reduce<MenuRoutes[]>((filtered, entry) => {
      if (!entry.isActive) {
        return filtered
      }
      const filteredChildren = entry.children
        ? parseMenuWithPermissions(entry.children)
        : undefined
      const hasChildren = Boolean(filteredChildren?.length)
      const isPage = Boolean(entry.props?.to)
      if (filteredChildren && !hasChildren && !isPage) {
        return filtered
      }
      if (
        entry.needPermission &&
        !checkMenuEntryPermission(entry) &&
        !hasChildren
      ) {
        return filtered
      }
      filtered.push(
        hasChildren
          ? { ...entry, children: filteredChildren }
          : { ...entry, children: undefined },
      )
      return filtered
    }, [])
  }

  // A computed of the request's own state, so a server render never shares a menu with another visitor, it follows a
  // change of the permissions too, and a call per navigation (the auth middleware) leaves no watcher behind
  const userMenu = computed(() => parseMenuWithPermissions(menu.value))

  // Tells a page switched off in the menu ('off', missing for everyone) apart from one the user lacks the permission
  // for ('denied'), so the auth middleware can answer them with a 404 and a 403
  const checkRouteAccess = (pathTo: string): RouteAccess => {
    // home is always allowed
    if (pathTo === '/') {
      return 'allowed'
    }
    const found = getMenuEntry(menu.value, pathTo)
    // if route doesn't exist it won't navigate there
    if (!found) {
      return 'allowed'
    }
    // a page switched off in the menu is off for everyone, also by its URL
    if (!found.isActive) {
      return 'off'
    }
    if (!found.entry.needPermission) {
      return 'allowed'
    }

    return checkMenuEntryPermission(found.entry) ? 'allowed' : 'denied'
  }

  const checkIfRouteIsAllowed = (pathTo: string) =>
    checkRouteAccess(pathTo) === 'allowed'

  return {
    userMenu,
    checkRouteAccess,
    checkIfRouteIsAllowed,
    checkPermissionByRouteName,
  }
}
