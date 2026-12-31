import { Value } from 'typebox/value'
import {
  type ChatConversation,
  type ChatMessage,
  ChatConversationKind,
  chatConversationsPayloadTypebox,
  chatConversationTypebox,
  chatMessagesPayloadTypebox,
} from '@repo/shared/src/api/general/chat/chat.schema'
import type { SimUser } from '../simulatedUsers'
import {
  isSuccess,
  pick,
  presentAttendees,
  randomInt,
  read,
  send,
  shuffle,
  simUserIds,
  toResult,
  type LiveUser,
} from './helpers'
import type { ActionContext, ActionResult, SimulationAction } from './types'

const BASE_URL = '/api/general/chat'

const MENTION_CHANCE = 0.2
const MAX_SIM_GROUPS = 3
const MESSAGES_READ = 20

export const SIM_CHAT_LINES: readonly string[] = [
  'anyone up for a round later?',
  'who has the better ping on the server right now?',
  'my graphics card is running hot, send help',
  'does anybody have a spare charger?',
  'the pizza is here!',
  'gg, that was close',
  'I need a coffee before the next match',
  'is the tournament starting on time?',
  'someone is hogging the switch again',
  'good morning, or whatever time it is',
  'I just lost my seat, where did my stuff go?',
  'that map is brutal',
  'one more game and then I sleep, promise',
  'who wants to team up for the next round?',
  'the wifi in the corner is terrible',
  'did you see the timetable for tonight?',
  'I could really use a snack',
  'my keyboard just died, typing on a spare one',
  'nice shot!',
  'can someone restart the server?',
  'lag spike again, was that just me?',
  'I am heading to the kitchen, need anything?',
  'we need one more player for the lobby',
  'has anyone seen my headset?',
  'what are we playing after dinner?',
  'that last round was pure chaos',
  'I vote for something relaxed next',
  "the music is a bit loud, isn't it?",
  'thanks for the help earlier!',
  'who is joining the quiz?',
  'my team is on fire tonight',
  'hold on, update downloading',
  'is there still food left?',
  'respect to whoever set up the network',
  'I am done for tonight, see you tomorrow',
  'let us take a group photo later',
]

export const SIM_CHAT_REPLIES: readonly string[] = [
  'haha, same here',
  'agreed!',
  'count me in',
  'not right now, maybe later',
  'good point',
  'I think so too',
  'give me five minutes',
  'sure, why not',
  'no idea, sorry',
  'that sounds fun',
  'same, honestly',
  'yes, I saw that too',
  'thanks, will do',
  'nope, not me',
  'exactly what I was thinking',
  'let me check and get back to you',
  'lol, true',
  'I will bring some',
  'wait, really?',
  'okay, deal',
  'you got it',
  'probably, yes',
  'I would say go for it',
  'maybe after the next round',
  'that was me, sorry!',
  'thumbs up from my side',
  'cannot argue with that',
  'hmm, not sure about that one',
  'well played',
  'right behind you',
]

export const SIM_CHAT_DIRECT_LINES: readonly string[] = [
  'hey, do you have a minute?',
  'want to play a round together?',
  'can I borrow your charger?',
  'are you coming to the tournament?',
  'where are you sitting again?',
  'I saved you a seat next to me',
  'got any spare cables?',
  'let us grab food together',
  'did you already eat?',
  'meet me at the entrance in ten',
  'how is your match going?',
  'thanks again for yesterday',
  'do you know the password for the guest wifi?',
  'I am heading out for some fresh air, join?',
  'could you watch my seat for a bit?',
  'you were great in that last game',
  'what time do you want to start?',
  'save me a spot in your team',
  'do you still have that game installed?',
  'just checking in, all good?',
  'I owe you a drink',
  'ping me when you are free',
  'can you show me that setting later?',
  'the server is up again, come join',
  'I found your hoodie',
  'did you vote in the poll?',
  'let us do a rematch',
  'how long are you staying tonight?',
  'sorry, I was away from my desk',
  'see you at the next round',
]

export const SIM_CHAT_GROUP_NAMES: readonly string[] = [
  'Night owls',
  'Team Blitz',
  'Snack run crew',
  'The usual suspects',
  'Strategy corner',
  'Early birds',
  'Couch squad',
  'Tournament prep',
  'Rematch gang',
]

export const SIM_CHAT_EMOJIS: readonly string[] = [
  '👍',
  '😂',
  '🔥',
  '🎮',
  '❤️',
  '😮',
  '👏',
  '🍕',
  '🙌',
  '💯',
]

const isConversationList = (
  data: unknown,
): data is { conversations: ChatConversation[] } =>
  Value.Check(chatConversationsPayloadTypebox, data)

const isMessageList = (data: unknown): data is { messages: ChatMessage[] } =>
  Value.Check(chatMessagesPayloadTypebox, data)

const isConversation = (data: unknown): data is ChatConversation =>
  Value.Check(chatConversationTypebox, data)

// The routes answer 404 while the menu entry chat is inactive, which leaves the chat alone for now and fails nothing
const toChatResult = (result: ActionResult): ActionResult =>
  typeof result === 'object' && result.statusCode === 404 ? 'skipped' : result

const pickLine = (context: ActionContext, lines: readonly string[]) =>
  pick(context.random, [...lines]) ?? ''

const sendMessage = async (
  context: ActionContext,
  actor: SimUser,
  conversationId: number,
  body: string,
  reply?: { messageId: number },
) =>
  toChatResult(
    await send(context, actor, {
      method: 'POST',
      url: `${BASE_URL}/${String(conversationId)}/messages`,
      // the author of a replied message is simulated, so the ping stays among simulated users
      body: reply
        ? { body, replyToMessageId: reply.messageId, pingReplied: true }
        : { body },
    }),
  )

// Whether only simulated users take part, so a chat group or direct message with a real person is never written to
const isSimulatedOnly = (conversation: ChatConversation, ids: Set<number>) =>
  conversation.memberIds.every((id) => ids.has(id)) &&
  (conversation.partnerId === null || ids.has(conversation.partnerId))

const readMessages = async (
  context: ActionContext,
  actor: SimUser,
  conversation: ChatConversation,
): Promise<{ messages: ChatMessage[] } | { result: ActionResult }> => {
  const loaded = await read(
    context,
    actor,
    `${BASE_URL}/${String(conversation.id)}/messages`,
    { limit: String(MESSAGES_READ) },
  )
  if ('result' in loaded) {
    return { result: toChatResult(loaded.result) }
  }
  if (!isMessageList(loaded.data)) {
    return { result: 'skipped' }
  }
  return { messages: loaded.data.messages.filter((m) => m.deletedAt === null) }
}

const writeToRoom = async (
  context: ActionContext,
  actor: LiveUser,
  rooms: ChatConversation[],
  attendees: LiveUser[],
): Promise<ActionResult> => {
  const room = pick(context.random, rooms)
  if (!room) {
    return 'skipped'
  }
  const line = pickLine(context, SIM_CHAT_LINES)
  const mentioned =
    context.random() < MENTION_CHANCE
      ? pick(
          context.random,
          attendees.filter((user) => user.id !== actor.id),
        )
      : undefined
  const body = mentioned ? `<@${String(mentioned.id)}> ${line}` : line
  return await sendMessage(context, actor, room.id, body)
}

const reply = async (
  context: ActionContext,
  actor: LiveUser,
  rooms: ChatConversation[],
  attendees: LiveUser[],
): Promise<ActionResult> => {
  const room = pick(context.random, rooms)
  if (!room) {
    return 'skipped'
  }
  const loaded = await readMessages(context, actor, room)
  if ('result' in loaded) {
    return loaded.result
  }
  const ids = simUserIds(context)
  // a message of a real attendee is never replied to, as the reply would ping them
  const target = pick(
    context.random,
    loaded.messages.filter(
      (message) => message.authorId !== actor.id && ids.has(message.authorId),
    ),
  )
  if (!target) {
    return await writeToRoom(context, actor, rooms, attendees)
  }
  return await sendMessage(
    context,
    actor,
    room.id,
    pickLine(context, SIM_CHAT_REPLIES),
    { messageId: target.id },
  )
}

// Reacting works in a read-only room too, so it takes every room and the writable ones for its fallback.
const react = async (
  context: ActionContext,
  actor: LiveUser,
  rooms: ChatConversation[],
  writableRooms: ChatConversation[],
  attendees: LiveUser[],
): Promise<ActionResult> => {
  const room = pick(context.random, rooms)
  if (!room) {
    return 'skipped'
  }
  const loaded = await readMessages(context, actor, room)
  if ('result' in loaded) {
    return loaded.result
  }
  const target = pick(context.random, loaded.messages)
  const emoji = pick(context.random, [...SIM_CHAT_EMOJIS])
  if (!target || emoji === undefined) {
    return await writeToRoom(context, actor, writableRooms, attendees)
  }
  // the route answers a second reaction of the same emoji with a conflict
  const isReacted = target.reactions.some(
    (reaction) =>
      reaction.emoji === emoji && reaction.userIds.includes(actor.id),
  )
  if (isReacted) {
    return 'skipped'
  }
  return toChatResult(
    await send(context, actor, {
      method: 'PUT',
      url: `${BASE_URL}/${String(room.id)}/messages/${String(target.id)}/reactions/${encodeURIComponent(emoji)}`,
    }),
  )
}

const writeDirect = async (
  context: ActionContext,
  actor: LiveUser,
  attendees: LiveUser[],
): Promise<ActionResult> => {
  const partner = pick(
    context.random,
    attendees.filter((user) => user.id !== actor.id),
  )
  if (!partner) {
    return 'skipped'
  }
  const response = await context.client.request(actor, {
    method: 'POST',
    url: `${BASE_URL}/direct`,
    body: { userId: partner.id },
  })
  if (!isSuccess(response.statusCode)) {
    return toChatResult(toResult(response.statusCode))
  }
  if (!isConversation(response.json)) {
    return 'skipped'
  }
  return await sendMessage(
    context,
    actor,
    response.json.id,
    pickLine(context, SIM_CHAT_DIRECT_LINES),
  )
}

const writeGroup = async (
  context: ActionContext,
  actor: LiveUser,
  groups: ChatConversation[],
  attendees: LiveUser[],
): Promise<ActionResult> => {
  const others = attendees.filter((user) => user.id !== actor.id)
  const existing = pick(context.random, groups)
  if (groups.length >= MAX_SIM_GROUPS && existing) {
    return await sendMessage(
      context,
      actor,
      existing.id,
      pickLine(context, SIM_CHAT_LINES),
    )
  }
  if (others.length < 2) {
    return 'skipped'
  }
  const members = shuffle(context.random, others).slice(
    0,
    randomInt(context.random, 2, Math.min(4, others.length)),
  )
  const response = await context.client.request(actor, {
    method: 'POST',
    url: `${BASE_URL}/groups`,
    body: {
      name: pickLine(context, SIM_CHAT_GROUP_NAMES),
      memberIds: members.map((user) => user.id),
    },
  })
  if (!isSuccess(response.statusCode)) {
    return toChatResult(toResult(response.statusCode))
  }
  if (!isConversation(response.json)) {
    return 'skipped'
  }
  return await sendMessage(
    context,
    actor,
    response.json.id,
    pickLine(context, SIM_CHAT_LINES),
  )
}

// One present attendee talks: mostly in a chat room, now and then a reply, a reaction, a direct message or a chat
// group. Everything that involves a second user only involves simulated ones, and which conversations belong to the
// simulation is read from the API, so the action keeps no state.
const chat: SimulationAction = {
  name: 'chat',
  weight: 8,
  async run(context) {
    const attendees = await presentAttendees(context)
    const actor = pick(context.random, attendees)
    if (!actor) {
      return 'skipped'
    }
    const loaded = await read(context, actor, BASE_URL)
    if ('result' in loaded) {
      return toChatResult(loaded.result)
    }
    if (!isConversationList(loaded.data)) {
      return 'skipped'
    }
    const ids = simUserIds(context)
    const rooms = loaded.data.conversations.filter(
      (conversation) =>
        conversation.kind === ChatConversationKind.ROOM &&
        !conversation.isFeatureOwned,
    )
    if (rooms.length === 0) {
      return 'skipped'
    }
    // Only a holder of chatModerate writes into a read-only room, which no simulated attendee is.
    const writableRooms = rooms.filter(
      (conversation) => !conversation.isReadOnly,
    )
    const groups = loaded.data.conversations.filter(
      (conversation) =>
        conversation.kind === ChatConversationKind.GROUP &&
        isSimulatedOnly(conversation, ids),
    )

    const roll = context.random()
    if (roll < 0.55) {
      return await writeToRoom(context, actor, writableRooms, attendees)
    }
    if (roll < 0.7) {
      return await reply(context, actor, writableRooms, attendees)
    }
    if (roll < 0.85) {
      return await react(context, actor, rooms, writableRooms, attendees)
    }
    if (roll < 0.95) {
      return await writeDirect(context, actor, attendees)
    }
    return await writeGroup(context, actor, groups, attendees)
  },
}

export default chat
