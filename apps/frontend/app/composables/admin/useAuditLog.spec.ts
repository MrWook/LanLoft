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
  routeName: 'tournamentDelete',
  url: '/api/gaming/tournaments/:id',
  scope: 'staff',
  targetId: id,
  change: null,
  viewAsGroupId: null,
  viewAsGroupName: null,
})

const payload = (
  entries: AuditLogEntry[],
  hasMore = false,
): ListAuditLogPayload => ({
  entries,
  hasMore,
  usernames: ['Gordon'],
  routeNames: ['tournamentDelete'],
})

// A call whose answer the test hands over later.
const slowCall = () => {
  let answer: (value: ListAuditLogPayload) => void = () => undefined
  const promise = new Promise<ListAuditLogPayload>((resolve) => {
    answer = resolve
  })
  return { promise, answer }
}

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
    expect(log.routeNames.value).toEqual(['tournamentDelete'])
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

  it('loadMore keeps the filter options of the first page', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(payload([entry(2)], true))
    const log = useAuditLog()
    await log.reload()
    const { entries, hasMore } = payload([entry(1)])
    vi.mocked(useApiCall).mockResolvedValueOnce({ entries, hasMore })

    await log.loadMore()

    expect(log.usernames.value).toEqual(['Gordon'])
    expect(log.routeNames.value).toEqual(['tournamentDelete'])
    expect(log.entries.value.map(({ id }) => id)).toEqual([2, 1])
  })

  it('ignores the answer of an earlier reload that arrives late', async () => {
    const { promise, answer } = slowCall()
    vi.mocked(useApiCall)
      .mockReturnValueOnce(promise)
      .mockResolvedValueOnce(payload([entry(9)]))
    const log = useAuditLog()

    const slow = log.reload()
    await log.reload()
    answer(payload([entry(1)]))
    await slow

    expect(log.entries.value.map(({ id }) => id)).toEqual([9])
    expect(log.isLoading.value).toBe(false)
  })

  it('ignores a late page of loadMore after the filter reloaded', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(payload([entry(3)], true))
    const log = useAuditLog()
    await log.reload()
    const { promise, answer } = slowCall()
    vi.mocked(useApiCall)
      .mockReturnValueOnce(promise)
      .mockResolvedValueOnce(payload([entry(8)]))

    const more = log.loadMore()
    await log.reload()
    answer(payload([entry(2)]))
    await more

    expect(log.entries.value.map(({ id }) => id)).toEqual([8])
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
    expect(log.isLoadFailed.value).toBe(false)
  })

  it('a failed first load is a failed load', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    const log = useAuditLog()

    await log.reload()

    expect(log.isLoadFailed.value).toBe(true)
    expect(log.entries.value).toEqual([])
  })

  it('a failed reload under a new filter drops the rows of the old one and a later answer clears the failure', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(payload([entry(1)], true))
    const log = useAuditLog()
    await log.reload()
    vi.mocked(useApiCall).mockResolvedValueOnce(null)

    log.filter.value.username = 'Alyx'
    await vi.waitFor(() => {
      expect(log.isLoadFailed.value).toBe(true)
    })
    expect(log.entries.value).toEqual([])
    expect(log.hasMore.value).toBe(false)

    vi.mocked(useApiCall).mockResolvedValueOnce(payload([entry(4)]))
    await log.reload()

    expect(log.isLoadFailed.value).toBe(false)
    expect(log.entries.value.map(({ id }) => id)).toEqual([4])
  })

  it('sends until as it is', async () => {
    vi.mocked(useApiCall).mockResolvedValue(payload([]))
    const log = useAuditLog()

    log.filter.value.until = '2026-10-14T20:00:00.000Z'
    await nextTick()

    expect(useApiCall).toHaveBeenCalledExactlyOnceWith('/admin/audit-log', {
      query: { scope: 'staff', until: '2026-10-14T20:00:00.000Z' },
    })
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
