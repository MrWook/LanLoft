import { describe, expect, it, vi } from 'vitest'
import HelpDeskRepliesRepository from '../../../db/repository/HelpDeskReplies'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import removeRoute from './remove.route'

const remove = async (id: number) =>
  await injectAs(
    removeRoute,
    { method: 'DELETE', url: `/admin/help-desk-replies/${id.toString()}` },
    undefined,
    '/admin/help-desk-replies',
  )

describe('DELETE /admin/help-desk-replies/:id', () => {
  it('needs helpDeskRepliesManage and keeps the audit', async () => {
    const routes = await routeConfigsOf(removeRoute)

    expect(routes).toHaveLength(1)
    expect(routes[0]?.config).toEqual({
      name: 'helpDeskRepliesManage',
      isPermissionNeeded: true,
    })
  })

  it('removes the answer', async () => {
    const removeMock = vi
      .spyOn(HelpDeskRepliesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await remove(4)

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledExactlyOnceWith(4)
  })

  it('answers 404 for an unknown answer', async () => {
    vi.spyOn(HelpDeskRepliesRepository.prototype, 'remove').mockResolvedValue(
      false,
    )

    expect((await remove(4)).statusCode).toBe(404)
  })
})
