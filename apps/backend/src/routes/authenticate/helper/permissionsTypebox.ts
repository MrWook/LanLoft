import { type Static } from '@fastify/type-provider-typebox'
import { permissionsTypebox } from '@repo/shared/src/api/authenticate/login.schema'

export type FlatRouteConfig = Static<typeof permissionsTypebox>
