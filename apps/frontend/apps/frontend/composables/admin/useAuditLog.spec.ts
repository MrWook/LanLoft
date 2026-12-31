import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import type {
  AuditLogEntry,
  ListAuditLogPayload,
} from '@repo/shared/src/api/admin/auditLog/listAuditLog.schema'
import useApiCall from '~/composables/utils/useApiCall'
import useAuditLog from './useAuditLog'

vi.mock('~/composables/utils/useApiCall')

const entry = (id: number): AuditLogEntry => ({
  id,
  createdAt: '2026-10-14T18:00:00.000Z',
  username: 'Gordon',
  method: 'DELETE',
  routeName: 'tournamentsDelete',
  url: '/api/general/tournaments/:id',
  scope: 'staff',
  targetId: id,
  change: null,
})

const payload = (
  entries: AuditLogEntry[],
  hasMore = false,
): ListAuditLogPayload => ({
  entries,
  hasMore,
  usernames: ['Gordon'],
  routeNames: ['tournamentsDelete'],
})

describe('useAuditLog', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
  })

  it('loads the first page of staff actions', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload([entry(2), entry(1)], true))
    const log = useAuditLog()

    await log.reload()

    expect(useApiCall).toHaveBeenCalledExactlyOnceWith('/admin/audit-log', {
      query: { scope: 'staff' },
    })
    expect(log.entries.value.map(({ id }) => id)).toEqual([2, 1])
    expect(log.hasMore.value).toBe(true)
    expect(log.usernames.value).toEqual(['Gordon'])
    expect(log.routeNames.value).toEqual(['tournamentsDelete'])
  })

  it('the scope all sends no scope, attendee sends attendee', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload([]))
    const log = useAuditLog()

    log.filter.value.scope = 'all'
    await nextTick()
    expect(useApiCall).toHaveBeenLastCalledWith('/admin/audit-log', {
      query: {},
    })

    log.filter.value.scope = 'attendee'
    await nextTick()
    expect(useApiCall).toHaveBeenLastCalledWith('/admin/audit-log', {
      query: { scope: 'attendee' },
    })
  })

  it('sends the filters of the user, and leaves out empty ones', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload([]))
    const log = useAuditLog()

    log.filter.value.username = 'Gordon'
    log.filter.value.routeName = ''
    log.filter.value.targetId = 7
    await nextTick()

    expect(useApiCall).toHaveBeenLastCalledWith('/admin/audit-log', {
      query: { scope: 'staff', username: 'Gordon', targetId: 7 },
    })
  })

  it('loadMore asks with beforeId of the last entry and appends', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(
      payload([entry(3), entry(2)], true),
    )
    const log = useAuditLog()
    await log.reload()
    vi.mocked(useApiCall).mockResolvedValueOnce(payload([entry(1)]))

    await log.loadMore()

    expect(useApiCall).toHaveBeenLastCalledWith('/admin/audit-log', {
      query: { scope: 'staff', beforeId: 2 },
    })
    expect(log.entries.value.map(({ id }) => id)).toEqual([3, 2, 1])
    expect(log.hasMore.value).toBe(false)
  })

  it('a failed reload keeps the entries', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(payload([entry(1)], true))
    const log = useAuditLog()
    await log.reload()
    vi.mocked(useApiCall).mockResolvedValueOnce(null)

    await log.reload()

    expect(log.entries.value.map(({ id }) => id)).toEqual([1])
    expect(log.hasMore.value).toBe(true)
    expect(log.isLoading.value).toBe(false)
  })

  it('reloads when a filter changes', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload([]))
    const log = useAuditLog()

    log.filter.value.scope = 'all'
    await nextTick()

    expect(useApiCall).toHaveBeenCalledExactlyOnceWith('/admin/audit-log', {
      query: {},
    })
  })
})
