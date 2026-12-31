import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'
import { nullableIntegerTypebox } from '../tournaments/tournamentFields.schema'

export const playerLinkParamsSchema = Type.Object({
  id: Type.Integer(),
})

// null clears the link
export const editPlayerLinkBodySchema = Type.Object(
  {
    userId: nullableIntegerTypebox,
  },
  { additionalProperties: false },
)

export const playerLinkPayloadSchema = emptyResponseTypebox

// the name is the one the attendee list shows, the nickname or else the username
export const linkCandidateType = Type.Object({
  id: Type.Integer(),
  name: Type.String(),
})

export const linkCandidatesPayloadSchema = Type.Array(linkCandidateType)

export type PlayerLinkParamsSchema = Static<typeof playerLinkParamsSchema>
export type EditPlayerLinkBodySchema = Static<typeof editPlayerLinkBodySchema>
export type PlayerLinkPayloadSchema = typeof playerLinkPayloadSchema
export type LinkCandidate = Static<typeof linkCandidateType>
export type LinkCandidatesPayloadSchema = Static<
  typeof linkCandidatesPayloadSchema
>
