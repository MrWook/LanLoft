---
paths:
  - "**/*{c,C}hat*"
  - "**/chat/**"
  - "**/chat-rooms/**"
---

# Chat

Chat rooms, chat groups and direct messages (spec `docs/superpowers/specs/2026-12-22-chat-design.md`). Terms: chat room, chat group, direct message, conversation, chat message; UI texts never say "channel", "DM" or "group" alone.

**Data model** (`db/schema/chat/`): `chatConversations` (`kind` `room` | `group` | `direct`; `name` and `position` for rooms, `ownerId` for groups, `directKey` for direct messages so a pair has one conversation, `ownerFeature`/`ownerFeatureId` for a room that a later feature owns, `lastMessageId`), `chatMembers` (groups and direct messages; for a room a row only holds the read marker and is never a membership check), `chatMessages` (body at most 4000 characters, Markdown, `replyToId`, edited and deleted marks), `chatReactions` (at most 20 different emojis per message, an emoji at most 32 bytes), `chatMentions`, `chatBlocks` (`blockerId`, `blockedId`; kept across parties). The seed and the migration create one room, `general`, and the menu rows 45 (`chat`) and 46 (`chatRooms`, the admin page). Repositories are in `db/repository/chat/`.

**Permissions**: `chatList` (list, messages, presence, users, read), `chatWrite` (send, edit, delete own, react, direct, group create/edit/leave) and `chatBlocks` (`profile/chat-blocks`) are attendee permissions of the `user` group; `chatRoomsManage` (`admin/chat-rooms/{list,create,edit,remove,reorder}`, audited) and `chatModerate` (checked in the delete handler through `config.checkedPermissions`, only for room messages) are staff (`orga`, `admin`). A room that a feature owns is not managed by `chatRoomsManage` (`findManagedRooms`). The chat has no routes to switch off: while the menu entry `chat` is inactive (`services/chat/isChatActive.ts`) the writing routes answer `notFound` and no chat push goes out.

**`notFound` rule**: a chat group or direct message that the viewer is not a member of is answered with `notFound` on every route, never `accessDenied`, so its existence is not announced. A block is refused with the same `notFound` (a blocked user can't open a direct message with the blocker or add them to a chat group). A message by a blocked user pings nobody; the blocker's client shows it collapsed.

**Blocks**: `GET/POST /profile/chat-blocks` (a bare `ChatUser[]`), `DELETE /profile/chat-blocks/:userId`; only attendees of the attendee list can be blocked, blocking again changes nothing. The profile's `ChatBlocksCard` calls the routes directly and doesn't update an open chat page; `useChat` has `block` only.

**Events and presence**: `services/chat/publishChatEvent.ts` sends a room's events to every socket whose user holds `chatList` (`sendToHolders`) and any other conversation's only to its members (`sendToUsers`); see `live-updates.md` for the socket's user and `closeUser`. `LiveUpdatesService` counts sockets per user and announces a user offline only after `CHAT_PRESENCE_GRACE_MS` (30 s), so a reload doesn't flicker; a return within the grace announces nothing. Send rate: 20 per 10 seconds per user.

**Audit opt-out**: the message routes (send, edit, delete, react, read, the block routes) set `config.audit: false` and are listed in `AUDIT_OPT_OUTS` in `createServer.spec.ts` with "private messages are no admin record"; creating, renaming, reordering and deleting rooms and groups stays audited.

**Notifications**: area `CHAT`, keys `CHAT_MESSAGE` and `CHAT_MENTION`, the push text is the first 100 characters (mentions shown as `@user`), the path is `/general/chat?c={conversationId}` (`services/chat/pingChatMessage.ts`, see `notifications.md`).

**The wipe at the end of a party** (`services/parties/wipeParty.ts`): reactions, mentions, messages and members are emptied and the chat groups and direct messages deleted, the rooms stay as the staff made them (their `lastMessageId` is reset). Blocks are kept. Archiving does not copy chat messages anywhere.

**Frontend**: `pages/general/chat.vue` and `components/pages/general/chat/`; `composables/pages/general/useChat.ts` holds the conversations and messages and follows the socket's chat events (`onChat`, reload after `onReconnect`), `composables/useChatUnread.ts` the shared unread count for the menu badge ("99+" above 99). `pages/admin/chat-rooms.vue` is the room admin (create, rename, reorder through the whole id list of the managed rooms, remove). The emoji picker (`ChatEmojiPicker.vue`) loads `emoji-picker-element` and its data files from `emoji-picker-element-data` as bundled assets (`?url`), never from a CDN, as the LAN often has no internet; nothing in the chat needs a secure context (no `crypto.subtle`, no `crypto.randomUUID`).
