// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { screen, within } from '@testing-library/vue'
import type { AuditLogEntry } from '@repo/shared/src/api/admin/auditLog/listAuditLog.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import useAuditLog from '~/composables/admin/useAuditLog'
import AuditLog from './audit-log.vue'

vi.mock('~/composables/admin/useAuditLog', () => ({ default: vi.fn() }))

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
  ...overrides,
})

const mockAuditLog = (
  list: AuditLogEntry[],
  hasMore = false,
  isLoading = false,
) => {
  const log = {
    entries: ref(list),
    usernames: ref(['Gordon']),
    routeNames: ref(['tournamentDelete']),
    filter: ref({ scope: 'staff' as const }),
    hasMore: ref(hasMore),
    isLoading: ref(isLoading),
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

    expect(useHead).toHaveBeenCalledWith({ title: 'menu.system.auditLog' })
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
})
