import { and, eq, inArray } from 'drizzle-orm'
import {
  CHAT_NAME_MAX_LENGTH,
  ChatConversationKind,
  type ChatOwnerFeature,
} from '@repo/shared/src/api/general/chat/chat.schema'
import type { Executor } from '../../db/repository/chat/ChatConversations'
import chatConversationsTable from '../../db/schema/chat/chatConversations'
import chatGroupLeavesTable from '../../db/schema/chat/chatGroupLeaves'
import chatMembersTable from '../../db/schema/chat/chatMembers'
import settingsTable from '../../db/schema/independent/settings'
import menuTable from '../../db/schema/independent/menu'

export interface FeatureGroupInput {
  feature: ChatOwnerFeature
  featureId: number
  name: string
  memberIds: readonly number[]
}

export interface FeatureGroupChange {
  conversationId: number | null
  added: number[]
  removed: number[]
}

export const noFeatureGroupChange = (): FeatureGroupChange => ({
  conversationId: null,
  added: [],
  removed: [],
})

// A name is cut by characters, so an emoji at the cut is not split in two.
const cutName = (name: string): string =>
  Array.from(name).slice(0, CHAT_NAME_MAX_LENGTH).join('')

// The rule of isChatActive (the menu entry `chat` is the chat's switch), read through the transaction: isChatActive
// takes the whole database, which a transaction is not.
const isChatMenuActive = async (tx: Executor): Promise<boolean> => {
  const entries = await tx
    .select({ id: menuTable.id })
    .from(menuTable)
    .where(and(eq(menuTable.titleKey, 'chat'), eq(menuTable.isActive, true)))
    .limit(1)
    .execute()
  return entries.length > 0
}

const findFeatureGroup = async (
  tx: Executor,
  feature: ChatOwnerFeature,
  featureId: number,
  isLocked: boolean,
): Promise<{ id: number; name: string | null } | null> => {
  const query = tx
    .select({
      id: chatConversationsTable.id,
      name: chatConversationsTable.name,
    })
    .from(chatConversationsTable)
    .where(
      and(
        eq(chatConversationsTable.ownerFeature, feature),
        eq(chatConversationsTable.ownerFeatureId, featureId),
        eq(chatConversationsTable.kind, ChatConversationKind.GROUP),
      ),
    )
  const rows = isLocked
    ? await query.for('update').execute()
    : await query.execute()
  return rows.at(0) ?? null
}

// Keeps the chat group of a team or a game search in line with its members: the group opens at the second member, a
// member who left it is not added again, a shrunk or empty group stays, and nobody is kept out for a block. It runs in
// the transaction of the change that moved the members and only reports the user ids it changed, as the route
// publishes the events once the transaction committed. While the setting is off or the chat is inactive it does nothing.
const syncFeatureGroup = async (
  tx: Executor,
  input: FeatureGroupInput,
): Promise<FeatureGroupChange> => {
  const setting = (
    await tx
      .select({ value: settingsTable.value })
      .from(settingsTable)
      .where(eq(settingsTable.name, 'chatFeatureGroups'))
      .execute()
  ).at(0)
  if (setting?.value !== 'true') {
    return noFeatureGroupChange()
  }
  const isActive = await isChatMenuActive(tx)
  if (!isActive) {
    return noFeatureGroupChange()
  }

  const wanted = [...new Set(input.memberIds)]
  const name = cutName(input.name)
  let group = await findFeatureGroup(tx, input.feature, input.featureId, true)
  if (!group) {
    if (wanted.length < 2) {
      return noFeatureGroupChange()
    }
    const [{ insertId }] = await tx
      .insert(chatConversationsTable)
      .values({
        kind: ChatConversationKind.GROUP,
        name,
        ownerFeature: input.feature,
        ownerFeatureId: input.featureId,
        createdAt: new Date(),
      })
      .execute()
    group = { id: insertId, name }
  }

  const current = (
    await tx
      .select({ userId: chatMembersTable.userId })
      .from(chatMembersTable)
      .where(eq(chatMembersTable.conversationId, group.id))
      .execute()
  ).map((row) => row.userId)
  const leavers = new Set(
    (
      await tx
        .select({ userId: chatGroupLeavesTable.userId })
        .from(chatGroupLeavesTable)
        .where(eq(chatGroupLeavesTable.conversationId, group.id))
        .execute()
    ).map((row) => row.userId),
  )
  const currentSet = new Set(current)
  const wantedSet = new Set(wanted)
  const added = wanted.filter(
    (userId) => !currentSet.has(userId) && !leavers.has(userId),
  )
  const removed = current.filter((userId) => !wantedSet.has(userId))

  if (added.length) {
    const now = new Date()
    await tx
      .insert(chatMembersTable)
      .values(
        added.map((userId) => ({
          conversationId: group.id,
          userId,
          joinedAt: now,
        })),
      )
      .execute()
  }
  if (removed.length) {
    await tx
      .delete(chatMembersTable)
      .where(
        and(
          eq(chatMembersTable.conversationId, group.id),
          inArray(chatMembersTable.userId, removed),
        ),
      )
      .execute()
  }
  if (group.name !== name) {
    await tx
      .update(chatConversationsTable)
      .set({ name })
      .where(eq(chatConversationsTable.id, group.id))
      .execute()
  }
  return { conversationId: group.id, added, removed }
}

// The name of a team or a search changed: the group, when there is one, follows it. Resolves the conversation id, so
// the caller can tell the members. It ignores the setting, as an existing group keeps its name current either way.
export const renameFeatureGroup = async (
  tx: Executor,
  feature: ChatOwnerFeature,
  featureId: number,
  name: string,
): Promise<number | null> => {
  const group = await findFeatureGroup(tx, feature, featureId, true)
  if (!group) {
    return null
  }
  const cut = cutName(name)
  if (group.name !== cut) {
    await tx
      .update(chatConversationsTable)
      .set({ name: cut })
      .where(eq(chatConversationsTable.id, group.id))
      .execute()
  }
  return group.id
}

export default syncFeatureGroup
