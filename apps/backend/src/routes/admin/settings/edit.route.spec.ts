import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import { HOME_SECTIONS } from '@repo/shared/src/api/admin/settings/settingsTypes'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { PARTY_NAME_MAX_LENGTH } from '@repo/shared/src/api/admin/parties/archiveParty.schema'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import { ChatConversationKind } from '@repo/shared/src/api/general/chat/chat.schema'
import ChatConversationsRepository from '../../../db/repository/chat/ChatConversations'
import { conversationRow } from '../../../../tests/chat/chatRoutes'
import SettingsRepository from '../../../db/repository/Settings'
import MenuRepository from '../../../db/repository/Menu'
import ScreenPanelsRepository from '../../../db/repository/ScreenPanels'
import setupFastify from '../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import type GamedigGameServerPoll from '../../../helper/GamedigGameServerPoll'
import type ShopReopener from '../../../helper/ShopReopener'
import DownloadAgentState from '../../../helper/DownloadAgentState'
import editSettingsRoute from './edit.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

// The writes run on the transaction the route opens, so the repositories mocked below are built on this one
const tx = {} as MySql2Database
const transaction = vi.fn(async (run: (tx: MySql2Database) => Promise<void>) =>
  run(tx),
)

// mockReset drops a module-level implementation before each test, so every app gets a fresh one
let agentTokenChanged = vi.fn()
let rearm = vi.fn()
let downloadAgent = new DownloadAgentState()

// the shared poll of createServer, which the route only tells of another token
const setupApp = async () => {
  agentTokenChanged = vi.fn().mockResolvedValue(undefined)
  rearm = vi.fn().mockResolvedValue(undefined)
  downloadAgent = new DownloadAgentState()
  downloadAgent.receive({
    roles: ['downloads'],
    publicUrl: 'http://10.0.0.5:8080',
    downloads: [],
    looseFiles: [],
    freeBytes: 1,
  })
  const app = await setupFastify({
    db: { transaction } as unknown as MySql2Database,
  })
  app.decorate('gameServerPoll', {
    agentTokenChanged,
  } as unknown as GamedigGameServerPoll)
  app.decorate('shopReopener', { rearm } as unknown as ShopReopener)
  app.decorate('downloadAgent', downloadAgent)
  app.register(editSettingsRoute, { prefix: '/edit' })
  return app
}

const edit = async (settings: Record<string, unknown>, menu: number[] = []) => {
  const app = await setupApp()
  return app.inject({
    method: 'PUT',
    url: '/edit',
    payload: { settings, menu },
  })
}

describe('PUT /admin/settings/edit', () => {
  // The save locks the name setting before any write, which the empty transaction above can't run
  beforeEach(() => {
    vi.spyOn(SettingsRepository.prototype, 'lock').mockResolvedValue(undefined)
  })

  it('should need a permission and publish the settings topic', async () => {
    expect(await routeConfigsOf(editSettingsRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'settingsEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.SETTINGS],
        },
      },
    ])
  })

  it('should update settings and menu successfully', async () => {
    const updateSettingMock = vi
      .spyOn(SettingsRepository.prototype, 'update')
      .mockResolvedValue(undefined)
    vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([
      { id: 1, titleKey: 'home', isActive: false },
    ])
    const activateMenuMock = vi
      .spyOn(MenuRepository.prototype, 'activateEntry')
      .mockResolvedValue(undefined)

    const app = await setupApp()
    const response = await app.inject({
      method: 'PUT',
      url: '/edit',
      payload: {
        settings: { name: 'New Name' },
        menu: [1],
      },
    })

    expect(response.statusCode).toBe(200)
    expect(updateSettingMock).toHaveBeenCalledWith('name', 'New Name')
    expect(activateMenuMock).toHaveBeenCalledWith(1)
  })

  it('should deactivate every menu entry that is not sent', async () => {
    vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([
      { id: 1, titleKey: 'general', isActive: true },
      { id: 2, titleKey: 'rules', isActive: true },
      { id: 3, titleKey: 'gaming', isActive: false },
    ])
    const activateMenuMock = vi
      .spyOn(MenuRepository.prototype, 'activateEntry')
      .mockResolvedValue(undefined)
    const deactivateMenuMock = vi
      .spyOn(MenuRepository.prototype, 'deactivateEntry')
      .mockResolvedValue(undefined)
    const updateSettingMock = vi.spyOn(SettingsRepository.prototype, 'update')

    const app = await setupApp()
    const response = await app.inject({
      method: 'PUT',
      url: '/edit',
      payload: { settings: {}, menu: [3] },
    })

    expect(response.statusCode).toBe(200)
    expect(activateMenuMock).toHaveBeenCalledExactlyOnceWith(3)
    expect(deactivateMenuMock).toHaveBeenCalledTimes(2)
    expect(deactivateMenuMock).toHaveBeenCalledWith(1)
    expect(deactivateMenuMock).toHaveBeenCalledWith(2)
    expect(updateSettingMock).not.toHaveBeenCalled()
  })

  it('should keep the settings page and its section active when the body leaves them out', async () => {
    vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([
      { id: 1, titleKey: 'general', isActive: true },
      { id: 21, titleKey: 'settings', isActive: true },
      { id: 41, titleKey: 'system', isActive: true },
    ])
    const activateMenuMock = vi
      .spyOn(MenuRepository.prototype, 'activateEntry')
      .mockResolvedValue(undefined)
    const deactivateMenuMock = vi
      .spyOn(MenuRepository.prototype, 'deactivateEntry')
      .mockResolvedValue(undefined)

    const response = await edit({}, [])

    expect(response.statusCode).toBe(200)
    expect(activateMenuMock).toHaveBeenCalledTimes(2)
    expect(activateMenuMock).toHaveBeenCalledWith(21)
    expect(activateMenuMock).toHaveBeenCalledWith(41)
    expect(deactivateMenuMock).toHaveBeenCalledExactlyOnceWith(1)
  })

  it.each(['Europe/Berlin', 'America/New_York', 'UTC'])(
    'should save the time zone %s',
    async (timeZone) => {
      const updateSettingMock = vi
        .spyOn(SettingsRepository.prototype, 'update')
        .mockResolvedValue(undefined)
      vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([])

      const app = await setupApp()
      const response = await app.inject({
        method: 'PUT',
        url: '/edit',
        payload: { settings: { timeZone }, menu: [] },
      })

      expect(response.statusCode).toBe(200)
      expect(updateSettingMock).toHaveBeenCalledExactlyOnceWith(
        'timeZone',
        timeZone,
      )
    },
  )

  it.each([
    'short',
    ` ${'x'.repeat(43)}`,
    `${'x'.repeat(20)} ${'x'.repeat(20)}`,
    'ä'.repeat(43),
  ])('should refuse the poll agent token "%s"', async (token) => {
    const updateSettingMock = vi.spyOn(SettingsRepository.prototype, 'update')

    const response = await edit({ gameServerPollAgentToken: token })

    expect(response.statusCode).toBe(400)
    expect(updateSettingMock).not.toHaveBeenCalled()
    expect(agentTokenChanged).not.toHaveBeenCalled()
  })

  it.each([
    ['', 'x'.repeat(43)],
    ['x'.repeat(43), ''],
    ['x'.repeat(43), 'y'.repeat(43)],
  ])(
    'should save the poll agent token "%s" over "%s"',
    async (token, storedToken) => {
      vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue(
        storedToken,
      )
      const updateSettingMock = vi
        .spyOn(SettingsRepository.prototype, 'update')
        .mockResolvedValue(undefined)
      vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([])

      const response = await edit({ gameServerPollAgentToken: token })

      expect(response.statusCode).toBe(200)
      expect(updateSettingMock).toHaveBeenCalledExactlyOnceWith(
        'gameServerPollAgentToken',
        token,
      )
      // the poll switches between its own polling and the agent's reports at once, not on its next tick
      expect(agentTokenChanged).toHaveBeenCalledOnce()
      // the downloads report of the old agent is forgotten with its token
      expect(downloadAgent.publicUrl).toBeNull()
    },
  )

  // the settings page sends the token with every save
  it.each(['', 'x'.repeat(43)])(
    'should not tell the poll of the token "%s" it already has',
    async (token) => {
      vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue(
        token,
      )
      vi.spyOn(SettingsRepository.prototype, 'update').mockResolvedValue(
        undefined,
      )
      vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([])

      const response = await edit({ gameServerPollAgentToken: token })

      expect(response.statusCode).toBe(200)
      expect(agentTokenChanged).not.toHaveBeenCalled()
      expect(downloadAgent.publicUrl).toBe('http://10.0.0.5:8080')
    },
  )

  it('should take a token that was never stored as an empty one', async () => {
    vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue(null)
    vi.spyOn(SettingsRepository.prototype, 'update').mockResolvedValue(
      undefined,
    )
    vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([])

    const response = await edit({ gameServerPollAgentToken: '' })

    expect(response.statusCode).toBe(200)
    expect(agentTokenChanged).not.toHaveBeenCalled()
  })

  it('should not ask the poll to run when the token is not saved', async () => {
    vi.spyOn(SettingsRepository.prototype, 'update').mockResolvedValue(
      undefined,
    )
    vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([])

    const response = await edit({ language: 'en' })

    expect(response.statusCode).toBe(200)
    expect(agentTokenChanged).not.toHaveBeenCalled()
  })

  it.each([{ shopOpeningHours: '10:00-12:00' }, { timeZone: 'Europe/Berlin' }])(
    'should rearm the shop reopener when %o is saved',
    async (settings) => {
      vi.spyOn(SettingsRepository.prototype, 'update').mockResolvedValue(
        undefined,
      )
      vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([])

      const response = await edit(settings)

      expect(response.statusCode).toBe(200)
      expect(rearm).toHaveBeenCalledOnce()
    },
  )

  it('should not rearm the shop reopener when the hours and the time zone are not sent', async () => {
    vi.spyOn(SettingsRepository.prototype, 'update').mockResolvedValue(
      undefined,
    )
    vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([])

    await edit({ language: 'en' })

    expect(rearm).not.toHaveBeenCalled()
  })

  it.each(['Europe/Atlantis', 'CET+1', ''])(
    'should save nothing with the unknown time zone "%s"',
    async (timeZone) => {
      const updateSettingMock = vi.spyOn(SettingsRepository.prototype, 'update')
      const findMenuMock = vi.spyOn(MenuRepository.prototype, 'findAll')

      const app = await setupApp()
      const response = await app.inject({
        method: 'PUT',
        url: '/edit',
        payload: { settings: { name: 'LanLoft', timeZone }, menu: [1] },
      })

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(
        ErrorCodes.settingsTimeZoneInvalid,
      )
      expect(updateSettingMock).not.toHaveBeenCalled()
      expect(findMenuMock).not.toHaveBeenCalled()
    },
  )

  it.each([
    { night: { quietHoursStart: '01:00', quietHoursEnd: '' }, stored: '' },
    { night: { quietHoursStart: '', quietHoursEnd: '09:00' }, stored: '' },
    { night: { quietHoursStart: '01:00' }, stored: '' },
    { night: { quietHoursEnd: '09:00' }, stored: '' },
    { night: { quietHoursStart: '' }, stored: '09:00' },
  ])(
    'should save nothing with half a night $night',
    async ({ night, stored }) => {
      // the stored time is the half the body leaves out
      vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue(
        stored,
      )
      const updateSettingMock = vi.spyOn(SettingsRepository.prototype, 'update')
      const findMenuMock = vi.spyOn(MenuRepository.prototype, 'findAll')

      const app = await setupApp()
      const response = await app.inject({
        method: 'PUT',
        url: '/edit',
        payload: { settings: { name: 'LanLoft', ...night }, menu: [1] },
      })

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(
        ErrorCodes.settingsQuietHoursInvalid,
      )
      expect(updateSettingMock).not.toHaveBeenCalled()
      expect(findMenuMock).not.toHaveBeenCalled()
    },
  )

  it.each([
    { quietHoursStart: '01:00', quietHoursEnd: '09:00' },
    { quietHoursStart: '', quietHoursEnd: '' },
    { quietHoursStart: '23:00' },
  ])('should save a whole night %j', async (night) => {
    // the stored end completes a start sent alone
    vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue(
      '09:00',
    )
    const updateSettingMock = vi
      .spyOn(SettingsRepository.prototype, 'update')
      .mockResolvedValue(undefined)
    vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([])

    const response = await edit({ name: 'LanLoft', ...night })

    expect(response.statusCode).toBe(200)
    expect(updateSettingMock).toHaveBeenCalled()
  })

  it('should save every home section once in another order', async () => {
    const updateSettingMock = vi
      .spyOn(SettingsRepository.prototype, 'update')
      .mockResolvedValue(undefined)
    vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([])
    const homeSections = [...HOME_SECTIONS].reverse().join(',')

    const response = await edit({ name: 'LanLoft', homeSections })

    expect(response.statusCode).toBe(200)
    expect(updateSettingMock).toHaveBeenCalledWith('homeSections', homeSections)
  })

  it.each([
    ['nine sections', HOME_SECTIONS.slice(1).join(',')],
    [
      'one section twice',
      [...HOME_SECTIONS.slice(1), HOME_SECTIONS[1]].join(','),
    ],
  ])('should save nothing with %s', async (_name, homeSections) => {
    const updateSettingMock = vi.spyOn(SettingsRepository.prototype, 'update')

    const response = await edit({ name: 'LanLoft', homeSections })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.settingsHomeSectionsInvalid,
    )
    expect(updateSettingMock).not.toHaveBeenCalled()
  })

  describe('the announcement room', () => {
    const room = (id: number, isReadOnly: boolean) => ({
      ...conversationRow(ChatConversationKind.ROOM, id),
      isReadOnly,
    })

    it.each([
      ['a room that is not read-only', '3'],
      ['a room that does not exist', '8'],
    ])('should refuse %s', async (_name, announcementsChatRoomId) => {
      vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue('4')
      vi.spyOn(
        ChatConversationsRepository.prototype,
        'findRooms',
      ).mockResolvedValue([room(3, false), room(4, true)])
      const updateSettingMock = vi.spyOn(SettingsRepository.prototype, 'update')

      const response = await edit({ announcementsChatRoomId })

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(
        ErrorCodes.settingsAnnouncementsRoomInvalid,
      )
      expect(updateSettingMock).not.toHaveBeenCalled()
    })

    it('should save an invalid room that is the stored one', async () => {
      vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue('3')
      const findRoomsMock = vi.spyOn(
        ChatConversationsRepository.prototype,
        'findRooms',
      )
      const updateSettingMock = vi
        .spyOn(SettingsRepository.prototype, 'update')
        .mockResolvedValue(undefined)
      vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([])

      const response = await edit({ announcementsChatRoomId: '3' })

      expect(response.statusCode).toBe(200)
      expect(findRoomsMock).not.toHaveBeenCalled()
      expect(updateSettingMock).toHaveBeenCalledWith(
        'announcementsChatRoomId',
        '3',
      )
    })

    it('should accept a read-only room', async () => {
      vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue('')
      vi.spyOn(
        ChatConversationsRepository.prototype,
        'findRooms',
      ).mockResolvedValue([room(3, false), room(4, true)])
      const updateSettingMock = vi
        .spyOn(SettingsRepository.prototype, 'update')
        .mockResolvedValue(undefined)
      vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([])

      const response = await edit({ announcementsChatRoomId: '4' })

      expect(response.statusCode).toBe(200)
      expect(updateSettingMock).toHaveBeenCalledWith(
        'announcementsChatRoomId',
        '4',
      )
    })

    it('should accept empty without looking at the rooms', async () => {
      const findRoomsMock = vi.spyOn(
        ChatConversationsRepository.prototype,
        'findRooms',
      )
      const updateSettingMock = vi
        .spyOn(SettingsRepository.prototype, 'update')
        .mockResolvedValue(undefined)
      vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([])

      const response = await edit({ announcementsChatRoomId: '' })

      expect(response.statusCode).toBe(200)
      expect(findRoomsMock).not.toHaveBeenCalled()
      expect(updateSettingMock).toHaveBeenCalledWith(
        'announcementsChatRoomId',
        '',
      )
    })

    it('should refuse an id that is no number', async () => {
      const response = await edit({ announcementsChatRoomId: 'abc' })

      expect(response.statusCode).toBe(400)
    })
  })

  it.each([
    { settings: { lanPartyStart: '2026-11-23', lanPartyEnd: '2026-11-22' } },
    {
      settings: {
        lanPartyStart: '2026-11-23T00:00:00.000Z',
        lanPartyEnd: '2026-11-22T00:00:00.000Z',
      },
    },
    { settings: { lanPartyStart: '2026-11-23' }, stored: '2026-11-22' },
    {
      settings: { lanPartyEnd: '2026-11-19' },
      stored: '2026-11-20T00:00:00.000Z',
    },
  ])(
    'should save nothing with a party that starts after it ends $settings',
    async ({ settings, stored }) => {
      vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue(
        stored ?? null,
      )
      const updateSettingMock = vi.spyOn(SettingsRepository.prototype, 'update')

      const response = await edit({ name: 'LanLoft', ...settings }, [1])

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(
        ErrorCodes.settingsPartyDatesInvalid,
      )
      expect(updateSettingMock).not.toHaveBeenCalled()
      expect(transaction).not.toHaveBeenCalled()
    },
  )

  it.each([
    { settings: { lanPartyStart: '2026-11-22', lanPartyEnd: '2026-11-22' } },
    { settings: { lanPartyStart: '2026-11-21' }, stored: '2026-11-22' },
    { settings: { lanPartyEnd: '2026-11-22' }, stored: '' },
  ])(
    'should save a party that ends on or after its start $settings',
    async ({ settings, stored }) => {
      vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue(
        stored ?? null,
      )
      vi.spyOn(SettingsRepository.prototype, 'update').mockResolvedValue(
        undefined,
      )
      vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([])

      const response = await edit(settings)

      expect(response.statusCode).toBe(200)
    },
  )

  it('should run every write in one transaction', async () => {
    const updateSettingMock = vi
      .spyOn(SettingsRepository.prototype, 'update')
      .mockResolvedValue(undefined)
    const findMenuMock = vi
      .spyOn(MenuRepository.prototype, 'findAll')
      .mockResolvedValue([{ id: 1, titleKey: 'home', isActive: false }])
    const activateMenuMock = vi
      .spyOn(MenuRepository.prototype, 'activateEntry')
      .mockResolvedValue(undefined)

    const response = await edit({ name: 'LanLoft', language: 'en' }, [1])

    expect(response.statusCode).toBe(200)
    expect(transaction).toHaveBeenCalledTimes(1)
    for (const mock of [updateSettingMock, findMenuMock, activateMenuMock]) {
      for (const repository of mock.mock.contexts) {
        expect((repository as { db: MySql2Database }).db).toBe(tx)
      }
    }
  })

  it('should answer 500 and leave the rest to the rollback when a write fails', async () => {
    vi.spyOn(SettingsRepository.prototype, 'update').mockResolvedValue(
      undefined,
    )
    vi.spyOn(MenuRepository.prototype, 'findAll').mockRejectedValue(
      new Error('Database error'),
    )

    const response = await edit({ name: 'LanLoft' }, [1])

    expect(response.statusCode).toBe(500)
    await expect(transaction.mock.results[0].value).rejects.toThrow(
      'Database error',
    )
  })

  it('should save every known setting as text', async () => {
    const updateSettingMock = vi
      .spyOn(SettingsRepository.prototype, 'update')
      .mockResolvedValue(undefined)
    vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([])

    const response = await edit({
      lanPartyStart: '2026-11-20T00:00:00.000Z',
      lanPartyEnd: '2026-11-22',
      language: 'de',
      name: 'LanLoft',
      livestreamUrl: 'http://stream.lan/live/lanloft.flv',
      timeZone: 'Europe/Berlin',
      selfRegistration: 'true',
      selfRegistrationApproval: 'false',
      screenPanels: 'nowNext,livestream,duty,qrCode',
      screenInterval: '20',
      screenQrCorner: 'true',
    })

    expect(response.statusCode).toBe(200)
    expect(Object.fromEntries(updateSettingMock.mock.calls)).toEqual({
      lanPartyStart: '2026-11-20T00:00:00.000Z',
      lanPartyEnd: '2026-11-22',
      language: 'de',
      name: 'LanLoft',
      livestreamUrl: 'http://stream.lan/live/lanloft.flv',
      timeZone: 'Europe/Berlin',
      selfRegistration: 'true',
      selfRegistrationApproval: 'false',
      screenPanels: 'nowNext,livestream,duty,qrCode',
      screenInterval: '20',
      screenQrCorner: 'true',
    })
  })

  it('should keep a screenPanels setting without qrCode', async () => {
    const updateSettingMock = vi
      .spyOn(SettingsRepository.prototype, 'update')
      .mockResolvedValue(undefined)
    vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([])

    const response = await edit({ screenPanels: 'nowNext,tournaments' })

    expect(response.statusCode).toBe(200)
    expect(updateSettingMock).toHaveBeenCalledExactlyOnceWith(
      'screenPanels',
      'nowNext,tournaments',
    )
  })

  it('accepts an existing custom id', async () => {
    const lockMock = vi
      .spyOn(SettingsRepository.prototype, 'lock')
      .mockResolvedValue(undefined)
    const existingIdsMock = vi
      .spyOn(ScreenPanelsRepository.prototype, 'existingIds')
      .mockResolvedValue([3, 7])
    const updateSettingMock = vi
      .spyOn(SettingsRepository.prototype, 'update')
      .mockResolvedValue(undefined)
    vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([])

    const response = await edit({
      screenPanels: 'custom:3,nowNext,custom:007',
    })

    expect(response.statusCode).toBe(200)
    // the id is read as a number, so a leading zero names the same panel
    expect(existingIdsMock).toHaveBeenCalledExactlyOnceWith([3, 7])
    // under the lock a panel's delete takes before it drops its entry, so neither misses the other
    expect(lockMock.mock.calls).toEqual([['name'], ['screenPanels']])
    expect(lockMock.mock.invocationCallOrder[1]).toBeLessThan(
      existingIdsMock.mock.invocationCallOrder[0],
    )
    expect(updateSettingMock).toHaveBeenCalledExactlyOnceWith(
      'screenPanels',
      'custom:3,nowNext,custom:007',
    )
  })

  it('looks up no panel for a setting of fixed panels only', async () => {
    const lockMock = vi.spyOn(SettingsRepository.prototype, 'lock')
    const existingIdsMock = vi.spyOn(
      ScreenPanelsRepository.prototype,
      'existingIds',
    )
    vi.spyOn(SettingsRepository.prototype, 'update').mockResolvedValue(
      undefined,
    )
    vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([])

    const response = await edit({ screenPanels: 'nowNext,tournaments' })

    expect(response.statusCode).toBe(200)
    expect(existingIdsMock).not.toHaveBeenCalled()
    // only the name setting the save takes first, never the one of the panels
    expect(lockMock).toHaveBeenCalledExactlyOnceWith('name')
  })

  it.each([
    ['a custom id that does not exist', 'nowNext,custom:3,custom:8'],
    ['the id 0', 'custom:0,nowNext'],
  ])('refuses %s', async (_name, screenPanels) => {
    vi.spyOn(SettingsRepository.prototype, 'lock').mockResolvedValue(undefined)
    vi.spyOn(ScreenPanelsRepository.prototype, 'existingIds').mockResolvedValue(
      [3],
    )
    const updateSettingMock = vi.spyOn(SettingsRepository.prototype, 'update')

    const response = await edit({ screenPanels })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.screenPanelUnknownInSetting,
    )
    // the check runs in the save's transaction, which writes nothing once it fails
    expect(updateSettingMock).not.toHaveBeenCalled()
  })

  it.each(['', 'https://stream.lan/live.flv', 'wss://stream.lan/live.flv'])(
    'should save the livestream address "%s"',
    async (livestreamUrl) => {
      const updateSettingMock = vi
        .spyOn(SettingsRepository.prototype, 'update')
        .mockResolvedValue(undefined)
      vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([])

      const response = await edit({ livestreamUrl })

      expect(response.statusCode).toBe(200)
      expect(updateSettingMock).toHaveBeenCalledExactlyOnceWith(
        'livestreamUrl',
        livestreamUrl,
      )
    },
  )

  it.each([
    { setting: 'site_name', value: 'LanLoft' },
    { setting: 'livestreamUrl', value: 'javascript:alert(1)' },
    { setting: 'livestreamUrl', value: 'data:text/html,<script></script>' },
    { setting: 'livestreamUrl', value: 'stream.lan/live.flv' },
    { setting: 'lanPartyStart', value: '21.11.2026' },
    { setting: 'lanPartyEnd', value: '2026-13-01' },
    { setting: 'language', value: 'fr' },
    { setting: 'name', value: '' },
    { setting: 'selfRegistration', value: 'yes' },
    { setting: 'selfRegistrationApproval', value: '' },
    { setting: 'screenPanels', value: 'nowNext,clock' },
    { setting: 'screenPanels', value: '' },
    { setting: 'screenQrCorner', value: 'yes' },
    { setting: 'screenInterval', value: '4' },
    { setting: 'screenInterval', value: '301' },
    { setting: 'screenInterval', value: 'often' },
    { setting: 'helpDeskReminderMinutes', value: '121' },
    { setting: 'helpDeskReminderMinutes', value: '-1' },
    { setting: 'dutyReminderMinutes', value: '241' },
    { setting: 'dutyReminderMinutes', value: '-1' },
    { setting: 'shopOpeningHours', value: '10:00-25:00' },
    { setting: 'shopOpeningHours', value: '10:00-10:00' },
    { setting: 'shopOpeningHours', value: '10:00' },
    // the counter route owns the switch and the reopening, not the settings page
    { setting: 'shopClosed', value: 'true' },
    { setting: 'shopOpenNotifiedAt', value: '' },
  ])(
    'should save nothing with $setting "$value"',
    async ({ setting, value }) => {
      const updateSettingMock = vi.spyOn(SettingsRepository.prototype, 'update')

      const response = await edit({ name: 'LanLoft', [setting]: value }, [1])

      expect(response.statusCode).toBe(400)
      expect(updateSettingMock).not.toHaveBeenCalled()
      expect(transaction).not.toHaveBeenCalled()
    },
  )

  // the archive stores the name in parties.name, which a longer one would not fit into
  it('should save nothing with a name longer than the column of the archived party', async () => {
    const updateSettingMock = vi.spyOn(SettingsRepository.prototype, 'update')

    const response = await edit(
      { name: 'x'.repeat(PARTY_NAME_MAX_LENGTH + 1) },
      [1],
    )

    expect(response.statusCode).toBe(400)
    expect(updateSettingMock).not.toHaveBeenCalled()
    expect(transaction).not.toHaveBeenCalled()
  })

  it.each(['10:00-13:00,12:00-14:00', '22:00-02:00,01:00-03:00'])(
    'should refuse overlapping opening hours %s',
    async (shopOpeningHours) => {
      const updateSettingMock = vi.spyOn(SettingsRepository.prototype, 'update')

      const response = await edit({ shopOpeningHours }, [1])

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(
        ErrorCodes.shopOpeningHoursOverlap,
      )
      expect(updateSettingMock).not.toHaveBeenCalled()
      expect(transaction).not.toHaveBeenCalled()
    },
  )

  it.each(['', '10:00-12:00,18:00-02:00'])(
    'should save the opening hours "%s"',
    async (shopOpeningHours) => {
      const updateSettingMock = vi
        .spyOn(SettingsRepository.prototype, 'update')
        .mockResolvedValue(undefined)
      vi.spyOn(MenuRepository.prototype, 'findAll').mockResolvedValue([])

      const response = await edit({ shopOpeningHours })

      expect(response.statusCode).toBe(200)
      expect(updateSettingMock).toHaveBeenCalledWith(
        'shopOpeningHours',
        shopOpeningHours,
      )
    },
  )
})
