import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  tournamentGuestNameTypebox,
  tournamentTeamNameTypebox,
} from './tournamentFields.schema'
import {
  TOURNAMENT_MAX_TEAMS,
  TOURNAMENT_MAX_TEAM_SIZE,
} from './tournamentTypes'

// The routes take the params of tournamentParams.schema.ts and answer a change with emptyResponseTypebox, a team that
// was created with its id.
export const createdTeamPayloadSchema = Type.Object({ id: Type.Number() })

// A member an admin adds: a user by username or a guest by name. The branches stay open on purpose (no
// additionalProperties: false): Fastify's AJV runs with removeAdditional, which strips the keys a closed branch does
// not know while it validates, even when that branch fails and the other one is the match.
export const teamMemberBodySchema = Type.Union([
  Type.Object({ username: Type.String({ minLength: 1 }) }),
  Type.Object({ guestName: tournamentGuestNameTypebox }),
])

// The name of the team, which a tournament of single players does not need: the player's name is the team's
export const signUpBodySchema = Type.Object({
  name: Type.Optional(tournamentTeamNameTypebox),
})

export const checkInBodySchema = Type.Object({ checkedIn: Type.Boolean() })

export const renameTeamBodySchema = Type.Object({
  name: tournamentTeamNameTypebox,
})

export const adminAddTeamBodySchema = Type.Object({
  name: tournamentTeamNameTypebox,
  members: Type.Array(teamMemberBodySchema, {
    minItems: 1,
    maxItems: TOURNAMENT_MAX_TEAM_SIZE,
  }),
})

// At least one of the two, an edit of nothing is a mistake of the client
export const adminEditTeamBodySchema = Type.Object(
  {
    name: Type.Optional(tournamentTeamNameTypebox),
    checkedIn: Type.Optional(Type.Boolean()),
  },
  { minProperties: 1 },
)

export const adminAddMemberBodySchema = teamMemberBodySchema

// The teams in the order of their seeds: the seed of a team is its place in the list
export const adminSeedsBodySchema = Type.Object({
  teamIds: Type.Array(Type.Integer(), {
    maxItems: TOURNAMENT_MAX_TEAMS,
    uniqueItems: true,
  }),
})

export type CreatedTeamPayloadSchema = Static<typeof createdTeamPayloadSchema>
export type TeamMemberBodySchema = Static<typeof teamMemberBodySchema>
export type SignUpBodySchema = Static<typeof signUpBodySchema>
export type CheckInBodySchema = Static<typeof checkInBodySchema>
export type RenameTeamBodySchema = Static<typeof renameTeamBodySchema>
export type AdminAddTeamBodySchema = Static<typeof adminAddTeamBodySchema>
export type AdminEditTeamBodySchema = Static<typeof adminEditTeamBodySchema>
export type AdminAddMemberBodySchema = Static<typeof adminAddMemberBodySchema>
export type AdminSeedsBodySchema = Static<typeof adminSeedsBodySchema>
