import { type Static, Type } from '@fastify/type-provider-typebox'

export const sponsorEntrySchema = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  link: Type.Union([Type.String(), Type.Null()]),
  // the stored path of the logo like the order images, the client puts the public url in front; null without a logo
  logoUrl: Type.Union([Type.String(), Type.Null()]),
})
export type SponsorEntry = Static<typeof sponsorEntrySchema>

// in the order of the sponsors' positions
export const listSponsorsPayloadSchema = Type.Object({
  sponsors: Type.Array(sponsorEntrySchema),
})
export type ListSponsorsPayload = Static<typeof listSponsorsPayloadSchema>
