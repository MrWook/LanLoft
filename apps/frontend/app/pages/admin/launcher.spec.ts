// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import type { LauncherSetting } from '@repo/shared/src/api/admin/launcherSettings/launcherSettings.schema'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useLauncherSettings from '~/composables/pages/admin/useLauncherSettings'
import useCopy from '~/composables/utils/useCopy'
import LauncherPage from './launcher.vue'

vi.mock('~/composables/pages/admin/useLauncherSettings')
vi.mock('~/composables/utils/useCopy')

const settings: LauncherSetting[] = [
  { key: 'lan_title', value: 'My LAN' },
  { key: 'motd', value: 'Hello' },
  { key: 'my_key', value: 'mine' },
]

const apiList = vi.fn<() => Promise<LauncherSetting[] | null>>()
const apiEdit =
  vi.fn<
    (list: readonly LauncherSetting[]) => Promise<LauncherSetting[] | null>
  >()
const copy = vi.fn<(text: string) => Promise<boolean>>()

const renderPage = () => renderAsyncComponent(LauncherPage)
const rows = () => screen.getAllByTestId('launcher-row')
const rowOf = (key: string) => {
  const row = rows().find((candidate) =>
    within(candidate).queryByDisplayValue(key),
  )
  if (!row) {
    throw new Error(`no row for ${key}`)
  }
  return within(row)
}
const save = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'form.save' }))
  await flushPromises()
}

describe('launcher settings page', () => {
  beforeEach(() => {
    apiList.mockReset().mockResolvedValue(settings)
    apiEdit.mockReset().mockResolvedValue(settings)
    vi.mocked(useLauncherSettings).mockReturnValue({ apiList, apiEdit })
    copy.mockReset().mockResolvedValue(true)
    vi.mocked(useCopy).mockReturnValue({ copy })
    vi.spyOn(useI18n(), 'te').mockImplementation((key) =>
      key.startsWith('pages.launcher.keys.'),
    )
    grantPermissions('launcherSettingsList', 'launcherSettingsEdit')
  })

  it('shows each entry with its description', async () => {
    // only the base keys have a description
    vi.spyOn(useI18n(), 'te').mockImplementation(
      (key) => key !== 'pages.launcher.keys.my_key',
    )
    await renderPage()

    expect(
      rowOf('lan_title').getByText('pages.launcher.keys.lan_title'),
    ).toBeVisible()
    expect(rowOf('my_key').getByText('pages.launcher.ownEntry')).toBeVisible()
  })

  it('offers no delete for a base key', async () => {
    await renderPage()

    expect(rowOf('lan_title').queryByTestId('launcher-remove')).toBeNull()
    expect(rowOf('my_key').getByTestId('launcher-remove')).toBeVisible()
  })

  it('disables the key field of a base key only', async () => {
    await renderPage()

    expect(rowOf('lan_title').getByDisplayValue('lan_title')).toBeDisabled()
    expect(rowOf('lan_title').getByDisplayValue('My LAN')).toBeEnabled()
    expect(rowOf('my_key').getByDisplayValue('my_key')).toBeEnabled()
  })

  it('copies the launcher.ini for a viewer without the edit permission', async () => {
    grantPermissions('launcherSettingsList')
    await renderPage()

    expect(screen.queryByTestId('launcher-add')).toBeNull()
    await userEvent.click(screen.getByTestId('launcher-copy-ini'))

    expect(copy).toHaveBeenCalledWith(
      'lan_title { My LAN }\nmotd { Hello }\nmy_key { mine }\n',
    )
  })

  it('copies the stored launcher.ini, not the unsaved edits', async () => {
    await renderPage()

    const field = within(rows()[1]).getAllByRole('textbox')[1]
    await userEvent.clear(field)
    await userEvent.type(field, 'Changed')
    await userEvent.click(screen.getByTestId('launcher-copy-ini'))

    expect(copy).toHaveBeenLastCalledWith(
      'lan_title { My LAN }\nmotd { Hello }\nmy_key { mine }\n',
    )
  })

  it('moves an entry down', async () => {
    await renderPage()

    await userEvent.click(rowOf('lan_title').getByTestId('launcher-move-down'))
    await save()

    expect(apiEdit).toHaveBeenCalledWith([
      { key: 'motd', value: 'Hello' },
      { key: 'lan_title', value: 'My LAN' },
      { key: 'my_key', value: 'mine' },
    ])
  })

  it('adds an entry and saves it', async () => {
    await renderPage()

    await userEvent.click(screen.getByTestId('launcher-add'))
    const fields = within(rows()[3]).getAllByRole('textbox')
    await userEvent.type(fields[0], 'extra')
    await userEvent.type(fields[1], 'one')
    await save()

    expect(apiEdit).toHaveBeenCalledWith([
      ...settings,
      { key: 'extra', value: 'one' },
    ])
  })

  it('trims keys and values before the save', async () => {
    await renderPage()

    await userEvent.click(screen.getByTestId('launcher-add'))
    const fields = within(rows()[3]).getAllByRole('textbox')
    await userEvent.type(fields[0], '  x ')
    await userEvent.type(fields[1], '  y ')
    await save()

    expect(apiEdit).toHaveBeenCalledWith([
      ...settings,
      { key: 'x', value: 'y' },
    ])
  })

  it('refuses a key outside the pattern', async () => {
    await renderPage()

    await userEvent.click(screen.getByTestId('launcher-add'))
    await userEvent.type(
      within(rows()[3]).getAllByRole('textbox')[0],
      'Stats-URL',
    )
    await save()

    expect(await screen.findByText('pages.launcher.invalidKey')).toBeVisible()
    expect(apiEdit).not.toHaveBeenCalled()
  })

  it('flags a duplicate key', async () => {
    await renderPage()

    await userEvent.click(screen.getByTestId('launcher-add'))
    await userEvent.type(within(rows()[3]).getAllByRole('textbox')[0], 'motd')
    await save()

    expect(
      (await screen.findAllByText('pages.launcher.duplicateKey')).length,
    ).toBeGreaterThan(0)
    expect(apiEdit).not.toHaveBeenCalled()
  })

  it('refuses a brace in a value', async () => {
    await renderPage()

    const field = within(rows()[1]).getAllByRole('textbox')[1]
    await userEvent.clear(field)
    await userEvent.type(field, 'a{{b')
    await save()

    expect(await screen.findByText('pages.launcher.invalidValue')).toBeVisible()
    expect(apiEdit).not.toHaveBeenCalled()
  })

  it('omits a removed custom row from the save', async () => {
    await renderPage()

    await userEvent.click(rowOf('my_key').getByTestId('launcher-remove'))
    await save()

    expect(apiEdit).toHaveBeenCalledWith([
      { key: 'lan_title', value: 'My LAN' },
      { key: 'motd', value: 'Hello' },
    ])
  })

  it('accepts an empty value and saves it as an empty string', async () => {
    await renderPage()

    await userEvent.clear(within(rows()[1]).getAllByRole('textbox')[1])
    await save()

    expect(apiEdit).toHaveBeenCalledWith([
      { key: 'lan_title', value: 'My LAN' },
      { key: 'motd', value: '' },
      { key: 'my_key', value: 'mine' },
    ])
  })

  it('keeps the edited rows when the save fails', async () => {
    apiEdit.mockResolvedValue(null)
    await renderPage()

    const field = within(rows()[1]).getAllByRole('textbox')[1]
    await userEvent.clear(field)
    await userEvent.type(field, 'Changed')
    await save()

    expect(rowOf('lan_title')).toBeDefined()
    expect(screen.getByDisplayValue('Changed')).toBeVisible()
    expect(apiList).toHaveBeenCalledOnce()
  })

  it('takes the rows from the saved list when the reload fails', async () => {
    apiEdit.mockResolvedValue([
      { key: 'lan_title', value: 'My LAN' },
      { key: 'motd', value: 'Saved' },
      { key: 'my_key', value: 'mine' },
    ])
    await renderPage()
    apiList.mockResolvedValue(null)

    await save()

    expect(screen.getByDisplayValue('Saved')).toBeVisible()
    expect(screen.queryByDisplayValue('Hello')).toBeNull()
  })

  it('reloads after a save', async () => {
    await renderPage()

    await save()

    expect(apiEdit).toHaveBeenCalledOnce()
    expect(apiList).toHaveBeenCalledTimes(2)
  })
})
