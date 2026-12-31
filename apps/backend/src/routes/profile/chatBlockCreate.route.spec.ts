import { describe, expect, it, vi } from 'vitest'
import AttendeesRepository from '../../db/repository/Attendees'
import ChatBlocksRepository from '../../db/repository/chat/ChatBlocks'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import { ATTENDEE, injectAs } from '../../../tests/tournament/routeHarness'
import { attendeeEntry, configsOf } from '../../../tests/chat/chatRoutes'
import chatBlockCreateRoute from './chatBlockCreate.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const setup = () => {
  vi.spyOn(AttendeesRepository.prototype, 'findAll').mockResolvedValue([
    attendeeEntry(5),
    attendeeEntry(6),
  ])
  return vi.spyOn(ChatBlocksRepository.prototype, 'block').mockResolvedValue()
}

const block = async (userId: number) =>
  await injectAs(
    chatBlockCreateRoute,
    { method: 'POST', url: '/profile/chat-blocks', body: { userId } },
    ATTENDEE,
    '/profile',
  )

describe('POST /profile/chat-blocks', () => {
  it('should need the chatBlocks permission and stay out of the audit log', async () => {
    const [{ method, config }] = await configsOf(chatBlockCreateRoute)

    expect(method).toBe('POST')
    expect(config).toMatchObject({
      name: 'chatBlocks',
      isPermissionNeeded: true,
      audit: false,
    })
  })

  it('blocks an attendee', async () => {
    const blockMock = setup()

    const response = await block(6)

    expect(response.statusCode).toBe(200)
    expect(blockMock).toHaveBeenCalledWith(5, 6)
  })

  it('refuses blocking oneself', async () => {
    const blockMock = setup()

    const response = await block(5)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.paramsInvalid)
    expect(blockMock).not.toHaveBeenCalled()
  })

  it("answers notFound for a user who isn't an attendee", async () => {
    const blockMock = setup()

    const response = await block(99)

    expect(response.statusCode).toBe(404)
    expect(blockMock).not.toHaveBeenCalled()
  })

  it('answers success again for a user who is blocked already', async () => {
    const blockMock = setup()

    expect((await block(6)).statusCode).toBe(200)
    expect((await block(6)).statusCode).toBe(200)
    expect(blockMock).toHaveBeenCalledTimes(2)
  })
})
