import { describe, expect, it, vi } from 'vitest'
import HelpDeskRepliesRepository from '../../../db/repository/HelpDeskReplies'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import editRoute from './edit.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const put = async (id: number, payload: object) =>
  await injectAs(
    editRoute,
    {
      method: 'PUT',
      url: `/admin/help-desk-replies/${id.toString()}`,
      payload,
    },
    undefined,
    '/admin/help-desk-replies',
  )

describe('PUT /admin/help-desk-replies/:id', () => {
  it('needs helpDeskRepliesManage and keeps the audit', async () => {
    const routes = await routeConfigsOf(editRoute)

    expect(routes).toHaveLength(1)
    expect(routes[0]?.config).toEqual({
      name: 'helpDeskRepliesManage',
      isPermissionNeeded: true,
    })
  })

  it('changes title and text', async () => {
    const updateMock = vi
      .spyOn(HelpDeskRepliesRepository.prototype, 'update')
      .mockResolvedValue(true)

    const response = await put(4, { title: 'T', text: 'X' })

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledExactlyOnceWith(4, {
      title: 'T',
      text: 'X',
    })
  })

  it('answers 404 for an unknown answer', async () => {
    vi.spyOn(HelpDeskRepliesRepository.prototype, 'update').mockResolvedValue(
      false,
    )

    const response = await put(4, { title: 'T', text: 'X' })

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.notFound)
  })

  it('does not move the language', async () => {
    const updateMock = vi
      .spyOn(HelpDeskRepliesRepository.prototype, 'update')
      .mockResolvedValue(true)

    await put(4, { language: 'en', title: 'T', text: 'X' })

    expect(updateMock).toHaveBeenCalledExactlyOnceWith(4, {
      title: 'T',
      text: 'X',
    })
  })
})
