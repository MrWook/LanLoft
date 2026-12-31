import { describe, expect, it, vi } from 'vitest'
import TimetableRepository from '../../../db/repository/Timetable'
import TimetableRemindersRepository from '../../../db/repository/TimetableReminders'
import setupFastify from '../../../../tests/setup/setupFastify'
import remindRoute from './remind.route'

// Stands in for the jwtVerify of the authentication hook, which sets request.user
const setupApp = async ({ isLoggedIn = true } = {}) => {
  const app = await setupFastify()
  app.addHook('onRequest', async (request) => {
    request.user = isLoggedIn
      ? {
          userId: 5,
          username: 'user1',
          permissionGroupId: 2,
          isSuper: false,
          exp: new Date(),
        }
      : null
  })
  app.register(remindRoute, { prefix: '/timetable' })
  await app.ready()
  return app
}

const entry = {
  id: 4,
  title: 'Opening',
  details: '',
  start: new Date(),
  end: new Date(),
  updatedAt: new Date(),
}

describe('PUT /gaming/timetable/:id/remind', () => {
  it('should turn the reminder on and off for the caller', async () => {
    vi.spyOn(TimetableRepository.prototype, 'findById').mockResolvedValue(entry)
    const setMock = vi
      .spyOn(TimetableRemindersRepository.prototype, 'set')
      .mockResolvedValue(true)
    const app = await setupApp()

    const on = await app.inject({
      method: 'PUT',
      url: '/timetable/4/remind',
      payload: { remind: true },
    })
    const off = await app.inject({
      method: 'PUT',
      url: '/timetable/4/remind',
      payload: { remind: false },
    })

    expect(on.statusCode).toBe(200)
    expect(off.statusCode).toBe(200)
    expect(setMock).toHaveBeenNthCalledWith(1, 4, 5, true)
    expect(setMock).toHaveBeenNthCalledWith(2, 4, 5, false)
  })

  it('should answer 404 for an unknown entry', async () => {
    vi.spyOn(TimetableRepository.prototype, 'findById').mockResolvedValue(null)
    const setMock = vi.spyOn(TimetableRemindersRepository.prototype, 'set')
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/timetable/99/remind',
      payload: { remind: true },
    })

    expect(response.statusCode).toBe(404)
    expect(setMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an entry deleted after it was read', async () => {
    vi.spyOn(TimetableRepository.prototype, 'findById').mockResolvedValue(entry)
    vi.spyOn(TimetableRemindersRepository.prototype, 'set').mockResolvedValue(
      false,
    )
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/timetable/4/remind',
      payload: { remind: true },
    })

    expect(response.statusCode).toBe(404)
  })

  it('should answer 401 without a login', async () => {
    const setMock = vi.spyOn(TimetableRemindersRepository.prototype, 'set')
    const app = await setupApp({ isLoggedIn: false })

    const response = await app.inject({
      method: 'PUT',
      url: '/timetable/4/remind',
      payload: { remind: true },
    })

    expect(response.statusCode).toBe(401)
    expect(setMock).not.toHaveBeenCalled()
  })

  it('should reject a body without remind', async () => {
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/timetable/4/remind',
      payload: {},
    })

    expect(response.statusCode).toBe(400)
  })
})
