import { type Static, Type } from '@fastify/type-provider-typebox'
import { sponsorEntrySchema } from '../../general/sponsors/listSponsors.schema'

export const SPONSOR_NAME_MAX_LENGTH = 100
// the length of the link column of the sponsors table
export const SPONSOR_LINK_MAX_LENGTH = 500

// A sponsor's link is opened from the start page, so only http and https pass: javascript: and data: would run code.
export const sponsorBodySchema = Type.Object({
  name: Type.String({ minLength: 1, maxLength: SPONSOR_NAME_MAX_LENGTH }),
  link: Type.Union([
    Type.String({
      maxLength: SPONSOR_LINK_MAX_LENGTH,
      pattern: '^[Hh][Tt][Tt][Pp][Ss]?://\\S+$',
    }),
    Type.Null(),
  ]),
})
export type SponsorBody = Static<typeof sponsorBodySchema>

export const sponsorParamsSchema = Type.Object({
  id: Type.Integer({ minimum: 1 }),
})

// every sponsor's id, in the new order
export const sponsorOrderBodySchema = Type.Object({
  ids: Type.Array(Type.Integer({ minimum: 1 })),
})
export type SponsorOrderBody = Static<typeof sponsorOrderBodySchema>

export const sponsorLogoBodySchema = Type.Object({
  logo: Type.Ref('#multipartSharedSchema', {
    isFile: true,
  }),
})

export const sponsorLogoPayloadSchema = Type.Object({
  logoUrl: Type.Union([Type.String(), Type.Null()]),
})

// The admin page adds the clicks the link got during the running party
export const adminSponsorEntrySchema = Type.Object({
  ...sponsorEntrySchema.properties,
  clicks: Type.Integer(),
})
export type AdminSponsorEntry = Static<typeof adminSponsorEntrySchema>

export const adminListSponsorsPayloadSchema = Type.Object({
  sponsors: Type.Array(adminSponsorEntrySchema),
})
export type AdminListSponsorsPayload = Static<
  typeof adminListSponsorsPayloadSchema
>
