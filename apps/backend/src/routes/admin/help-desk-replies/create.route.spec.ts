import { describe, expect, it, vi } from 'vitest'
import HelpDeskRepliesRepository from '../../../db/repository/HelpDeskReplies'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import createRoute from './create.route'

describe('POST /admin/help-desk-replies', () => {
  it('creates, edits and removes with an audit entry: needs helpDeskRepliesManage and keeps the audit', async () => {
    const routes = await routeConfigsOf(createRoute)

    expect(routes).toHaveLength(1)
    expect(routes[0]?.config).toEqual({
      name: 'helpDeskRepliesManage',
      isPermissionNeeded: true,
    })
    expect(routes[0]?.config).not.toMatchObject({ audit: false })
  })

  it('creates a saved answer', async () => {
    const createMock = vi
      .spyOn(HelpDeskRepliesRepository.prototype, 'create')
      .mockResolvedValue({
        id: 4,
        language: 'de',
        title: 'T',
        text: 'X',
        position: 3,
      })

    const response = await injectAs(
      createRoute,
      {
        method: 'POST',
        url: '/admin/help-desk-replies',
        payload: { language: 'de', title: 'T', text: 'X' },
      },
      undefined,
      '/admin/help-desk-replies',
    )

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledExactlyOnceWith({
      language: 'de',
      title: 'T',
      text: 'X',
    })
    expect(response.json()).toEqual({
      id: 4,
      language: 'de',
      title: 'T',
      text: 'X',
      position: 3,
    })
  })

  it.each([
    { language: 'de', title: '', text: 'X' },
    { language: 'de', title: 'T', text: '' },
    { language: 'de', title: 'T'.repeat(65), text: 'X' },
    { language: 'de', title: 'T', text: 'X'.repeat(1001) },
    { language: 'fr', title: 'T', text: 'X' },
  ])('refuses %j', async (payload) => {
    const createMock = vi.spyOn(HelpDeskRepliesRepository.prototype, 'create')

    const response = await injectAs(
      createRoute,
      { method: 'POST', url: '/admin/help-desk-replies', payload },
      undefined,
      '/admin/help-desk-replies',
    )

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})
