import { describe, expect, it, vi } from 'vitest'
import HelpDeskRepliesRepository from '../../../db/repository/HelpDeskReplies'
import SettingsRepository from '../../../db/repository/Settings'
import setupFastify from '../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import listRoute from './list.route'
import type { ListHelpDeskRepliesPayload } from '@repo/shared/src/api/admin/helpDeskReplies/helpDeskReplies.schema'

const get = async (url: string) => {
  const app = await setupFastify()
  app.register(listRoute, { prefix: '/admin/help-desk-replies' })
  return await app.inject({ method: 'GET', url })
}

describe('GET /admin/help-desk-replies', () => {
  it('lets helpDeskClaim read and refuses its edit with 403', async () => {
    const routes = await routeConfigsOf(listRoute)

    expect(routes.map(({ method }) => method)).toContain('GET')
    for (const { config } of routes) {
      expect(config).toEqual({
        name: 'helpDeskClaim',
        isPermissionNeeded: true,
      })
    }
  })

  it("lists the party's language by default", async () => {
    vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue('de')
    const findMock = vi
      .spyOn(HelpDeskRepliesRepository.prototype, 'findByLanguage')
      .mockResolvedValue([
        { id: 1, language: 'de', title: 'T', text: 'X', position: 0 },
      ])

    const response = await get('/admin/help-desk-replies')

    expect(response.statusCode).toBe(200)
    expect(findMock).toHaveBeenCalledExactlyOnceWith('de')
    expect(response.json<ListHelpDeskRepliesPayload>()).toEqual({
      language: 'de',
      replies: [{ id: 1, language: 'de', title: 'T', text: 'X', position: 0 }],
    })
  })

  it('takes the language of the query', async () => {
    vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue('de')
    const findMock = vi
      .spyOn(HelpDeskRepliesRepository.prototype, 'findByLanguage')
      .mockResolvedValue([])

    const response = await get('/admin/help-desk-replies?language=en')

    expect(response.statusCode).toBe(200)
    expect(findMock).toHaveBeenCalledExactlyOnceWith('en')
  })

  it('falls back to English without a party language', async () => {
    vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue(null)
    const findMock = vi
      .spyOn(HelpDeskRepliesRepository.prototype, 'findByLanguage')
      .mockResolvedValue([])

    await get('/admin/help-desk-replies')

    expect(findMock).toHaveBeenCalledExactlyOnceWith('en')
  })
})
