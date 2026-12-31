import { describe, expect, it } from 'vitest'
import pluginRoutes from '@fastify/routes'
import setupFastify from '../../../../tests/setup/setupFastify'
import buildFlatRoutesConfig from './buildFlatRoutesConfig'

describe('buildFlatRoutesConfig', () => {
  it('should list every named route once with its permission flag and the permissions that also grant it', async () => {
    const app = await setupFastify()
    await app.register(pluginRoutes)
    await app.register(
      async (api) => {
        // GET routes also get an implicit HEAD route, which must not be listed
        api.get('/rules', { config: { name: 'rulesList' } }, async () => 'ok')
        api.post(
          '/rules',
          {
            config: {
              name: 'rulesCreate',
              isPermissionNeeded: true,
              alsoGrantedBy: ['rulesManage'],
            },
          },
          async () => 'ok',
        )
        api.delete(
          '/rules/:id',
          { config: { name: 'rulesDelete', isPermissionNeeded: false } },
          async () => 'ok',
        )
        // unnamed routes are not part of the permission system
        api.get('/health', async () => 'ok')
      },
      { prefix: '/api' },
    )
    await app.ready()

    expect(buildFlatRoutesConfig(app.routes)).toEqual([
      {
        name: 'rulesList',
        method: 'GET',
        isPermissionNeeded: false,
        alsoGrantedBy: [],
        url: '/api/rules',
      },
      {
        name: 'rulesCreate',
        method: 'POST',
        isPermissionNeeded: true,
        alsoGrantedBy: ['rulesManage'],
        url: '/api/rules',
      },
      {
        name: 'rulesDelete',
        method: 'DELETE',
        isPermissionNeeded: false,
        alsoGrantedBy: [],
        url: '/api/rules/:id',
      },
    ])
  })
})
