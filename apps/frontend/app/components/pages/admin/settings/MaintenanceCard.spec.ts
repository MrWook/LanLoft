// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { VersionPayloadSchema } from '@repo/shared/src/api/admin/settings/version.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useApiCall from '~/composables/utils/useApiCall'
import useUser from '~/composables/useUser'
import useCopy from '~/composables/utils/useCopy'
import download from '~/utils/download'
import type { LanLoftVersionState } from '~/composables/admin/useLanLoftVersion'
import MaintenanceCard from './MaintenanceCard.vue'

vi.mock('~/composables/utils/useApiCall')
vi.mock('~/composables/utils/useCopy')
vi.mock('~/utils/download', () => ({
  default: vi.fn(),
}))

const upToDate: VersionPayloadSchema = {
  current: '1.4.0',
  latest: '1.4.0',
  isUpdateAvailable: false,
  releaseUrl: null,
}
const outdated: VersionPayloadSchema = {
  current: '1.4.0',
  latest: '1.5.0',
  isUpdateAvailable: true,
  releaseUrl: 'https://example.com/releases/1.5.0',
}

const renderState = (
  version: LanLoftVersionState,
  reloadVersion: () => Promise<void> = () => Promise.resolve(),
) => renderComponent(MaintenanceCard, { props: { version, reloadVersion } })

const renderCard = async (payload: VersionPayloadSchema) => {
  renderState({ status: 'ok', payload })
  await screen.findByTestId('maintenance-version')
}

describe('MaintenanceCard', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    vi.mocked(download).mockReset()
    grantPermissions('settingsVersion')
    vi.mocked(useCopy).mockReturnValue({ copy: vi.fn() })
  })
  afterEach(() => {
    useUser().user.value.isSuper = false
  })

  it('shows the installed version', async () => {
    await renderCard(upToDate)

    expect(screen.getByTestId('maintenance-version')).toHaveTextContent(
      'pages.settings.maintenance.installed',
    )
  })

  // without internet, usual on a LAN, the newest release is unknown, which must not read as up to date
  it('says the newest release could not be checked', async () => {
    await renderCard({ ...upToDate, latest: null })

    expect(screen.getByTestId('maintenance-update-unknown')).toHaveTextContent(
      'pages.settings.maintenance.updateUnknown',
    )
    expect(
      screen.queryByTestId('maintenance-up-to-date'),
    ).not.toBeInTheDocument()
    expect(screen.queryByTestId('maintenance-update')).not.toBeInTheDocument()
  })

  it('says the installed version is the newest release', async () => {
    await renderCard(upToDate)

    expect(screen.getByTestId('maintenance-up-to-date')).toHaveTextContent(
      'pages.settings.maintenance.upToDate',
    )
    expect(
      screen.queryByTestId('maintenance-update-unknown'),
    ).not.toBeInTheDocument()
    expect(screen.queryByTestId('maintenance-update')).not.toBeInTheDocument()
    expect(
      screen.queryByTestId('maintenance-command-unix'),
    ).not.toBeInTheDocument()
  })

  it('shows the update as an info box', async () => {
    await renderCard(outdated)

    const update = screen.getByTestId('maintenance-update')
    // the test setup stubs the transition of the alert, which then carries the test id instead of the alert
    expect(within(update).getByRole('alert')).toHaveClass('v-alert')
    expect(
      within(update).getByTestId('maintenance-release-link'),
    ).toBeInTheDocument()
    expect(
      within(update).getByTestId('maintenance-command-unix'),
    ).toBeInTheDocument()
    expect(
      within(update).getByTestId('maintenance-command-windows'),
    ).toBeInTheDocument()
  })

  it('shows the release link and the update commands with copy buttons', async () => {
    await renderCard(outdated)

    expect(
      await screen.findByTestId('maintenance-release-link'),
    ).toHaveAttribute('href', 'https://example.com/releases/1.5.0')
    expect(screen.getByTestId('maintenance-command-unix')).toHaveTextContent(
      'sh setup.sh update 1.5.0',
    )
    expect(screen.getByTestId('maintenance-command-windows')).toHaveTextContent(
      'powershell -ExecutionPolicy Bypass -File setup.ps1 update 1.5.0',
    )
    expect(
      screen.getByTestId('maintenance-command-unix-copy'),
    ).toBeInTheDocument()
    expect(
      screen.getByTestId('maintenance-command-windows-copy'),
    ).toBeInTheDocument()
  })

  // Two buttons named alike leave a screen reader guessing which command each copies.
  it('names the system in the label of each copy button', async () => {
    // A $t that shows its parameters, so the two labels differ as they do in the app.
    const t = (key: string, params?: Record<string, string>) =>
      params ? `${key} ${JSON.stringify(params)}` : key
    renderComponent(MaintenanceCard, {
      props: {
        version: { status: 'ok', payload: outdated },
        reloadVersion: () => Promise.resolve(),
      },
      global: { mocks: { $t: t } },
    })

    expect(
      await screen.findByTestId('maintenance-command-unix-copy'),
    ).toHaveAccessibleName(
      'pages.settings.maintenance.copy {"system":"pages.settings.maintenance.commandUnix"}',
    )
    expect(
      screen.getByTestId('maintenance-command-windows-copy'),
    ).toHaveAccessibleName(
      'pages.settings.maintenance.copy {"system":"pages.settings.maintenance.commandWindows"}',
    )
  })

  it('announces that the release notes open in a new tab', async () => {
    await renderCard(outdated)

    expect(
      await screen.findByTestId('maintenance-release-link'),
    ).toHaveTextContent('pages.settings.maintenance.opensInNewTab')
  })

  // useCopy falls back to execCommand over plain http, where the browser has no clipboard api
  it('copies a command through the copy that works without the clipboard api', async () => {
    const copy = vi.fn().mockResolvedValue(true)
    vi.mocked(useCopy).mockReturnValue({ copy })
    await renderCard(outdated)

    await userEvent.click(
      await screen.findByTestId('maintenance-command-windows-copy'),
    )

    expect(copy).toHaveBeenCalledWith(
      'powershell -ExecutionPolicy Bypass -File setup.ps1 update 1.5.0',
    )
  })

  it('lets a click select the whole command for copying it by hand', async () => {
    await renderCard(outdated)

    expect(screen.getByTestId('maintenance-command-unix')).toHaveClass(
      'maintenance-command',
    )
  })

  it('shows a skeleton while the version loads', () => {
    renderState({ status: 'loading' })

    expect(
      screen.getByTestId('maintenance-version-loading'),
    ).toBeInTheDocument()
    expect(screen.queryByTestId('maintenance-version')).not.toBeInTheDocument()
  })

  it('says the version failed and loads it again on retry', async () => {
    const reloadVersion = vi.fn().mockResolvedValue(undefined)
    renderState({ status: 'error' }, reloadVersion)

    expect(screen.getByTestId('maintenance-version-failed')).toHaveTextContent(
      'pages.settings.maintenance.versionFailed',
    )
    await userEvent.click(screen.getByTestId('maintenance-version-retry'))

    expect(reloadVersion).toHaveBeenCalledOnce()
  })

  it('shows no version card without the permission', () => {
    grantPermissions('settingsBackup')
    renderState({ status: 'notAllowed' })

    expect(
      screen.queryByTestId('maintenance-version-card'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByTestId('maintenance-version-loading'),
    ).not.toBeInTheDocument()
    expect(screen.getByTestId('maintenance-backup')).toBeInTheDocument()
  })

  it('offers the backup only with the permission', async () => {
    await renderCard(upToDate)
    expect(screen.queryByTestId('maintenance-backup')).not.toBeInTheDocument()
    expect(
      screen.queryByTestId('maintenance-backup-card'),
    ).not.toBeInTheDocument()
  })

  it('offers the backup with settingsBackup', async () => {
    grantPermissions('settingsVersion', 'settingsBackup')
    await renderCard(upToDate)
    expect(screen.getByTestId('maintenance-backup')).toBeInTheDocument()
  })

  it('offers the restore to super users only', async () => {
    await renderCard(upToDate)
    expect(screen.queryByTestId('maintenance-restore')).not.toBeInTheDocument()
  })

  it('offers the restore to a super user', async () => {
    useUser().user.value.isSuper = true
    await renderCard(upToDate)
    expect(screen.getByTestId('maintenance-restore')).toBeInTheDocument()
  })

  // the restore replaces everything, so it is a card of its own after the backup and not the loudest button
  it('puts the restore last as an outlined button', async () => {
    useUser().user.value.isSuper = true
    grantPermissions('settingsVersion', 'settingsBackup')
    await renderCard(upToDate)

    const cards = [
      screen.getByTestId('maintenance-version-card'),
      screen.getByTestId('maintenance-backup-card'),
      screen.getByTestId('maintenance-restore-card'),
    ]
    expect(
      cards.every(
        (card, index) =>
          index === 0 ||
          Boolean(
            cards[index - 1].compareDocumentPosition(card) &
            Node.DOCUMENT_POSITION_FOLLOWING,
          ),
      ),
    ).toBe(true)
    expect(screen.getByTestId('maintenance-restore')).toHaveClass(
      'v-btn--variant-outlined',
    )
    expect(screen.getByTestId('maintenance-backup')).toHaveClass(
      'v-btn--variant-flat',
    )
  })

  describe('database export', () => {
    it('offers the SQL export only with its permission', async () => {
      grantPermissions('settingsVersion', 'settingsBackup')
      await renderCard(upToDate)

      expect(
        screen.queryByTestId('maintenance-export-database'),
      ).not.toBeInTheDocument()
    })

    // the dump is no backup LanLoft can restore, so it is the quiet action of the backup card
    it('offers the SQL export as the secondary action of the backup card', async () => {
      grantPermissions(
        'settingsVersion',
        'settingsBackup',
        'settingsExportDatabase',
      )
      await renderCard(upToDate)

      const card = screen.getByTestId('maintenance-backup-card')
      expect(card).toHaveTextContent(
        'pages.settings.maintenance.exportDatabaseDescription',
      )
      const button = within(card).getByTestId('maintenance-export-database')
      expect(button).toHaveTextContent(
        'pages.settings.maintenance.exportDatabase',
      )
      expect(button).toHaveClass('v-btn--variant-text')
    })

    it('shows the backup card for the export alone', async () => {
      grantPermissions('settingsVersion', 'settingsExportDatabase')
      await renderCard(upToDate)

      expect(screen.getByTestId('maintenance-backup-card')).toBeInTheDocument()
      expect(screen.queryByTestId('maintenance-backup')).not.toBeInTheDocument()
    })

    it('downloads the dump named after the day of the party', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      // 23:30 UTC is already the next day in Berlin, the zone of the party
      vi.setSystemTime(new Date('2026-10-16T23:30:00Z'))
      const dump = new Blob(['CREATE TABLE users;'])
      vi.mocked(useApiCall).mockResolvedValue(dump)
      grantPermissions('settingsVersion', 'settingsExportDatabase')
      await renderCard(upToDate)

      await userEvent.click(screen.getByTestId('maintenance-export-database'))

      expect(useApiCall).toHaveBeenCalledExactlyOnceWith(
        '/admin/settings/export-database',
        { method: 'get', responseType: 'blob' },
      )
      expect(download).toHaveBeenCalledExactlyOnceWith(
        dump,
        'lanloft-2026-10-17.sql',
      )
      vi.useRealTimers()
    })

    it('downloads nothing when the export fails', async () => {
      vi.mocked(useApiCall).mockResolvedValue(null)
      grantPermissions('settingsVersion', 'settingsExportDatabase')
      await renderCard(upToDate)

      await userEvent.click(screen.getByTestId('maintenance-export-database'))

      expect(useApiCall).toHaveBeenCalledOnce()
      expect(download).not.toHaveBeenCalled()
    })
  })
})
