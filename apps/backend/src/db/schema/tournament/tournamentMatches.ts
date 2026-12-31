import {
  mysqlTable,
  boolean,
  datetime,
  int,
  mysqlEnum,
  index,
  type AnyMySqlColumn,
} from 'drizzle-orm/mysql-core'
import tournamentsTable from './tournaments'
import tournamentTeamsTable from './tournamentTeams'
import gameServersTable from '../gameServers'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

export const tournamentMatchesTable = mysqlTable(
  'tournamentMatches',
  {
    id: int('id').autoincrement().primaryKey(),
    tournamentId: int('tournamentId')
      .notNull()
      .references(() => tournamentsTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    stage: mysqlEnum('stage', TournamentMatchStage).notNull(),
    // the group of a group stage match, null in every other stage
    group: int('group'),
    round: int('round').notNull(),
    // 0-based, within its stage, group and round
    position: int('position').notNull(),
    status: mysqlEnum('status', TournamentMatchStatus).notNull(),
    isBye: boolean('isBye').notNull().default(false),
    // where the winners and the losers go, and the slot they take there
    nextMatchId: int('nextMatchId').references(
      (): AnyMySqlColumn => tournamentMatchesTable.id,
      { onDelete: 'set null', onUpdate: 'restrict' },
    ),
    nextSlot: int('nextSlot'),
    loserNextMatchId: int('loserNextMatchId').references(
      (): AnyMySqlColumn => tournamentMatchesTable.id,
      { onDelete: 'set null', onUpdate: 'restrict' },
    ),
    loserNextSlot: int('loserNextSlot'),
    // the best final place of the teams that drop out of the match
    placeFrom: int('placeFrom'),
    reportedByTeamId: int('reportedByTeamId').references(
      () => tournamentTeamsTable.id,
      { onDelete: 'set null', onUpdate: 'restrict' },
    ),
    reportedAt: datetime('reportedAt', { mode: 'date' }),
    finishedAt: datetime('finishedAt', { mode: 'date' }),
    gameServerId: int('gameServerId').references(() => gameServersTable.id, {
      onDelete: 'set null',
      onUpdate: 'restrict',
    }),
  },
  (table) => [
    index('tournamentMatches_tournamentId_stage_group_round_position_idx').on(
      table.tournamentId,
      table.stage,
      table.group,
      table.round,
      table.position,
    ),
  ],
)

export default tournamentMatchesTable

export type TournamentMatchesTable = typeof tournamentMatchesTable.$inferSelect // return type when queried
export type TournamentMatchesTableNew =
  typeof tournamentMatchesTable.$inferInsert // insert type
