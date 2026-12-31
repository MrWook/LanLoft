import 'fastify'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import type { CustomErrors } from '../src/plugins/customErrors'
import type { Config } from '../src/plugins/env'
import type { JsonSchema } from '../src/types'

declare module 'fastify' {
  export interface FastifyInstance {
    config: Config
    db: MySql2Database
    customErrors: CustomErrors
  }
  export interface FastifyRequestContext {
    schema: JsonSchema
  }
  export interface FastifyContextConfig {
    isPermissionNeeded?: boolean
    name: string
  }
}
