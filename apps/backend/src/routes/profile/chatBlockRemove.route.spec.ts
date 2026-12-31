import { describe, expect, it, vi } from 'vitest'
import ChatBlocksRepository from '../../db/repository/chat/ChatBlocks'
import { ATTENDEE, injectAs } from '../../../tests/tournament/routeHarness'
import { configsOf } from '../../../tests/chat/chatRoutes'
import chatBlockRemoveRoute from './chatBlockRemove.route'

const unblock = async () =>
  await injectAs(
    chatBlockRemoveRoute,
    { method: 'DELETE', url: '/profile/chat-blocks/6' },
    ATTENDEE,
    '/profile',
  )

describe('DELETE /profile/chat-blocks/:userId', () => {
  it('should need the chatBlocks permission and stay out of the audit log', async () => {
    const [{ method, config }] = await configsOf(chatBlockRemoveRoute)

    expect(method).toBe('DELETE')
    expect(config).toMatchObject({
      name: 'chatBlocks',
      isPermissionNeeded: true,
      audit: false,
    })
  })

  it('unblocks a user', async () => {
    const unblockMock = vi
      .spyOn(ChatBlocksRepository.prototype, 'unblock')
      .mockResolvedValue(true)

    const response = await unblock()

    expect(response.statusCode).toBe(200)
    expect(unblockMock).toHaveBeenCalledWith(5, 6)
  })

  it('unblocking an unknown block answers notFound', async () => {
    vi.spyOn(ChatBlocksRepository.prototype, 'unblock').mockResolvedValue(false)

    const response = await unblock()

    expect(response.statusCode).toBe(404)
  })
})
