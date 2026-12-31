// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { VersionPayloadSchema } from '@repo/shared/src/api/admin/settings/version.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useApiCall from '~/composables/utils/useApiCall'
import useUser from '~/composables/useUser'
import MaintenanceCard from './MaintenanceCard.vue'

vi.mock('~/composables/utils/useApiCall')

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

const renderCard = async (version: VersionPayloadSchema) => {
  renderComponent(MaintenanceCard, { props: { version } })
  await screen.findByTestId('maintenance-version')
}

describe('MaintenanceCard', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
    grantPermissions('settingsVersion')
  })
  afterEach(() => {
    useUser().user.value.isSuper = false
  })

  it('shows the running version', async () => {
    await renderCard({ ...upToDate, latest: null })

    expect(screen.getByTestId('maintenance-version')).toHaveTextContent(
      'pages.settings.maintenance.running',
    )
    expect(screen.queryByTestId('maintenance-update')).not.toBeInTheDocument()
  })

  it('shows no update for the running release', async () => {
    await renderCard(upToDate)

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

  it('copies a command', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    const user = userEvent.setup({ writeToClipboard: false })
    await renderCard(outdated)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    await user.click(await screen.findByTestId('maintenance-command-unix-copy'))

    expect(writeText).toHaveBeenCalledWith('sh setup.sh update 1.5.0')
  })

  it('offers the backup only with the permission', async () => {
    await renderCard(upToDate)
    expect(screen.queryByTestId('maintenance-backup')).not.toBeInTheDocument()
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
})
