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
  aud: string
  sub: string
  iat: number
  // in seconds
  exp: number
}
