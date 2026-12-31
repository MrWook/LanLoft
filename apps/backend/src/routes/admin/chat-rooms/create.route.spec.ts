import { describe, expect, it, vi } from 'vitest'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import {
  ATTENDEE,
  captureAudits,
  injectAs,
} from '../../../../tests/tournament/routeHarness'
import {
  chatLiveUpdates,
  configsOf,
  conversationRow,
} from '../../../../tests/chat/chatRoutes'
import createRoute from './create.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const setup = () => {
  const createMock = vi
    .spyOn(ChatConversationsRepository.prototype, 'createRoom')
    .mockResolvedValue(8)
  vi.spyOn(
    ChatConversationsRepository.prototype,
    'findRooms',
  ).mockResolvedValue([
    conversationRow(ChatConversationKind.ROOM, 3),
    { ...conversationRow(ChatConversationKind.ROOM, 8), name: 'hall' },
  ])
  return createMock
}

const create = async (
  body: Record<string, unknown>,
  prepare = chatLiveUpdates().prepare,
) =>
  await injectAs(
    createRoute,
    { method: 'POST', url: '/admin/chat-rooms', body },
    ATTENDEE,
    '/admin/chat-rooms',
    prepare,
  )

describe('POST /admin/chat-rooms', () => {
  it('should need the chatRoomsManage permission and keep the audit', async () => {
    const [{ method, config }] = await configsOf(createRoute)

    expect(method).toBe('POST')
    expect(config).toMatchObject({
      name: 'chatRoomsManage',
      isPermissionNeeded: true,
    })
    expect(config).not.toMatchObject({ audit: false })
  })

  it('creates a room at the end, trims its name, tells the holders and audits it', async () => {
    const createMock = setup()
    const { liveUpdates, prepare } = chatLiveUpdates()
    const holdersMock = vi.spyOn(liveUpdates, 'sendToHolders')
    const { audits, prepare: prepareAudits } = captureAudits()

    const response = await create({ name: ' hall ' }, (app) => {
      prepare(app)
      prepareAudits(app)
    })

    expect(response.statusCode).toBe(200)
    expect(response.json<{ id: number; name: string }>()).toMatchObject({
      id: 8,
      name: 'hall',
    })
    expect(createMock).toHaveBeenCalledWith('hall', false)
    expect(holdersMock).toHaveBeenCalledWith('chatList', {
      kind: 'conversation.changed',
      conversationId: 8,
    })
    expect(audits[0]).toMatchObject({ targetId: 8 })
  })

  it('stores isReadOnly', async () => {
    const createMock = setup()

    const response = await create({ name: 'news', isReadOnly: true })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith('news', true)
  })

  it('refuses a room name over 64 characters', async () => {
    const createMock = setup()

    const response = await create({ name: 'a'.repeat(65) })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.paramsInvalid)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('counts the length after the trim', async () => {
    const createMock = setup()

    const response = await create({ name: ` ${'a'.repeat(64)} ` })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith('a'.repeat(64), false)
  })

  it('refuses a name of only whitespace', async () => {
    const createMock = setup()

    const response = await create({ name: '   ' })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})
