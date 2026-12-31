import { type Static, Type } from '@fastify/type-provider-typebox'

export const CHAT_BODY_MAX_LENGTH = 4000
export const CHAT_PAGE_LIMIT = 50
// Different emojis on one message, not reactions: many users may react with the same one
export const CHAT_REACTION_EMOJI_LIMIT = 20
export const CHAT_EMOJI_MAX_BYTES = 32
// The backend counts one above the cap, so the clients show "10+", as an exact count above it tells a busy chat room
// nothing more
export const CHAT_UNREAD_CAP = 10
export const CHAT_PUSH_TEXT_LENGTH = 100
// A user whose last socket closed stays online this long, so a reload doesn't flicker the presence
export const CHAT_PRESENCE_GRACE_MS = 30_000
// A tab without input this long tells the server it is idle, so a user whose tabs are all idle shows away
export const PRESENCE_IDLE_MS = 5 * 60 * 1000
export const CHAT_NAME_MAX_LENGTH = 64
// Pinned messages in one conversation
export const CHAT_PIN_LIMIT = 5
// The members one request may name for a chat group, so a single call can't add every attendee
export const CHAT_GROUP_MEMBER_LIMIT = 50
// A mention is stored as <@userId> in the body, so a rename of the user changes nothing in old messages
export const CHAT_MENTION_PATTERN = /<@(\d+)>/g

// The distinct ids of the mention tokens of a body, in the order of their first appearance
export const extractMentionIds = (body: string): number[] => {
  const ids = Array.from(body.matchAll(CHAT_MENTION_PATTERN), (match) =>
    Number(match[1]),
  )
  return [...new Set(ids)]
}

// The features whose teams and searches own a chat group, named in chatConversations.ownerFeature
export const ChatOwnerFeature = {
  TOURNAMENT_TEAM: 'tournamentTeam',
  GAME_SEARCH: 'gameSearch',
} as const
export type ChatOwnerFeature =
  (typeof ChatOwnerFeature)[keyof typeof ChatOwnerFeature]

export enum ChatConversationKind {
  ROOM = 'room',
  GROUP = 'group',
  DIRECT = 'direct',
}

const idTypebox = Type.Integer({ minimum: 1 })

export const chatReactionTypebox = Type.Object({
  emoji: Type.String(),
  userIds: Type.Array(Type.Number()),
})
export type ChatReaction = Static<typeof chatReactionTypebox>

export const chatMessageTypebox = Type.Object({
  id: Type.Number(),
  conversationId: Type.Number(),
  authorId: Type.Number(),
  authorNickname: Type.String(),
  // empty once the message is deleted
  body: Type.String(),
  createdAt: Type.String({ format: 'date-time' }),
  editedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  deletedAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  replyTo: Type.Union([
    Type.Object({
      messageId: Type.Number(),
      authorId: Type.Number(),
      authorNickname: Type.String(),
      // null when the original is deleted
      firstLine: Type.Union([Type.String(), Type.Null()]),
    }),
    Type.Null(),
  ]),
  reactions: Type.Array(chatReactionTypebox),
  mentionedUserIds: Type.Array(Type.Number()),
})
export type ChatMessage = Static<typeof chatMessageTypebox>

export const chatConversationTypebox = Type.Object({
  id: Type.Number(),
  kind: Type.Enum(ChatConversationKind),
  // null for a direct message, whose name is the partner's
  name: Type.Union([Type.String(), Type.Null()]),
  // the other user of a direct message
  partnerId: Type.Union([Type.Number(), Type.Null()]),
  // the creator of a chat group
  ownerId: Type.Union([Type.Number(), Type.Null()]),
  // a chat room that a feature owns (e.g. a tournament) can't be renamed or removed by hand
  isFeatureOwned: Type.Boolean(),
  // only the holders of chatModerate write into a read-only chat room
  isReadOnly: Type.Boolean(),
  // the feature that owns the conversation, for the page to tell a team's or a search's chat group apart
  ownerFeature: Type.Union([Type.String(), Type.Null()]),
  memberIds: Type.Array(Type.Number()),
  // capped at CHAT_UNREAD_CAP + 1 by the backend
  unreadCount: Type.Number(),
  mentionCount: Type.Number(),
  lastMessageId: Type.Union([Type.Number(), Type.Null()]),
  lastReadMessageId: Type.Union([Type.Number(), Type.Null()]),
})
export type ChatConversation = Static<typeof chatConversationTypebox>

export const chatUserTypebox = Type.Object({
  id: Type.Number(),
  nickname: Type.String(),
})
export type ChatUser = Static<typeof chatUserTypebox>

export const chatConversationParamsTypebox = Type.Object({ id: idTypebox })
export const chatPinParamsTypebox = Type.Object({ id: idTypebox })
export const chatMessageParamsTypebox = Type.Object({
  id: idTypebox,
  messageId: idTypebox,
})
// The byte count is checked in the route, the schema only bounds the characters
export const chatReactionParamsTypebox = Type.Object({
  id: idTypebox,
  messageId: idTypebox,
  emoji: Type.String({ minLength: 1, maxLength: CHAT_EMOJI_MAX_BYTES }),
})

// A body of only whitespace is refused by the route
const chatBodyTypebox = Type.String({
  minLength: 1,
  maxLength: CHAT_BODY_MAX_LENGTH,
})

export const sendChatMessageBody = Type.Object(
  {
    body: chatBodyTypebox,
    replyToMessageId: Type.Optional(idTypebox),
    // whether the author of the replied message gets a mention
    pingReplied: Type.Optional(Type.Boolean({ default: true })),
  },
  { additionalProperties: false },
)
export type SendChatMessageBody = Static<typeof sendChatMessageBody>

export const editChatMessageBody = Type.Object(
  { body: chatBodyTypebox },
  { additionalProperties: false },
)
export type EditChatMessageBody = Static<typeof editChatMessageBody>

// One of `before`, `after` and `around`, never two, which the route refuses
export const chatMessagesQuery = Type.Object({
  before: Type.Optional(idTypebox),
  after: Type.Optional(idTypebox),
  around: Type.Optional(idTypebox),
  limit: Type.Optional(
    Type.Integer({
      minimum: 1,
      maximum: CHAT_PAGE_LIMIT,
      default: CHAT_PAGE_LIMIT,
    }),
  ),
})
export type ChatMessagesQuery = Static<typeof chatMessagesQuery>

export const markChatReadBody = Type.Object(
  { messageId: idTypebox },
  { additionalProperties: false },
)
export type MarkChatReadBody = Static<typeof markChatReadBody>

export const openDirectBody = Type.Object(
  { userId: idTypebox },
  { additionalProperties: false },
)
export type OpenDirectBody = Static<typeof openDirectBody>

const chatNameTypebox = Type.String({
  minLength: 1,
  maxLength: CHAT_NAME_MAX_LENGTH,
})

const chatGroupMemberIdsTypebox = Type.Array(idTypebox, {
  uniqueItems: true,
  maxItems: CHAT_GROUP_MEMBER_LIMIT,
})

export const createChatGroupBody = Type.Object(
  {
    name: chatNameTypebox,
    memberIds: chatGroupMemberIdsTypebox,
  },
  { additionalProperties: false },
)
export type CreateChatGroupBody = Static<typeof createChatGroupBody>

export const editChatGroupBody = Type.Object(
  {
    name: Type.Optional(chatNameTypebox),
    memberIds: Type.Optional(chatGroupMemberIdsTypebox),
  },
  { additionalProperties: false },
)
export type EditChatGroupBody = Static<typeof editChatGroupBody>

// The name is trimmed and counted by the route, since a padded name that fits once trimmed is valid. The schema only
// keeps out a body of absurd size.
export const CHAT_ROOM_NAME_BODY_MAX_LENGTH = 1000
export const chatRoomBody = Type.Object(
  {
    name: Type.String({
      minLength: 1,
      maxLength: CHAT_ROOM_NAME_BODY_MAX_LENGTH,
    }),
    isReadOnly: Type.Optional(Type.Boolean()),
  },
  { additionalProperties: false },
)
export type ChatRoomBody = Static<typeof chatRoomBody>

export const chatRoomsReorderBody = Type.Object(
  { ids: Type.Array(idTypebox, { uniqueItems: true }) },
  { additionalProperties: false },
)
export type ChatRoomsReorderBody = Static<typeof chatRoomsReorderBody>

export const chatConversationsPayloadTypebox = Type.Object({
  conversations: Type.Array(chatConversationTypebox),
})
export type ChatConversationsPayload = Static<
  typeof chatConversationsPayloadTypebox
>

// The body stays as it was when the pin was read; a deleted message has no pin.
export const chatPinTypebox = Type.Object({
  messageId: Type.Number(),
  body: Type.String(),
  authorId: Type.Number(),
  authorName: Type.String(),
  pinnedAt: Type.String({ format: 'date-time' }),
  // null once the user who pinned it is deleted
  pinnedByName: Type.Union([Type.String(), Type.Null()]),
})
export type ChatPin = Static<typeof chatPinTypebox>

// Oldest first. A page shorter than the limit is the last one. The pins of the conversation, newest first, come with
// every page, as there are at most CHAT_PIN_LIMIT of them.
export const chatMessagesPayloadTypebox = Type.Object({
  messages: Type.Array(chatMessageTypebox),
  pins: Type.Array(chatPinTypebox),
})
export type ChatMessagesPayload = Static<typeof chatMessagesPayloadTypebox>

// Online with any tab active, playing while the ETI shows a game and no tab is active, away with only idle tabs, offline
// without a socket since the grace and no game
export const presenceStateTypebox = Type.Union([
  Type.Literal('online'),
  Type.Literal('away'),
  Type.Literal('playing'),
  Type.Literal('offline'),
])
export type PresenceState = Static<typeof presenceStateTypebox>

export const presenceTypebox = Type.Object({
  userId: Type.Number(),
  state: presenceStateTypebox,
  doNotDisturb: Type.Boolean(),
})
export type Presence = Static<typeof presenceTypebox>

// What a tab sends over the live-updates socket, only when its activity changed
export const presenceClientMessageSchema = Type.Object({
  type: Type.Literal('presence'),
  state: Type.Union([Type.Literal('active'), Type.Literal('idle')]),
})
export type PresenceClientMessage = Static<typeof presenceClientMessageSchema>

// The users who are not offline; a user missing from the list is offline
export const chatPresencePayloadTypebox = Type.Object({
  presences: Type.Array(presenceTypebox),
})
export type ChatPresencePayload = Static<typeof chatPresencePayloadTypebox>

// The viewer is not in the list of users to write to, but a mention of them needs their nickname, which no other source
// of the frontend has.
export const chatUsersPayloadTypebox = Type.Object({
  users: Type.Array(chatUserTypebox),
  viewer: Type.Union([chatUserTypebox, Type.Null()]),
})
export type ChatUsersPayload = Static<typeof chatUsersPayloadTypebox>

export const chatBlockBody = Type.Object(
  { userId: idTypebox },
  { additionalProperties: false },
)
export type ChatBlockBody = Static<typeof chatBlockBody>

export const chatBlockParamsTypebox = Type.Object({ userId: idTypebox })

export const CHAT_SEARCH_MIN_LENGTH = 3
export const CHAT_SEARCH_MAX_LENGTH = 100
export const CHAT_SEARCH_PAGE_LIMIT = 20

// `before` pages through the message hits only; the users and groups come with the first page.
export const chatSearchQuery = Type.Object({
  q: Type.String({
    minLength: CHAT_SEARCH_MIN_LENGTH,
    maxLength: CHAT_SEARCH_MAX_LENGTH,
  }),
  before: Type.Optional(idTypebox),
})
export type ChatSearchQuery = Static<typeof chatSearchQuery>

export const chatSearchMessageTypebox = Type.Object({
  id: Type.Number(),
  conversationId: Type.Number(),
  conversationKind: Type.Enum(ChatConversationKind),
  // the partner's name for a direct message, null only if the partner is gone
  conversationName: Type.Union([Type.String(), Type.Null()]),
  authorId: Type.Number(),
  authorName: Type.String(),
  createdAt: Type.String({ format: 'date-time' }),
  body: Type.String(),
})
export type ChatSearchMessage = Static<typeof chatSearchMessageTypebox>

// Messages newest first. A page shorter than CHAT_SEARCH_PAGE_LIMIT is the last one.
export const chatSearchPayloadTypebox = Type.Object({
  users: Type.Array(chatUserTypebox),
  groups: Type.Array(Type.Object({ id: Type.Number(), name: Type.String() })),
  messages: Type.Array(chatSearchMessageTypebox),
})
export type ChatSearchPayload = Static<typeof chatSearchPayloadTypebox>
