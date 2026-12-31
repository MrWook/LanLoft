import { FastifyRoutes } from '@fastify/routes'
import { FlatRouteConfig } from './permissionsTypebox'

const buildFlatRoutesConfig = (fastifyRoutes: FastifyRoutes) => {
  const routesForPermission: FlatRouteConfig = []
  fastifyRoutes.forEach((routeOptions) => {
    routeOptions.forEach((options) => {
      if (options.config?.name && options.method !== 'HEAD') {
        routesForPermission.push({
          name: options.config.name,
          method: options.method as string,
          isPermissionNeeded: options.config.isPermissionNeeded ?? false,
          alsoGrantedBy: options.config.alsoGrantedBy ?? [],
          url: options.url,
        })
      }
    })
  })
  return routesForPermission
}

export default buildFlatRoutesConfig
