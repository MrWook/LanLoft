import type { FastifySchema } from 'fastify/types/schema'

export type LooseObject = Record<string, unknown>

export interface JsonSchema extends FastifySchema {
  config: {
    isPermissionNeeded: boolean
  }
}

export interface JwtContent {
  userId: number
  username: string
  permissionGroupId: number
  isSuper: boolean
  // in seconds, null for a password never changed; absent in the tokens from before it was added
  passwordChangedAt?: number | null
  // the serverSecrets row of the same name at the time of issue, see sessionEpoch.ts; null when none was loaded
  sessionEpoch?: string | null
  // the group the admin views the app as, see effectivePermissions.ts; absent or null without a view
  viewAsGroupId?: number | null
  aud: string
  sub: string
  iat: number
  // in seconds
  exp: number
}
