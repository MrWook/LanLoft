import { asc, eq, sql } from 'drizzle-orm'
import { ChatOwnerFeature } from '@repo/shared/src/api/general/chat/chat.schema'
import type { Executor } from '../../db/repository/chat/ChatConversations'
import gameSearchTable from '../../db/schema/gameSearch'
import gameSearchUsersTable from '../../db/schema/gameSearchUsers'
import usersTable from '../../db/schema/users'
import syncFeatureGroup, {
  type FeatureGroupChange,
  noFeatureGroupChange,
} from './syncFeatureGroup'

// Brings the chat group of a game search in line with its creator and players, once a join or a leave ran in the
// transaction that holds the search's row lock (so two joins at once can't open two groups).
const syncSearchGroup = async (
  tx: Executor,
  searchId: number,
): Promise<FeatureGroupChange> => {
  const search = (
    await tx
      .select({
        gameName: gameSearchTable.gameName,
        creatorUserId: gameSearchTable.creatorUserId,
        // the name the other pages show for the creator
        creatorName: sql<string>`coalesce(${usersTable.nickname}, ${usersTable.username})`,
      })
      .from(gameSearchTable)
      .innerJoin(usersTable, eq(usersTable.id, gameSearchTable.creatorUserId))
      .where(eq(gameSearchTable.id, searchId))
      .execute()
  ).at(0)
  if (!search) {
    return noFeatureGroupChange()
  }
  const players = await tx
    .select({ userId: gameSearchUsersTable.userId })
    .from(gameSearchUsersTable)
    .where(eq(gameSearchUsersTable.gameSearchId, searchId))
    .orderBy(
      asc(gameSearchUsersTable.joinedAt),
      asc(gameSearchUsersTable.userId),
    )
    .execute()
  return await syncFeatureGroup(tx, {
    feature: ChatOwnerFeature.GAME_SEARCH,
    featureId: searchId,
    name: `${search.gameName} · search of ${search.creatorName}`,
    memberIds: [search.creatorUserId, ...players.map(({ userId }) => userId)],
  })
}

export default syncSearchGroup
