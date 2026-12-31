// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import {
  LAUNCHER_MAX_ENTRIES,
  type LauncherSetting,
} from '@repo/shared/src/api/admin/launcherSettings/launcherSettings.schema'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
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
    (
      list: readonly LauncherSetting[],
      loaded: readonly LauncherSetting[],
      onError?: (code: unknown) => boolean,
    ) => Promise<LauncherSetting[] | null>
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
    vi.mocked(onBeforeRouteLeave).mockClear()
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

  it('shows a loaded key read-only rather than disabled, so a phone still shows it clearly', async () => {
    await renderPage()

    const key = rowOf('lan_title').getByDisplayValue('lan_title')
    expect(key).toBeEnabled()
    expect(key).toHaveAttribute('readonly')
    expect(rowOf('lan_title').getByDisplayValue('My LAN')).not.toHaveAttribute(
      'readonly',
    )
  })

  it('names the key in the buttons of a row', async () => {
    await renderAsyncComponent(LauncherPage, {
      global: {
        mocks: {
          $t: (key: string, params?: { key?: string }) =>
            params?.key === undefined ? key : `${key} ${params.key}`,
        },
      },
    })

    expect(
      rowOf('my_key').getByRole('button', {
        name: 'pages.launcher.remove my_key',
      }),
    ).toBeVisible()
    await userEvent.click(screen.getByTestId('launcher-add'))
    expect(
      within(rows()[3]).getByRole('button', {
        name: 'pages.launcher.moveUp pages.launcher.newEntry',
      }),
    ).toBeVisible()
  })

  it('shows a failed load instead of an empty form that could be saved', async () => {
    apiList.mockResolvedValue(null)
    await renderPage()

    expect(screen.getByTestId('load-failed')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'form.save' })).toBeNull()

    apiList.mockResolvedValue(settings)
    await userEvent.click(screen.getByTestId('load-failed-retry'))
    await flushPromises()

    expect(screen.getByDisplayValue('Hello')).toBeVisible()
  })

  it('marks an unsaved change and discards it', async () => {
    await renderPage()
    expect(screen.queryByTestId('launcher-unsaved')).toBeNull()
    expect(
      screen.queryByRole('button', { name: 'pages.launcher.discard' }),
    ).toBeNull()

    await userEvent.type(within(rows()[1]).getAllByRole('textbox')[1], ' mine')
    expect(screen.getByTestId('launcher-unsaved')).toBeVisible()
    await userEvent.click(
      screen.getByRole('button', { name: 'pages.launcher.discard' }),
    )

    expect(screen.getByDisplayValue('Hello')).toBeVisible()
    expect(screen.queryByTestId('launcher-unsaved')).toBeNull()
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

    expect(apiEdit).toHaveBeenCalledWith(
      [
        { key: 'motd', value: 'Hello' },
        { key: 'lan_title', value: 'My LAN' },
        { key: 'my_key', value: 'mine' },
      ],
      settings,
      expect.any(Function),
    )
  })

  it('adds an entry and saves it', async () => {
    await renderPage()

    await userEvent.click(screen.getByTestId('launcher-add'))
    const fields = within(rows()[3]).getAllByRole('textbox')
    await userEvent.type(fields[0], 'extra')
    await userEvent.type(fields[1], 'one')
    await save()

    expect(apiEdit.mock.calls[0]?.[0]).toEqual([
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

    expect(apiEdit.mock.calls[0]?.[0]).toEqual([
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

    expect(apiEdit.mock.calls[0]?.[0]).toEqual([
      { key: 'lan_title', value: 'My LAN' },
      { key: 'motd', value: 'Hello' },
    ])
  })

  it('accepts an empty value and saves it as an empty string', async () => {
    await renderPage()

    await userEvent.clear(within(rows()[1]).getAllByRole('textbox')[1])
    await save()

    expect(apiEdit.mock.calls[0]?.[0]).toEqual([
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

  it('sends the loaded list with the save', async () => {
    await renderPage()

    await save()

    expect(apiEdit).toHaveBeenCalledWith(
      settings,
      settings,
      expect.any(Function),
    )
  })

  it('keeps the typed rows when the save is refused as changed and saves them against the current list', async () => {
    const current = [...settings, { key: 'foo', value: 'by another admin' }]
    const refusal = { isHandled: false }
    apiEdit.mockImplementationOnce(async (_list, _loaded, onError) => {
      refusal.isHandled = onError?.('launcherSettingsChanged') ?? false
      return await Promise.resolve(null)
    })
    await renderPage()
    await userEvent.type(within(rows()[1]).getAllByRole('textbox')[1], ' mine')
    apiList.mockResolvedValue(current)

    await save()

    // the alert says why, so no toast repeats it
    expect(refusal.isHandled).toBe(true)
    expect(apiList).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('launcher-changed')).toBeVisible()
    expect(screen.getByDisplayValue('Hello mine')).toBeVisible()
    expect(screen.queryByDisplayValue('by another admin')).toBeNull()

    await save()

    expect(apiEdit).toHaveBeenLastCalledWith(
      [
        { key: 'lan_title', value: 'My LAN' },
        { key: 'motd', value: 'Hello mine' },
        { key: 'my_key', value: 'mine' },
      ],
      current,
      expect.any(Function),
    )
    expect(screen.queryByTestId('launcher-changed')).toBeNull()
  })

  it('keeps the edited rows when a refused save cannot reload the list', async () => {
    apiEdit.mockImplementation(async (_list, _loaded, onError) => {
      onError?.('launcherSettingsChanged')
      return await Promise.resolve(null)
    })
    await renderPage()
    await userEvent.type(within(rows()[1]).getAllByRole('textbox')[1], ' mine')
    apiList.mockResolvedValue(null)

    await save()

    expect(screen.getByDisplayValue('Hello mine')).toBeVisible()
  })

  it('does not reload for another error', async () => {
    apiEdit.mockImplementation(async (_list, _loaded, onError) => {
      onError?.('somethingElse')
      return await Promise.resolve(null)
    })
    await renderPage()

    await save()

    expect(apiList).toHaveBeenCalledOnce()
  })

  it('fills the form with the list a later load brings', async () => {
    apiList.mockResolvedValueOnce(null)
    await renderPage()
    expect(screen.queryAllByTestId('launcher-row')).toHaveLength(0)

    publishLiveUpdate(LiveUpdateTopic.LAUNCHER_SETTINGS)

    expect(await screen.findByDisplayValue('Hello')).toBeVisible()
    expect(rows()).toHaveLength(settings.length)
  })

  it('takes the list another admin saved while the form has no unsaved change', async () => {
    await renderPage()
    apiList.mockResolvedValue([
      { key: 'lan_title', value: 'My LAN' },
      { key: 'motd', value: 'Changed elsewhere' },
      { key: 'my_key', value: 'mine' },
    ])

    publishLiveUpdate(LiveUpdateTopic.LAUNCHER_SETTINGS)

    expect(await screen.findByDisplayValue('Changed elsewhere')).toBeVisible()
    await userEvent.click(screen.getByTestId('launcher-copy-ini'))
    expect(copy).toHaveBeenLastCalledWith(
      'lan_title { My LAN }\nmotd { Changed elsewhere }\nmy_key { mine }\n',
    )
  })

  it('leaves an unsaved change alone when a live update arrives', async () => {
    await renderPage()
    await userEvent.type(within(rows()[1]).getAllByRole('textbox')[1], ' mine')
    apiList.mockClear()

    publishLiveUpdate(LiveUpdateTopic.LAUNCHER_SETTINGS)
    await flushPromises()

    expect(apiList).not.toHaveBeenCalled()
    expect(screen.getByDisplayValue('Hello mine')).toBeVisible()
  })

  it('does not overwrite a change typed while a reload was on its way', async () => {
    await renderPage()
    const { promise, resolve } = Promise.withResolvers<LauncherSetting[]>()
    apiList.mockReturnValue(promise)
    publishLiveUpdate(LiveUpdateTopic.LAUNCHER_SETTINGS)
    await userEvent.type(within(rows()[1]).getAllByRole('textbox')[1], ' mine')

    resolve([
      { key: 'lan_title', value: 'My LAN' },
      { key: 'motd', value: 'Changed elsewhere' },
      { key: 'my_key', value: 'mine' },
    ])
    await flushPromises()

    expect(screen.getByDisplayValue('Hello mine')).toBeVisible()
  })

  it('asks before leaving with an unsaved change, the router and the browser', async () => {
    await renderPage()
    const [[guard]] = vi.mocked(onBeforeRouteLeave).mock.calls as [
      [() => boolean],
    ]
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)

    expect(guard()).toBe(true)
    const clean = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(clean)
    expect(clean.defaultPrevented).toBe(false)

    await userEvent.type(within(rows()[1]).getAllByRole('textbox')[1], ' mine')

    expect(guard()).toBe(false)
    expect(confirm).toHaveBeenCalledExactlyOnceWith(
      'pages.launcher.leaveConfirm',
    )
    const edited = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(edited)
    expect(edited.defaultPrevented).toBe(true)
  })

  // 200 rows of fields take about two seconds to render alone, more while the whole suite runs on the CI
  it('offers no further entry at the limit', { timeout: 15_000 }, async () => {
    const full = Array.from({ length: LAUNCHER_MAX_ENTRIES }, (_, index) => ({
      key: `key_${index}`,
      value: 'x',
    }))
    apiList.mockResolvedValue(full)
    await renderPage()

    expect(screen.getByTestId('launcher-add')).toBeDisabled()
  })

  it('offers an entry one below the limit', { timeout: 15_000 }, async () => {
    apiList.mockResolvedValue(
      Array.from({ length: LAUNCHER_MAX_ENTRIES - 1 }, (_, index) => ({
        key: `key_${index}`,
        value: 'x',
      })),
    )
    await renderPage()

    expect(screen.getByTestId('launcher-add')).toBeEnabled()
  })
})
