import { describe, expect, it } from 'vitest'
import setupFastify from '../../../tests/setup/setupFastify'
import Notifier from '../../services/notifications/Notifier'
import pluginLiveUpdates from './liveUpdates'
import pluginNotifications from './notifications'

describe('notifications plugin', () => {
  it('should decorate the notifier', async () => {
    const app = await setupFastify()
    await app.register(pluginLiveUpdates)
    await app.register(pluginNotifications)
    await app.ready()

    expect(app.notifier).toBeInstanceOf(Notifier)
  })
})
