import { type Static, Type } from '@fastify/type-provider-typebox'

export const tournamentStandingRowTypebox = Type.Object({
  teamId: Type.Number(),
  // null while the team has no place yet
  place: Type.Union([Type.Number(), Type.Null()]),
  played: Type.Number(),
  wins: Type.Number(),
  draws: Type.Number(),
  losses: Type.Number(),
  scoreFor: Type.Number(),
  scoreAgainst: Type.Number(),
  // null for the modes that rank without points
  points: Type.Union([Type.Number(), Type.Null()]),
  // The points of every round, null for a round the team has not played yet; null for modes without rounds
  roundValues: Type.Union([
    Type.Array(Type.Union([Type.Number(), Type.Null()])),
    Type.Null(),
  ]),
  // The tiebreaks of a Swiss table, in points like `points`; only a Swiss tournament has them
  tiebreaks: Type.Optional(
    Type.Object({
      // The points of the opponents
      buchholz: Type.Number(),
      // The points of the opponents without the best and the worst one
      medianBuchholz: Type.Number(),
      // The points of the beaten opponents, plus half of the ones of a draw
      sonnebornBerger: Type.Number(),
    }),
  ),
})

export type TournamentStandingRow = Static<typeof tournamentStandingRowTypebox>
