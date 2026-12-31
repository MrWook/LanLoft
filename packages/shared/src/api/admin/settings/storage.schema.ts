import { Type, type Static } from '@fastify/type-provider-typebox'

export const storageFileUseSchema = Type.Union([
  Type.Literal('download'),
  Type.Literal('sponsorLogo'),
  Type.Literal('itemImage'),
  Type.Literal('markup'),
  Type.Literal('feedback'),
  Type.Literal('other'),
  Type.Literal('unused'),
])

export const storageUsageSchema = Type.Object({
  disk: Type.Object({
    free: Type.Number(),
    total: Type.Number(),
  }),
  uploads: Type.Object({
    total: Type.Number(),
    largest: Type.Array(
      Type.Object({
        name: Type.String(),
        size: Type.Number(),
        usedBy: storageFileUseSchema,
        link: Type.Union([Type.String(), Type.Null()]),
      }),
    ),
  }),
  database: Type.Object({
    total: Type.Number(),
    largestTables: Type.Array(
      Type.Object({
        name: Type.String(),
        size: Type.Number(),
      }),
    ),
  }),
  // Uploads and database together, what a full backup writes (before the reserve)
  backupNeeds: Type.Number(),
  isLow: Type.Boolean(),
})

export type StorageUsage = Static<typeof storageUsageSchema>
export type StorageFileUse = Static<typeof storageFileUseSchema>
