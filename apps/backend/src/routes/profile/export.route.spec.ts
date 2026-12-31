import { beforeEach, describe, expect, it, vi } from 'vitest'
import setupFastify from '../../../tests/setup/setupFastify'
import exportUserData from '../../services/users/exportUserData'
import exportRoute from './export.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

vi.mock('../../services/users/exportUserData', () => ({ default: vi.fn() }))

const payload = {
  exportedAt: '2026-11-30T10:00:00.000Z',
  profile: {
    id: 5,
    username: 'user1',
    status: 'ACTIVE',
    isSuper: false,
    mustChangePassword: false,
    nickname: null,
    clanTag: null,
    steam: null,
    discord: null,
    battleNet: null,
    epic: null,
    paidAt: null,
    checkedInAt: null,
    isSimulated: false,
    quietHoursMode: 'default',
    quietHoursStart: null,
    quietHoursEnd: null,
    permissionGroupId: 2,
  },
  orders: [],
  balanceTransactions: [],
  foodRunShares: [],
  tournamentTeams: [],
  pollVotes: [],
  boardPosts: [],
  helpDeskTickets: [],
  gameSearches: [],
  seat: null,
  timetableReminders: [],
  tournamentReminders: [],
  dutyShifts: [],
  hostedFoodRuns: [],
  balanceCard: null,
  etiPlayerLinks: [],
  notificationMutes: [],
  gameFollows: [],
  homeLayout: { order: null, hiddenSections: [] },
  borrowedBoardPosts: [],
  feedback: [],
  chatMessages: [],
  chatMemberships: [],
  chatReactions: [],
  chatBlocks: [],
  dutyAvailabilities: [],
  dutyPreference: null,
  pushSubscriptions: [],
  targetedAnnouncements: [],
  auditEntries: [],
}

const setupApp = async () => {
  const app = await setupFastify()
  app.addHook('onRequest', async (request) => {
    request.user = {
      userId: 5,
      username: 'user1',
      permissionGroupId: 2,
      isSuper: false,
      exp: new Date(),
    }
  })
  app.register(exportRoute)
  await app.ready()
  return app
}

describe('GET /profile/export', () => {
  beforeEach(() => {
    vi.mocked(exportUserData).mockReset()
  })

  it('should answer the export as a download', async () => {
    const exportMock = vi.mocked(exportUserData).mockResolvedValue(payload)
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/export' })

    expect(response.statusCode).toBe(200)
    expect(response.headers['content-disposition']).toBe(
      'attachment; filename="lanloft-data.json"',
    )
    expect(exportMock).toHaveBeenCalledWith(expect.anything(), 5)
    expect(response.json()).toEqual(payload)
  })

  it('should fail for a user that is gone', async () => {
    vi.mocked(exportUserData).mockResolvedValue(null)
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/export' })

    expect(response.json<ErrorBody>().code).toBe('userNotFound')
  })
})
