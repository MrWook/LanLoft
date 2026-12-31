import { describe, expect, it, vi } from 'vitest'
import {
  ChatConversationKind,
  type ChatSearchPayload,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatSearchRepository from '../../../db/repository/chat/ChatSearch'
import { ATTENDEE, injectAs } from '../../../../tests/tournament/routeHarness'
import { configsOf } from '../../../../tests/chat/chatRoutes'
import searchRoute from './search.route'

const PAYLOAD: ChatSearchPayload = {
  users: [{ id: 6, nickname: 'Bob' }],
  groups: [{ id: 4, name: 'Raid' }],
  messages: [
    {
      id: 9,
      conversationId: 4,
      conversationKind: ChatConversationKind.GROUP,
      conversationName: 'Raid',
      authorId: 6,
      authorName: 'Bob',
      createdAt: '2026-12-25T10:00:00.000Z',
      body: 'raid at nine',
    },
  ],
}

const search = async (url: string) =>
  await injectAs(searchRoute, { method: 'GET', url }, ATTENDEE, '/chat')

describe('GET /general/chat/search', () => {
  // The permission itself is enforced by the authentication hook of createServer, which this harness leaves out, so
  // the 403 for a viewer without chatList follows from the config checked here.
  it('should need chatList and limit the rate', async () => {
    expect(await configsOf(searchRoute)).toEqual([
      {
        method: 'GET',
        config: {
          name: 'chatList',
          isPermissionNeeded: true,
          rateLimit: { max: 10, timeWindow: 10_000 },
        },
      },
    ])
  })

  it("answers the repository's sections", async () => {
    const searchMock = vi
      .spyOn(ChatSearchRepository.prototype, 'search')
      .mockResolvedValue(PAYLOAD)

    const response = await search('/chat/search?q=raid&before=20')

    expect(response.statusCode).toBe(200)
    expect(response.json<unknown>()).toEqual(PAYLOAD)
    expect(searchMock).toHaveBeenCalledWith(ATTENDEE.userId, 'raid', 20)
  })

  it('refuses a term of 2 characters with 400', async () => {
    const searchMock = vi.spyOn(ChatSearchRepository.prototype, 'search')

    const response = await search('/chat/search?q=ab')

    expect(response.statusCode).toBe(400)
    expect(searchMock).not.toHaveBeenCalled()
  })

  it('refuses a term that is short once trimmed with 400', async () => {
    const searchMock = vi.spyOn(ChatSearchRepository.prototype, 'search')

    const response = await search('/chat/search?q=%20ab%20')

    expect(response.statusCode).toBe(400)
    expect(searchMock).not.toHaveBeenCalled()
  })
})
