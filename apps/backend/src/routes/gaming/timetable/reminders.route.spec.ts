import { describe, expect, it, vi } from 'vitest'
import TimetableRemindersRepository from '../../../db/repository/TimetableReminders'
import TournamentRemindersRepository from '../../../db/repository/TournamentReminders'
import setupFastify from '../../../../tests/setup/setupFastify'
import remindersRoute from './reminders.route'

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
  app.register(remindersRoute, { prefix: '/timetable' })
  await app.ready()
  return app
}

describe('GET /gaming/timetable/reminders', () => {
  it('should list the entries the caller wants a reminder for', async () => {
    const findMock = vi
      .spyOn(TimetableRemindersRepository.prototype, 'findForUser')
      .mockResolvedValue([3, 8])
    vi.spyOn(
      TournamentRemindersRepository.prototype,
      'findForUser',
    ).mockResolvedValue([])
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/timetable/reminders',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ timetableIds: [3, 8], tournamentIds: [] })
    expect(findMock).toHaveBeenCalledWith(5)
  })

  it('returns the tournament ids', async () => {
    vi.spyOn(
      TimetableRemindersRepository.prototype,
      'findForUser',
    ).mockResolvedValue([])
    const findMock = vi
      .spyOn(TournamentRemindersRepository.prototype, 'findForUser')
      .mockResolvedValue([4, 6])
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/timetable/reminders',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ timetableIds: [], tournamentIds: [4, 6] })
    expect(findMock).toHaveBeenCalledWith(5)
  })

  it('should answer 401 without a login', async () => {
    const app = await setupApp({ isLoggedIn: false })

    const response = await app.inject({
      method: 'GET',
      url: '/timetable/reminders',
    })

    expect(response.statusCode).toBe(401)
  })
})
