import { Type } from '@fastify/type-provider-typebox'

export const tournamentParamsSchema = Type.Object({
  id: Type.Number(),
})

export const tournamentTeamParamsSchema = Type.Object({
  id: Type.Number(),
  teamId: Type.Number(),
})

export const tournamentMemberParamsSchema = Type.Object({
  id: Type.Number(),
  memberId: Type.Number(),
})

export const tournamentTeamMemberParamsSchema = Type.Object({
  id: Type.Number(),
  teamId: Type.Number(),
  memberId: Type.Number(),
})

export const tournamentMatchParamsSchema = Type.Object({
  id: Type.Number(),
  matchId: Type.Number(),
})
