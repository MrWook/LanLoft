import { and, asc, eq, isNotNull } from 'drizzle-orm'
import { ChatOwnerFeature } from '@repo/shared/src/api/general/chat/chat.schema'
import type { Executor } from '../../db/repository/chat/ChatConversations'
import tournamentsTable from '../../db/schema/tournament/tournaments'
import tournamentTeamMembersTable from '../../db/schema/tournament/tournamentTeamMembers'
import tournamentTeamsTable from '../../db/schema/tournament/tournamentTeams'
import syncFeatureGroup, {
  type FeatureGroupChange,
  noFeatureGroupChange,
  renameFeatureGroup,
} from './syncFeatureGroup'

const findTeam = async (tx: Executor, teamId: number) => {
  const rows = await tx
    .select({
      name: tournamentTeamsTable.name,
      tournamentName: tournamentsTable.name,
      teamSize: tournamentsTable.teamSize,
    })
    .from(tournamentTeamsTable)
    .innerJoin(
      tournamentsTable,
      eq(tournamentsTable.id, tournamentTeamsTable.tournamentId),
    )
    .where(eq(tournamentTeamsTable.id, teamId))
    .execute()
  return rows.at(0) ?? null
}

const teamGroupName = (team: { name: string; tournamentName: string }) =>
  `${team.name} · ${team.tournamentName}`

// Brings the chat group of a team in line with its members, once a change of the team ran in the transaction that holds
// the tournament's lock (so two joins at once can't open two groups). A tournament of single players has no team to
// talk to, and a guest has no chat, so only the users of the team count.
export const syncTeamGroup = async (
  tx: Executor,
  teamId: number,
): Promise<FeatureGroupChange> => {
  const team = await findTeam(tx, teamId)
  if (!team || team.teamSize === 1) {
    return noFeatureGroupChange()
  }
  const members = await tx
    .select({ userId: tournamentTeamMembersTable.userId })
    .from(tournamentTeamMembersTable)
    .where(
      and(
        eq(tournamentTeamMembersTable.teamId, teamId),
        isNotNull(tournamentTeamMembersTable.userId),
      ),
    )
    .orderBy(
      asc(tournamentTeamMembersTable.joinedAt),
      asc(tournamentTeamMembersTable.id),
    )
    .execute()
  return await syncFeatureGroup(tx, {
    feature: ChatOwnerFeature.TOURNAMENT_TEAM,
    featureId: teamId,
    name: teamGroupName(team),
    memberIds: members.flatMap(({ userId }) =>
      userId === null ? [] : [userId],
    ),
  })
}

// The team's name changed: the id of its group, when it has one, so the route can tell the members.
export const renameTeamGroup = async (
  tx: Executor,
  teamId: number,
): Promise<number | null> => {
  const team = await findTeam(tx, teamId)
  if (!team) {
    return null
  }
  return await renameFeatureGroup(
    tx,
    ChatOwnerFeature.TOURNAMENT_TEAM,
    teamId,
    teamGroupName(team),
  )
}
