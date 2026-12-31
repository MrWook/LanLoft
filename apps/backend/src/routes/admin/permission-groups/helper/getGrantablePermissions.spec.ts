import { describe, expect, it } from 'vitest'
import pluginRoutes from '@fastify/routes'
import setupFastify from '../../../../../tests/setup/setupFastify'
import getGrantablePermissions from './getGrantablePermissions'

describe('getGrantablePermissions', () => {
  it('should list each route name that needs a permission once, sorted by name and with the area of its routes', async () => {
    const app = await setupFastify()
    await app.register(pluginRoutes)
    await app.register(
      async (timetable) => {
        timetable.put(
          '/:id',
          { config: { name: 'timetableEdit', isPermissionNeeded: true } },
          async () => 'ok',
        )
        timetable.post(
          '',
          { config: { name: 'timetableCreate', isPermissionNeeded: true } },
          async () => 'ok',
        )
        // everybody may call these, granting them changes nothing
        timetable.get(
          '',
          { config: { name: 'timetableList', isPermissionNeeded: false } },
          async () => 'ok',
        )
        timetable.get(
          '/:id',
          { config: { name: 'timetableDetails' } },
          async () => 'ok',
        )
        // only a super user passes, granting it changes nothing
        timetable.delete(
          '/:id',
          {
            config: {
              name: 'timetableWipe',
              isPermissionNeeded: true,
              isSuperOnly: true,
            },
          },
          async () => 'ok',
        )
      },
      // two words in a segment, like game-information
      { prefix: '/api/gaming/time-table' },
    )
    await app.register(
      async (files) => {
        // one permission for both routes
        files.post(
          '',
          { config: { name: 'filesUpload', isPermissionNeeded: true } },
          async () => 'ok',
        )
        files.put(
          '',
          { config: { name: 'filesUpload', isPermissionNeeded: true } },
          async () => 'ok',
        )
        // a route path of its own, which does not belong to the area
        files.post(
          '/image',
          { config: { name: 'filesImage', isPermissionNeeded: true } },
          async () => 'ok',
        )
      },
      { prefix: '/api/files' },
    )
    await app.ready()

    expect(getGrantablePermissions(app.routes)).toEqual([
      {
        name: 'filesImage',
        method: 'POST',
        url: '/api/files/image',
        area: 'files',
      },
      {
        name: 'filesUpload',
        method: 'POST',
        url: '/api/files',
        area: 'files',
      },
      {
        name: 'timetableCreate',
        method: 'POST',
        url: '/api/gaming/time-table',
        area: 'gamingTimeTable',
      },
      {
        name: 'timetableEdit',
        method: 'PUT',
        url: '/api/gaming/time-table/:id',
        area: 'gamingTimeTable',
      },
    ])
  })

  it('should list the permissions a route checks by name, in the area of that route', async () => {
    const app = await setupFastify()
    await app.register(pluginRoutes)
    await app.register(
      async (board) => {
        board.put(
          '/:id',
          {
            config: {
              name: 'boardEdit',
              isPermissionNeeded: true,
              checkedPermissions: ['boardModerate'],
            },
          },
          async () => 'ok',
        )
        board.delete(
          '/:id',
          {
            config: {
              name: 'boardDelete',
              isPermissionNeeded: true,
              // a route's own name stays with that route
              checkedPermissions: ['boardModerate', 'boardEdit'],
            },
          },
          async () => 'ok',
        )
        // a public route grants nothing it checks
        board.get(
          '',
          {
            config: {
              name: 'boardPublic',
              isPermissionNeeded: false,
              checkedPermissions: ['boardSecret'],
            },
          },
          async () => 'ok',
        )
      },
      { prefix: '/api/general/board' },
    )
    await app.ready()

    expect(getGrantablePermissions(app.routes)).toEqual([
      {
        name: 'boardDelete',
        method: 'DELETE',
        url: '/api/general/board/:id',
        area: 'generalBoard',
      },
      {
        name: 'boardEdit',
        method: 'PUT',
        url: '/api/general/board/:id',
        area: 'generalBoard',
      },
      {
        name: 'boardModerate',
        method: 'PUT',
        url: '/api/general/board/:id',
        area: 'generalBoard',
      },
    ])
  })
})
