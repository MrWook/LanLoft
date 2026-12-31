// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import useApiCall from '~/composables/utils/useApiCall'
import DialogRestoreBackup from './DialogRestoreBackup.vue'

vi.mock('~/composables/utils/useApiCall')

const WORD = 'pages.settings.maintenance.restoreConfirmWord'

describe('DialogRestoreBackup', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
  })

  const open = () => {
    return renderComponent(DialogRestoreBackup, {
      props: { modelValue: true },
    })
  }

  // the restore replaces everything, so the dialog points to the backup that lets the organizer go back
  it('asks for a backup of the current data first', async () => {
    open()

    expect(await screen.findByTestId('restore-backup-first')).toHaveTextContent(
      'pages.settings.maintenance.restoreBackupFirst',
    )
  })

  it('keeps the restore button disabled until a file is chosen and the word is typed', async () => {
    const user = userEvent.setup()
    open()
    const submit = await screen.findByTestId('restore-submit')
    const confirm = screen
      .getByTestId('restore-confirm')
      .querySelector('input')!
    const fileInput = screen.getByTestId('restore-file').querySelector('input')!

    expect(submit).toBeDisabled()
    await user.type(confirm, WORD)
    expect(submit).toBeDisabled()
    await user.upload(fileInput, new File(['gz'], 'backup.tar.gz'))
    expect(submit).toBeEnabled()
    await user.type(confirm, 'x')
    expect(submit).toBeDisabled()
  })

  it('restores the chosen file', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    const user = userEvent.setup()
    open()
    const file = new File(['gz'], 'backup.tar.gz')
    await user.upload(
      (await screen.findByTestId('restore-file')).querySelector('input')!,
      file,
    )
    await user.type(
      screen.getByTestId('restore-confirm').querySelector('input')!,
      WORD,
    )
    await user.click(screen.getByTestId('restore-submit'))

    expect(useApiCall).toHaveBeenCalledWith(
      '/admin/settings/restore',
      expect.objectContaining({ method: 'post' }),
      expect.any(String),
    )
  })

  it('takes the word in any case and with stray spaces', async () => {
    const user = userEvent.setup()
    open()
    const submit = await screen.findByTestId('restore-submit')
    await user.upload(
      screen.getByTestId('restore-file').querySelector('input')!,
      new File(['gz'], 'backup.tar.gz'),
    )

    await user.type(
      screen.getByTestId('restore-confirm').querySelector('input')!,
      ` ${WORD.toLowerCase()} `,
    )

    expect(submit).toBeEnabled()
  })

  it('tells the word to type and the file to choose as the hints of their fields', async () => {
    open()

    expect(await screen.findByTestId('restore-confirm')).toHaveTextContent(
      'pages.settings.maintenance.restoreConfirm',
    )
    expect(screen.getByTestId('restore-file')).toHaveTextContent(
      'pages.settings.maintenance.restoreFileHint',
    )
  })

  it('says which file it uploads while the upload runs', async () => {
    // The upload never answers, so the dialog stays in its waiting state.
    vi.mocked(useApiCall).mockReturnValue(new Promise(() => undefined))
    const user = userEvent.setup()
    open()
    await user.upload(
      (await screen.findByTestId('restore-file')).querySelector('input')!,
      new File(['gz'], 'lanloft-backup.tar.gz'),
    )
    await user.type(
      screen.getByTestId('restore-confirm').querySelector('input')!,
      WORD,
    )
    expect(screen.queryByTestId('restore-uploading')).toBeNull()

    await user.click(screen.getByTestId('restore-submit'))

    expect(await screen.findByTestId('restore-uploading')).toHaveTextContent(
      'pages.settings.maintenance.restoreUploading',
    )
  })
})
