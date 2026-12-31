import type { ChatMessage, ChatPin, ChatReaction } from './chat.schema'

// What the backend pushes to the sockets of the users who may see a conversation. Unlike the topics, an event carries
// its data, since a chat message can't be refetched by a topic without a request per message.
export type ChatEvent =
  | {
      kind: 'message.created' | 'message.edited'
      conversationId: number
      message: ChatMessage
    }
  | { kind: 'message.deleted'; conversationId: number; messageId: number }
  | { kind: 'message.pinned'; conversationId: number; pin: ChatPin }
  | { kind: 'message.unpinned'; conversationId: number; messageId: number }
  | { kind: 'conversation.changed'; conversationId: number }
  // Goes only to the reader's own sockets, so reading on one device or tab clears the badge on the others.
  | { kind: 'conversation.read'; conversationId: number; messageId: number }
  | {
      kind: 'reactions.changed'
      conversationId: number
      messageId: number
      reactions: ChatReaction[]
    }
  | { kind: 'presence.changed'; userId: number; isOnline: boolean }
  // The archive of a party deleted the chat groups and direct messages and emptied the chat rooms, so a client loads
  // its conversations and counts again.
  | { kind: 'party.archived' }
