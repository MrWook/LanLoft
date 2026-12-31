import { describe, expect, it, vi } from 'vitest'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useTimetable from './useTimetable'

vi.mock('~/composables/utils/useApiCall')

type Timetable = ReturnType<typeof useTimetable>

const body = {
  title: 'CS2 Tournament',
  details: 'Bring your own mouse',
  start: '2026-10-16T18:00:00.000Z',
  end: '2026-10-16T22:00:00.000Z',
}

describe('useTimetable', () => {
  it('should list the entries with the tournaments', async () => {
    const list = [
      { kind: 'entry', id: 3, ...body },
      {
        kind: 'tournament',
        tournamentId: 5,
        title: 'CS2 Cup',
        start: '2026-10-16T19:00:00.000Z',
        checkInOpen: false,
        progress: 'notStarted',
        gameName: null,
      },
    ]
    vi.mocked(useApiCall).mockResolvedValue(list)

    expect(await useTimetable().apiList()).toEqual(list)
    expect(vi.mocked(useApiCall).mock.calls[0].slice(0, 2)).toEqual([
      '/gaming/timetable',
      {},
    ])
  })

  it('should hand on a failed list', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useTimetable().apiList()).toBeNull()
  })

  it.each([
    [
      'create',
      (timetable: Timetable) => timetable.apiCreate(body),
      '/gaming/timetable',
      { method: 'post', body },
    ],
    [
      'update',
      (timetable: Timetable) =>
        timetable.apiUpdate(3, { ...body, loaded: body }),
      '/gaming/timetable/3',
      { method: 'put', body: { ...body, loaded: body } },
    ],
    [
      'delete',
      (timetable: Timetable) => timetable.apiDelete(3),
      '/gaming/timetable/3',
      { method: 'delete' },
    ],
  ])('should %s timetable entries', async (_, request, url, options) => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 3 })

    expect(await request(useTimetable())).toEqual({ id: 3 })
    expect(vi.mocked(useApiCall).mock.calls[0].slice(0, 2)).toEqual([
      url,
      options,
    ])
  })

  it.each([
    ['isAllowedToAdd', 'timetableCreate'],
    ['isAllowedToUpdate', 'timetableEdit'],
    ['isAllowedToDelete', 'timetableDelete'],
    ['isAllowedToRemind', 'timetableRemind'],
    ['isAllowedToRemindTournament', 'tournamentRemind'],
  ] as const)('should grant %s with %s', (permission, routeName) => {
    const timetable = useTimetable()

    expect(timetable[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(timetable[permission].value).toBe(true)
  })

  describe('reminders', () => {
    it('should not ask for the reminders without permission', async () => {
      const timetable = useTimetable()

      await timetable.loadReminders()

      expect(useApiCall).not.toHaveBeenCalled()
      expect(timetable.reminders.value).toEqual(new Set())
    })

    it.each(['timetableRemind', 'tournamentRemind'])(
      'should not ask for the reminders with %s but without the permission of the list',
      async (routeName) => {
        grantPermissions(routeName)
        const timetable = useTimetable()

        await timetable.loadReminders()

        expect(useApiCall).not.toHaveBeenCalled()
      },
    )

    it('should load the reminders as a set with permission', async () => {
      grantPermissions('timetableRemind', 'timetableReminders')
      vi.mocked(useApiCall).mockResolvedValue({
        timetableIds: [2, 5],
        tournamentIds: [],
      })
      const timetable = useTimetable()

      await timetable.loadReminders()

      expect(useApiCall).toHaveBeenCalledWith('/gaming/timetable/reminders', {})
      expect(timetable.reminders.value).toEqual(new Set([2, 5]))
    })

    it('should keep the reminders when loading fails', async () => {
      grantPermissions('timetableRemind', 'timetableReminders')
      vi.mocked(useApiCall).mockResolvedValueOnce({
        timetableIds: [2],
        tournamentIds: [],
      })
      const timetable = useTimetable()
      await timetable.loadReminders()
      vi.mocked(useApiCall).mockResolvedValueOnce(null)

      await timetable.loadReminders()

      expect(timetable.reminders.value).toEqual(new Set([2]))
    })

    it('should set a reminder that is not set yet', async () => {
      vi.mocked(useApiCall).mockResolvedValue(true)
      const timetable = useTimetable()

      await timetable.toggleReminder(4)

      expect(useApiCall).toHaveBeenCalledWith(
        '/gaming/timetable/4/remind',
        { method: 'put', body: { remind: true } },
        'pages.timetable.remind',
      )
      expect(timetable.reminders.value).toEqual(new Set([4]))
    })

    it('should remove a reminder that is set', async () => {
      grantPermissions('timetableRemind', 'timetableReminders')
      vi.mocked(useApiCall).mockResolvedValueOnce({
        timetableIds: [4],
        tournamentIds: [],
      })
      const timetable = useTimetable()
      await timetable.loadReminders()
      vi.mocked(useApiCall).mockResolvedValueOnce(true)

      await timetable.toggleReminder(4)

      expect(useApiCall).toHaveBeenLastCalledWith(
        '/gaming/timetable/4/remind',
        { method: 'put', body: { remind: false } },
        'pages.timetable.remind',
      )
      expect(timetable.reminders.value).toEqual(new Set())
    })

    it('should keep the reminders when the request fails', async () => {
      vi.mocked(useApiCall).mockResolvedValue(null)
      const timetable = useTimetable()

      await timetable.toggleReminder(4)

      expect(timetable.reminders.value).toEqual(new Set())
    })

    it('should load the reminders of the tournaments with their permission alone', async () => {
      grantPermissions('tournamentRemind', 'timetableReminders')
      vi.mocked(useApiCall).mockResolvedValue({
        timetableIds: [],
        tournamentIds: [7],
      })
      const timetable = useTimetable()

      await timetable.loadReminders()

      expect(useApiCall).toHaveBeenCalledWith('/gaming/timetable/reminders', {})
      expect(timetable.tournamentReminders.value).toEqual(new Set([7]))
    })

    it('should set a reminder on a tournament', async () => {
      vi.mocked(useApiCall).mockResolvedValue(true)
      const timetable = useTimetable()

      await timetable.toggleTournamentReminder(7)

      expect(useApiCall).toHaveBeenCalledWith(
        '/gaming/tournaments/7/remind',
        { method: 'put' },
        'pages.timetable.remind',
      )
      expect(timetable.tournamentReminders.value).toEqual(new Set([7]))
      expect(timetable.reminders.value).toEqual(new Set())
    })

    it('should remove the reminder of a tournament', async () => {
      grantPermissions('tournamentRemind', 'timetableReminders')
      vi.mocked(useApiCall).mockResolvedValueOnce({
        timetableIds: [],
        tournamentIds: [7],
      })
      const timetable = useTimetable()
      await timetable.loadReminders()
      vi.mocked(useApiCall).mockResolvedValueOnce(true)

      await timetable.toggleTournamentReminder(7)

      expect(useApiCall).toHaveBeenLastCalledWith(
        '/gaming/tournaments/7/remind',
        { method: 'delete' },
        'pages.timetable.remind',
      )
      expect(timetable.tournamentReminders.value).toEqual(new Set())
    })

    it('should keep the reminders of the tournaments when the request fails', async () => {
      vi.mocked(useApiCall).mockResolvedValue(null)
      const timetable = useTimetable()

      await timetable.toggleTournamentReminder(7)

      expect(timetable.tournamentReminders.value).toEqual(new Set())
    })
  })
})
