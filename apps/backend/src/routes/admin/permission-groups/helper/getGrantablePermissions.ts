import type { RouteOptions } from 'fastify'
import type { FastifyRoutes } from '@fastify/routes'
import type { GrantablePermissionEntry } from '@repo/shared/src/api/admin/permissionGroups/listPermissionGroups.schema'

// fastify sets the prefix of the plugin before the onRoute hooks run, the type of @fastify/routes leaves it out
type RegisteredRoute = RouteOptions & { prefix: string }

// The area is the folder of the routes, the frontend translates it: /api/gaming/game-information is
// gamingGameInformation
const toAreaKey = (prefix: string) =>
  prefix
    .replace(/^\/api(?=\/|$)/, '')
    .split(/[/-]/)
    .filter(Boolean)
    .map((word, index) =>
      index === 0 ? word : `${word[0].toUpperCase()}${word.slice(1)}`,
    )
    .join('')

// The permissions to choose from are the names of the routes that need one, the routes table of earlier versions
// is gone. A name that several routes share is one permission for all of them, so it is listed once. A route also
// lists the permissions its handler checks by name in `config.checkedPermissions` (boardModerate), as no route
// carries those names and they could not be granted otherwise; they belong to the area of that route
const getGrantablePermissions = (
  fastifyRoutes: FastifyRoutes,
): GrantablePermissionEntry[] => {
  const grantablePermissions = new Map<string, GrantablePermissionEntry>()
  const add = (name: string, route: RouteOptions) => {
    if (!grantablePermissions.has(name)) {
      grantablePermissions.set(name, {
        name,
        method: route.method as string,
        url: route.url,
        area: toAreaKey((route as RegisteredRoute).prefix),
      })
    }
  }
  const permissionRoutes: RouteOptions[] = []
  fastifyRoutes.forEach((routes) => {
    routes.forEach((route) => {
      if (
        route.config?.isPermissionNeeded &&
        // only a super user passes such a route, a group holding it would change nothing
        !route.config.isSuperOnly &&
        // the implicit HEAD route of a GET route
        route.method !== 'HEAD'
      ) {
        permissionRoutes.push(route)
      }
    })
  })
  // the own names first, so a name that is also a route's keeps the method and url of that route
  permissionRoutes.forEach((route) => {
    const name: unknown = route.config?.name
    if (typeof name === 'string' && name) {
      add(name, route)
    }
  })
  permissionRoutes.forEach((route) => {
    route.config?.checkedPermissions?.forEach((name) => {
      add(name, route)
    })
  })
  return [...grantablePermissions.values()].sort((a, b) =>
    a.name.localeCompare(b.name),
  )
}

export default getGrantablePermissions
