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
// is gone. A name that several routes share is one permission for all of them, so it is listed once
const getGrantablePermissions = (
  fastifyRoutes: FastifyRoutes,
): GrantablePermissionEntry[] => {
  const grantablePermissions = new Map<string, GrantablePermissionEntry>()
  fastifyRoutes.forEach((routes) => {
    routes.forEach((route) => {
      const name = route.config?.name
      if (
        name &&
        route.config?.isPermissionNeeded &&
        // the implicit HEAD route of a GET route
        route.method !== 'HEAD' &&
        !grantablePermissions.has(name)
      ) {
        grantablePermissions.set(name, {
          name,
          method: route.method as string,
          url: route.url,
          area: toAreaKey((route as RegisteredRoute).prefix),
        })
      }
    })
  })
  return [...grantablePermissions.values()].sort((a, b) =>
    a.name.localeCompare(b.name),
  )
}

export default getGrantablePermissions
