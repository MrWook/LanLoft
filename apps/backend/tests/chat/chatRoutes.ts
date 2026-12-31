import { vi } from 'vitest'
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import type { FastifyInstance } from 'fastify'
import {
  ChatConversationKind,
  type ChatMessage,
} from '@repo/shared/src/api/general/chat/chat.schema'
import MenuRepository from '../../src/db/repository/Menu'
import ChatConversationsRepository from '../../src/db/repository/chat/ChatConversations'
import type { ChatConversationsTable } from '../../src/db/schema/chat/chatConversations'
import type { ChatMessagesTable } from '../../src/db/schema/chat/chatMessages'
import LiveUpdatesService from '../../src/services/LiveUpdates'
import { routeConfigsOf } from '../tournament/routeHarness'

// A conversation as findReadable returns it
export const conversationRow = (
  kind: ChatConversationKind = ChatConversationKind.ROOM,
  id = 3,
): ChatConversationsTable => ({
  id,
  kind,
  name: kind === ChatConversationKind.DIRECT ? null : `conversation ${id}`,
  position: kind === ChatConversationKind.ROOM ? 1 : null,
  ownerId: null,
  directKey: null,
  createdAt: new Date('2026-12-22T10:00:00Z'),
  lastMessageId: null,
  ownerFeature: null,
  ownerFeatureId: null,
  isReadOnly: false,
})

// A stored message row
export const messageRow = (
  overrides: Partial<ChatMessagesTable> = {},
): ChatMessagesTable => ({
  id: 9,
  conversationId: 3,
  authorId: 5,
  body: 'hello',
  createdAt: new Date('2026-12-22T10:00:00Z'),
  editedAt: null,
  deletedAt: null,
  replyToMessageId: null,
  ...overrides,
})

// A message as the routes answer it
export const chatMessage = (
  overrides: Partial<ChatMessage> = {},
): ChatMessage => ({
  id: 9,
  conversationId: 3,
  authorId: 5,
  authorNickname: 'user1',
  body: 'hello',
  createdAt: '2026-12-22T10:00:00.000Z',
  editedAt: null,
  deletedAt: null,
  replyTo: null,
  reactions: [],
  mentionedUserIds: [],
  ...overrides,
})

// The chat menu entry, which switches the writing routes on and off
export const mockChatActive = (isActive = true) =>
  vi
    .spyOn(MenuRepository.prototype, 'findAll')
    .mockResolvedValue([{ id: 45, titleKey: 'chat', isActive }])

// The viewer may read the conversation, as far as findReadable is concerned
export const mockReadable = (conversation: ChatConversationsTable | null) =>
  vi
    .spyOn(ChatConversationsRepository.prototype, 'findReadable')
    .mockResolvedValue(conversation)

// A live-updates service the route can publish to, decorated before the route is registered
export const chatLiveUpdates = () => {
  const liveUpdates = new LiveUpdatesService()
  return {
    liveUpdates,
    prepare: (app: FastifyInstance) => {
      app.decorate('liveUpdates', liveUpdates)
    },
  }
}

// The routes a plugin registers, without the HEAD route that Fastify adds for each GET route
export const configsOf = async (route: FastifyPluginAsyncTypebox) =>
  (await routeConfigsOf(route)).filter(({ method }) => method !== 'HEAD')

// An attendee as the attendee list holds them, for the specs of the users who may be mentioned in a chat room
export const attendeeEntry = (id: number, displayName = `user${id}`) => ({
  id,
  displayName,
  username: `user${id}`,
  clanTag: null,
  steam: null,
  discord: null,
  battleNet: null,
  epic: null,
  seat: null,
  playing: [],
  tournaments: [],
})
