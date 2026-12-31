import { describe, expect, it, vi } from 'vitest'
import HelpDeskRepliesRepository from '../../../db/repository/HelpDeskReplies'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import reorderRoute from './reorder.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const put = async (payload: object) =>
  await injectAs(
    reorderRoute,
    { method: 'PUT', url: '/admin/help-desk-replies/order', payload },
    undefined,
    '/admin/help-desk-replies',
  )

describe('PUT /admin/help-desk-replies/order', () => {
  it('needs helpDeskRepliesManage and keeps the audit', async () => {
    const routes = await routeConfigsOf(reorderRoute)

    expect(routes).toHaveLength(1)
    expect(routes[0]?.config).toEqual({
      name: 'helpDeskRepliesManage',
      isPermissionNeeded: true,
    })
  })

  it('sets the order of a language', async () => {
    const reorderMock = vi
      .spyOn(HelpDeskRepliesRepository.prototype, 'reorder')
      .mockResolvedValue(true)

    const response = await put({ language: 'de', ids: [3, 1, 2] })

    expect(response.statusCode).toBe(200)
    expect(reorderMock).toHaveBeenCalledExactlyOnceWith('de', [3, 1, 2])
  })

  it('refuses a reorder mismatch with 409', async () => {
    vi.spyOn(HelpDeskRepliesRepository.prototype, 'reorder').mockResolvedValue(
      false,
    )

    const response = await put({ language: 'de', ids: [3, 1] })

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.helpDeskReplyOrderMismatch,
    )
  })

  it('refuses ids that are no numbers', async () => {
    const reorderMock = vi.spyOn(HelpDeskRepliesRepository.prototype, 'reorder')

    expect((await put({ language: 'de', ids: ['a'] })).statusCode).toBe(400)
    expect(reorderMock).not.toHaveBeenCalled()
  })
})
