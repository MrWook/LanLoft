// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import type { StorageUsage } from '@repo/shared/src/api/admin/settings/storage.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import useApiCall from '~/composables/utils/useApiCall'
import SettingsStorage from './SettingsStorage.vue'

vi.mock('~/composables/utils/useApiCall')

const GIB = 1024 ** 3

const usage = (overrides: Partial<StorageUsage> = {}): StorageUsage => ({
  disk: { free: 40 * GIB, total: 100 * GIB },
  uploads: {
    total: 3 * GIB,
    largest: [
      {
        name: 'party.zip',
        size: 2 * GIB,
        usedBy: 'download',
        link: '/general/downloads',
      },
      { name: 'old.png', size: 1024 ** 2, usedBy: 'unused', link: null },
    ],
  },
  database: {
    total: 512 * 1024 ** 2,
    largestTables: [{ name: 'orders', size: 256 * 1024 ** 2 }],
  },
  backupNeeds: 3.5 * GIB,
  isLow: false,
  ...overrides,
})

const renderCard = async (payload: StorageUsage) => {
  vi.mocked(useApiCall).mockResolvedValue(payload)
  renderComponent(SettingsStorage)
  await screen.findByTestId('storage-disk')
}

describe('SettingsStorage', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
  })

  it('shows the free space bar', async () => {
    await renderCard(usage())

    expect(screen.getByTestId('storage-disk-free')).toHaveTextContent(
      'pages.settings.storage.free',
    )
    expect(screen.getByTestId('storage-uploads-total')).toHaveTextContent(
      '3 GiB',
    )
    expect(screen.getByTestId('storage-database-total')).toHaveTextContent(
      '512 MiB',
    )
    expect(screen.queryByTestId('storage-low')).not.toBeInTheDocument()
  })

  it('warns when low', async () => {
    await renderCard(usage({ isLow: true }))

    expect(screen.getByTestId('storage-low')).toBeVisible()
  })

  it('links a large file to its use', async () => {
    await renderCard(usage())

    const [first, second] = screen.getAllByTestId('storage-file')
    expect(first).toHaveTextContent('party.zip')
    expect(within(first).getByTestId('storage-file-link')).toHaveAttribute(
      'href',
      '/general/downloads',
    )
    expect(second).toHaveTextContent('old.png')
    expect(within(second).queryByTestId('storage-file-link')).toBeNull()
    expect(within(second).getByTestId('storage-file-use')).toHaveTextContent(
      'pages.settings.storage.use.unused',
    )
  })

  it('names the shares of the backup next to the sizes', async () => {
    await renderCard(usage())

    expect(screen.getByTestId('storage-uploads-share')).toHaveTextContent(
      'pages.settings.storage.share',
    )
    expect(screen.getByTestId('storage-database-share')).toHaveTextContent(
      'pages.settings.storage.share',
    )
  })

  it('lists the largest database tables with their sizes', async () => {
    await renderCard(usage())

    const [table] = screen.getAllByTestId('storage-table')
    expect(table).toHaveTextContent('orders')
    expect(table).toHaveTextContent('256 MiB')
  })

  it('shows what a backup needs', async () => {
    await renderCard(usage())

    expect(screen.getByTestId('storage-backup-needs')).toHaveTextContent(
      'pages.settings.storage.backupNeeds',
    )
  })

  it('offers a retry when the usage could not be loaded', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    renderComponent(SettingsStorage)

    expect(await screen.findByTestId('storage-failed')).toBeVisible()
  })
})
