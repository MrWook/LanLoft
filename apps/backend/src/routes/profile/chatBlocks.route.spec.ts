import { describe, expect, it, vi } from 'vitest'
import ChatBlocksRepository from '../../db/repository/chat/ChatBlocks'
import { ATTENDEE, injectAs } from '../../../tests/tournament/routeHarness'
import { configsOf } from '../../../tests/chat/chatRoutes'
import chatBlocksRoute from './chatBlocks.route'

describe('GET /profile/chat-blocks', () => {
  it('should need the chatBlocks permission and stay out of the audit log', async () => {
    const [{ method, config }] = await configsOf(chatBlocksRoute)

    expect(method).toBe('GET')
    expect(config).toMatchObject({
      name: 'chatBlocks',
      isPermissionNeeded: true,
      audit: false,
    })
  })

  it('lists the users the viewer blocked', async () => {
    const findMock = vi
      .spyOn(ChatBlocksRepository.prototype, 'findBlocked')
      .mockResolvedValue([{ id: 6, nickname: 'Bob' }])

    const response = await injectAs(
      chatBlocksRoute,
      { method: 'GET', url: '/profile/chat-blocks' },
      ATTENDEE,
      '/profile',
    )

    expect(response.statusCode).toBe(200)
    expect(response.json<unknown>()).toEqual([{ id: 6, nickname: 'Bob' }])
    expect(findMock).toHaveBeenCalledWith(5)
  })
})
