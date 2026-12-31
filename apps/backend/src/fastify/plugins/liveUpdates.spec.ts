import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import setupFastify from '../../../tests/setup/setupFastify'
import LiveUpdatesService from '../../services/LiveUpdates'
import pluginLiveUpdates from './liveUpdates'

const setupApp = async () => {
  const app = await setupFastify()
  await app.register(pluginLiveUpdates)
  const publishMock = vi
    .spyOn(app.liveUpdates, 'publish')
    .mockReturnValue(undefined)
  return { app, publishMock }
}

describe('liveUpdates plugin', () => {
  it('should decorate the live updates service', async () => {
    const { app } = await setupApp()

    expect(app.liveUpdates).toBeInstanceOf(LiveUpdatesService)
  })

  it('should publish the topics of a route once it succeeded', async () => {
    const { app, publishMock } = await setupApp()
    app.post(
      '/timetable',
      {
        config: {
          name: 'timetableCreate',
          liveUpdateTopics: [
            LiveUpdateTopic.TIMETABLE,
            LiveUpdateTopic.PLAYING,
          ],
        },
      },
      async () => ({ id: 1 }),
    )

    const response = await app.inject({ method: 'POST', url: '/timetable' })

    expect(response.statusCode).toBe(200)
    expect(publishMock).toHaveBeenCalledExactlyOnceWith([
      LiveUpdateTopic.TIMETABLE,
      LiveUpdateTopic.PLAYING,
    ])
  })

  it('should not publish when the route failed', async () => {
    const { app, publishMock } = await setupApp()
    app.post(
      '/timetable',
      {
        config: {
          name: 'timetableCreate',
          liveUpdateTopics: [LiveUpdateTopic.TIMETABLE],
        },
      },
      async () => {
        throw app.customErrors.accessDenied()
      },
    )

    const response = await app.inject({ method: 'POST', url: '/timetable' })

    expect(response.statusCode).toBe(403)
    expect(publishMock).not.toHaveBeenCalled()
  })

  it('should not publish for a route without topics', async () => {
    const { app, publishMock } = await setupApp()
    app.get('/timetable', { config: { name: 'timetableList' } }, async () => [])

    await app.inject({ method: 'GET', url: '/timetable' })

    expect(publishMock).not.toHaveBeenCalled()
  })

  it('should not publish for an unknown route', async () => {
    const { app, publishMock } = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/unknown' })

    expect(response.statusCode).toBe(404)
    expect(publishMock).not.toHaveBeenCalled()
  })

  it('should drop the pending topics when the server closes', async () => {
    const { app } = await setupApp()
    const stopMock = vi.spyOn(app.liveUpdates, 'stop')

    await app.close()

    expect(stopMock).toHaveBeenCalledOnce()
  })
})
