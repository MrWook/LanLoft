// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { fireEvent, screen, within } from '@testing-library/vue'
import type { AuditLogEntry } from '@repo/shared/src/api/admin/auditLog/listAuditLog.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import useAuditLog from '~/composables/admin/useAuditLog'
import AuditLog from './audit-log.vue'
import { pageTitle } from '~~/tests/utils/pageTitle'

vi.mock('~/composables/admin/useAuditLog', () => ({ default: vi.fn() }))
// the party sits in Berlin, whatever zone the machine of the test runs in
vi.mock('~/composables/useTimeZone', () => ({
  default: () => ({ timeZone: { value: 'Europe/Berlin' } }),
}))

const entry = (
  id: number,
  overrides: Partial<AuditLogEntry> = {},
): AuditLogEntry => ({
  id,
  createdAt: '2026-10-14T18:00:00.000Z',
  username: 'Gordon',
  method: 'DELETE',
  routeName: 'tournamentDelete',
  url: '/api/gaming/tournaments/:id',
  scope: 'staff',
  targetId: 12,
  change: null,
  viewAsGroupId: null,
  viewAsGroupName: null,
  ...overrides,
})

const mockAuditLog = (
  list: AuditLogEntry[],
  hasMore = false,
  isLoading = false,
  isLoadFailed = false,
) => {
  const log = {
    entries: ref(list),
    usernames: ref(['Gordon']),
    routeNames: ref(['tournamentDelete']),
    filter: ref<{ scope: 'staff'; until?: string }>({ scope: 'staff' }),
    hasMore: ref(hasMore),
    isLoading: ref(isLoading),
    isLoadFailed: ref(isLoadFailed),
    reload: vi.fn().mockResolvedValue(undefined),
    loadMore: vi.fn().mockResolvedValue(undefined),
  }
  vi.mocked(useAuditLog).mockReturnValue(log)
  return log
}

// The cards for a phone repeat every row, so a query of a row looks into the table.
const table = () => within(screen.getByTestId('data-table'))

// Only the permission of tournamentDelete has a label.
const render = () => {
  vi.spyOn(useNuxtApp().$i18n, 'te').mockImplementation(
    (key: string) =>
      key === 'pages.permissionGroups.permissions.tournamentDelete',
  )
  return renderAsyncComponent(AuditLog)
}

describe('audit log page', () => {
  beforeEach(() => {
    vi.mocked(useAuditLog).mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('sets the title menu.system.auditLog', async () => {
    mockAuditLog([])

    await render()

    expect(pageTitle()).toBe('menu.system.auditLog')
  })

  it('loads the first page', async () => {
    const log = mockAuditLog([])

    await render()

    expect(log.reload).toHaveBeenCalledOnce()
  })

  it('offers the scope select with staff, attendee and all, staff selected', async () => {
    mockAuditLog([])

    await render()

    const scope = screen.getByTestId('audit-log-scope')
    expect(scope).toHaveTextContent('pages.auditLog.scope.staff')
    expect(document.querySelector('input[value="staff"]')).not.toBeNull()
  })

  it('shows the action by its permission label, and the raw name when no label exists', async () => {
    mockAuditLog([entry(2), entry(1, { routeName: 'goneRoute' })])

    await render()

    const rows = document.querySelectorAll(
      '[data-testid="data-table"] [data-testid="audit-log-action"]',
    )
    expect(rows[0]).toHaveTextContent(
      'pages.permissionGroups.permissions.tournamentDelete',
    )
    expect(rows[1]).toHaveTextContent('goneRoute')
  })

  it('marks an attendee row with the attendee chip', async () => {
    mockAuditLog([entry(2, { scope: 'attendee' }), entry(1)])

    await render()

    expect(table().getAllByText('pages.auditLog.attendeeChip')).toHaveLength(1)
  })

  it('shows an entry made in a view with the group', async () => {
    mockAuditLog([
      entry(2, { viewAsGroupId: 3, viewAsGroupName: 'Helpers' }),
      entry(1),
    ])

    await render()

    const chips = table().getAllByTestId('audit-log-view-as-chip')
    expect(chips).toHaveLength(1)
    expect(chips[0]).toHaveTextContent('pages.auditLog.viewAs Helpers')
  })

  it('shows the change as text and the target id', async () => {
    mockAuditLog([entry(1, { change: '{"status":"ready"}', targetId: 4711 })])

    await render()

    expect(table().getByText('{"status":"ready"}')).toBeInTheDocument()
    expect(table().getByText('4711')).toBeInTheDocument()
  })

  it('shows the table as loading while the log is loading', async () => {
    mockAuditLog([], false, true)
    await render()
    expect(table().getByRole('progressbar')).toBeInTheDocument()
  })

  it('shows no loading bar once the log is loaded', async () => {
    mockAuditLog([entry(1)])
    await render()
    expect(table().queryByRole('progressbar')).not.toBeInTheDocument()
  })

  it('shows Load more only while hasMore', async () => {
    mockAuditLog([entry(1)], false)
    await render()
    expect(screen.queryByTestId('audit-log-load-more')).not.toBeInTheDocument()
  })

  it('loads more on click', async () => {
    const log = mockAuditLog([entry(1)], true)
    await render()

    screen.getByTestId('audit-log-load-more').click()

    expect(log.loadMore).toHaveBeenCalledOnce()
  })

  it('shows the failed load with a retry instead of the table and its buttons', async () => {
    const log = mockAuditLog([], false, false, true)
    await render()

    expect(screen.queryByTestId('data-table')).not.toBeInTheDocument()
    expect(screen.queryByTestId('audit-log-reload')).not.toBeInTheDocument()
    screen.getByTestId('load-failed-retry').click()

    expect(log.reload).toHaveBeenCalledTimes(2)
  })

  it('explains the target id', async () => {
    mockAuditLog([entry(1)])
    await render()

    expect(
      screen.getByText('pages.auditLog.filter.targetIdHint'),
    ).toBeInTheDocument()
  })

  it('filters up to a time in the zone of the party, and an empty field is no filter', async () => {
    const log = mockAuditLog([entry(1)])
    await render()
    const until = screen.getByLabelText('pages.auditLog.filter.until')

    // 20:30 in Berlin in winter is 19:30 UTC
    await fireEvent.update(until, '2026-12-01T20:30')
    expect(log.filter.value.until).toBe('2026-12-01T19:30:00.000Z')

    await fireEvent.update(until, '')
    expect(log.filter.value.until).toBeUndefined()
  })
})
