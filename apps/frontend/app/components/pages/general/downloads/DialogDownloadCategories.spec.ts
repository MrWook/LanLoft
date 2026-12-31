// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type { DownloadCategory } from '@repo/shared/src/api/admin/downloadCategories/downloadCategories.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import useDownloadCategories from '~/composables/pages/general/useDownloadCategories'
import DialogDownloadCategories from './DialogDownloadCategories.vue'

vi.mock('~/composables/pages/general/useDownloadCategories', () => ({
  default: vi.fn(),
}))

const categories: readonly DownloadCategory[] = [
  { id: 1, name: 'Game', position: 0 },
  { id: 2, name: 'Patch', position: 1 },
  { id: 3, name: 'Tool', position: 2 },
]

const mockCategories = () => {
  const $categories = {
    apiList: vi.fn(),
    apiCreate: vi.fn().mockResolvedValue({ id: 9 }),
    apiEdit: vi.fn().mockResolvedValue(true),
    apiRemove: vi.fn().mockResolvedValue(true),
    apiOrder: vi.fn().mockResolvedValue(true),
    isAllowedToEdit: computed(() => true),
  }
  vi.mocked(useDownloadCategories).mockReturnValue($categories)
  return $categories
}

const renderDialog = (
  onChanged: () => Promise<unknown> = vi.fn().mockResolvedValue(undefined),
) =>
  renderComponent(DialogDownloadCategories, {
    props: { modelValue: true, categories, onChanged },
  })

const rows = () => screen.getAllByTestId('download-category')

describe('DialogDownloadCategories', () => {
  let $categories: ReturnType<typeof mockCategories>

  beforeEach(() => {
    $categories = mockCategories()
  })

  it('lists the categories in their order', () => {
    renderDialog()

    expect(rows().map((row) => row.textContent)).toEqual([
      expect.stringContaining('Game'),
      expect.stringContaining('Patch'),
      expect.stringContaining('Tool'),
    ])
  })

  it('adds, renames, removes and moves a category', async () => {
    const onChanged = vi.fn().mockResolvedValue(undefined)
    renderDialog(onChanged)

    // adds one
    await userEvent.type(
      screen.getByLabelText('pages.downloads.categories.name'),
      '  Demo ',
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'pages.downloads.categories.add' }),
    )
    await waitFor(() => {
      expect($categories.apiCreate).toHaveBeenCalledExactlyOnceWith('Demo')
    })

    // renames the second one
    await userEvent.click(within(rows()[1]).getByTestId('button-edit'))
    const field = within(rows()[1]).getByLabelText(
      'pages.downloads.categories.rename',
    )
    await userEvent.clear(field)
    await userEvent.type(field, 'Hotfix')
    await userEvent.click(
      within(rows()[1]).getByRole('button', { name: 'form.submit' }),
    )
    await waitFor(() => {
      expect($categories.apiEdit).toHaveBeenCalledExactlyOnceWith(2, 'Hotfix')
    })

    // moves the third one up, which sends every id in the new order
    await userEvent.click(
      within(rows()[2]).getByTestId('download-category-move-up'),
    )
    await waitFor(() => {
      expect($categories.apiOrder).toHaveBeenCalledExactlyOnceWith([1, 3, 2])
    })

    // moves the first one down
    await userEvent.click(
      within(rows()[0]).getByTestId('download-category-move-down'),
    )
    await waitFor(() => {
      expect($categories.apiOrder).toHaveBeenLastCalledWith([2, 1, 3])
    })

    // removes the first one after confirming
    await userEvent.click(within(rows()[0]).getByTestId('button-delete'))
    await userEvent.click(
      await screen.findByRole('button', { name: 'form.delete' }),
    )
    await waitFor(() => {
      expect($categories.apiRemove).toHaveBeenCalledExactlyOnceWith(1)
    })

    // each change tells the page to reload
    expect(onChanged).toHaveBeenCalledTimes(5)
  })

  // the page's list still says Game, Patch, Tool until its reload is done
  it('waits for the page to reload before the next move', async () => {
    const reload = { done: (): void => undefined }
    const onChanged = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          reload.done = resolve
        }),
    )
    const view = renderDialog(onChanged)

    await userEvent.click(
      within(rows()[2]).getByTestId('download-category-move-up'),
    )
    await waitFor(() => {
      expect(onChanged).toHaveBeenCalledOnce()
    })
    expect(
      within(rows()[0]).getByTestId('download-category-move-down'),
    ).toBeDisabled()

    await view.rerender({
      modelValue: true,
      categories: [categories[0], categories[2], categories[1]],
      onChanged,
    })
    reload.done()
    await waitFor(() => {
      expect(
        within(rows()[0]).getByTestId('download-category-move-down'),
      ).toBeEnabled()
    })

    await userEvent.click(
      within(rows()[0]).getByTestId('download-category-move-down'),
    )
    await waitFor(() => {
      expect($categories.apiOrder).toHaveBeenLastCalledWith([3, 1, 2])
    })
  })

  it('cannot move the first category up or the last one down', () => {
    renderDialog()

    expect(
      within(rows()[0]).getByTestId('download-category-move-up'),
    ).toBeDisabled()
    expect(
      within(rows()[2]).getByTestId('download-category-move-down'),
    ).toBeDisabled()
  })

  it('does not tell the page of a change that failed', async () => {
    $categories.apiCreate.mockResolvedValue(null)
    const onChanged = vi.fn().mockResolvedValue(undefined)
    renderDialog(onChanged)

    await userEvent.type(
      screen.getByLabelText('pages.downloads.categories.name'),
      'Demo',
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'pages.downloads.categories.add' }),
    )

    await waitFor(() => {
      expect($categories.apiCreate).toHaveBeenCalled()
    })
    expect(onChanged).not.toHaveBeenCalled()
  })

  it('does not add a blank name', async () => {
    renderDialog()

    await userEvent.type(
      screen.getByLabelText('pages.downloads.categories.name'),
      '   ',
    )

    expect(
      screen.getByRole('button', { name: 'pages.downloads.categories.add' }),
    ).toBeDisabled()
  })
})
