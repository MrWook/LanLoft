// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import type {
  AdminOrderBundle,
  AdminOrderItem,
} from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogOrderBundle from './DialogOrderBundle.vue'

const { apiSaveBundle, apiSetImage, apiRemoveImage } = vi.hoisted(() => ({
  apiSaveBundle: vi.fn(),
  apiSetImage: vi.fn(),
  apiRemoveImage: vi.fn(),
}))
vi.mock('~/composables/pages/admin/useOrderCatalogAdmin', () => ({
  default: () => ({ apiSaveBundle, apiSetImage, apiRemoveImage }),
}))

const createItem = (
  id: number,
  name: string,
  isActive = true,
): AdminOrderItem => ({
  id,
  name,
  description: '',
  price: 250,
  stock: null,
  minStock: null,
  restockAlertedAt: null,
  imagePath: null,
  tagIds: [],
  isActive,
})
// the admin's catalog lists the items that are switched off as well
const items = [
  createItem(1, 'Cola'),
  createItem(2, 'Pizza'),
  createItem(3, 'Chips', false),
]

const bundle: AdminOrderBundle = {
  id: 5,
  name: 'Menü',
  description: 'Pizza und Cola',
  price: 750,
  imagePath: '/files/menu.png',
  isActive: true,
  contents: [
    { itemId: 2, name: 'Pizza', quantity: 1 },
    { itemId: 1, name: 'Cola', quantity: 2 },
  ],
}
const image = new File(['image'], 'menu.png', { type: 'image/png' })

const texts = 'pages.ordersAdmin'
const labels = `${texts}.bundles`
const getField = (name: string) => screen.getByLabelText(`${labels}.${name}`)
const getSubmit = (name = 'form.submit') => screen.getByRole('button', { name })
// one per content row
const getItemSelects = () =>
  screen.getAllByRole('combobox', { name: `${labels}.item` })
// the names shown in the selects, a menu that was opened stays in the page
const getSelectedItems = () =>
  Array.from(document.querySelectorAll('.v-select__selection-text')).map(
    (selection) => selection.textContent,
  )
const getQuantities = () => screen.getAllByLabelText(`${labels}.quantity`)
const getRemoveButtons = () =>
  screen.queryAllByRole('button', { name: `${labels}.removeContent` })
const getAddButton = () =>
  screen.getByRole('button', { name: `${labels}.addContent` })

const renderDialog = (
  data: AdminOrderBundle | null = null,
  modelValue = true,
) =>
  renderComponent(DialogOrderBundle, {
    props: { modelValue, data, items },
  })

const type = async (field: HTMLElement, value: string) => {
  await userEvent.clear(field)
  if (value) {
    await userEvent.type(field, value)
  }
}
const submit = async (name?: string) => {
  await userEvent.click(getSubmit(name))
}
const selectItem = async (row: number, name: string) => {
  await userEvent.click(getItemSelects()[row])
  await userEvent.click(await screen.findByRole('option', { name }))
}
// the smallest bundle the dialog accepts: Pizza for 7.50
const fillRequired = async () => {
  await type(getField('name'), 'Menü')
  await type(getField('price'), '7.5')
  await selectItem(0, 'Pizza')
}

describe('DialogOrderBundle', () => {
  beforeEach(() => {
    // a new bundle gets its id from the backend, a changed one keeps its own
    apiSaveBundle
      .mockReset()
      .mockImplementation(async (_body: unknown, id?: number) => ({
        id: id ?? 9,
      }))
    apiSetImage.mockReset().mockResolvedValue({ imagePath: '/files/new.png' })
    apiRemoveImage.mockReset().mockResolvedValue({ imagePath: null })
  })

  describe('adding', () => {
    it('should open an empty form for a bundle on offer with one empty row', async () => {
      renderDialog()

      expect(await screen.findByText(`${labels}.header`)).toBeInTheDocument()
      expect(getField('name')).toHaveValue('')
      expect(getField('description')).toHaveValue('')
      expect(getField('price')).toHaveValue('')
      expect(getField('isActive')).toBeChecked()
      expect(getItemSelects()).toHaveLength(1)
      expect(getQuantities().map((field) => field.getAttribute('min'))).toEqual(
        ['1'],
      )
      expect(getQuantities()[0]).toHaveValue(1)
      expect(screen.getByText(`${labels}.contents`)).toBeInTheDocument()
      expect(getSubmit()).toBeVisible()
    })

    it('should have no stock', async () => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      expect(screen.queryByLabelText(/stock/i)).not.toBeInTheDocument()
    })

    // a number field drops a comma, which a German keyboard types for cents
    it('should take the price as decimal text and only the images the shop can show', async () => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      expect(getField('price')).not.toHaveAttribute('type', 'number')
      expect(getField('price')).toHaveAttribute('inputmode', 'decimal')
      expect(getField('image')).toHaveAttribute(
        'accept',
        'image/png,image/jpeg,image/webp',
      )
    })

    it('should offer every item, also the ones that are switched off', async () => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      await userEvent.click(getItemSelects()[0])

      const options = await screen.findAllByRole('option')
      expect(options.map((option) => option.textContent)).toEqual([
        'Cola',
        'Pizza',
        'Chips',
      ])
    })

    it('should offer no removal of an image there is none of', async () => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      expect(
        screen.queryByLabelText(`${labels}.removeImage`),
      ).not.toBeInTheDocument()
    })
  })

  describe('content rows', () => {
    it('should add and remove rows', async () => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      await userEvent.click(getAddButton())
      await userEvent.click(getAddButton())

      expect(getItemSelects()).toHaveLength(3)

      await userEvent.click(getRemoveButtons()[1])

      expect(getItemSelects()).toHaveLength(2)
    })

    it('should remove the row of the button and keep the others as they are', async () => {
      renderDialog()
      await screen.findByText(`${labels}.header`)
      await userEvent.click(getAddButton())
      await selectItem(0, 'Pizza')
      await selectItem(1, 'Cola')
      await type(getQuantities()[1], '3')
      await type(getField('name'), 'Menü')
      await type(getField('price'), '7.5')

      await userEvent.click(getRemoveButtons()[0])
      await submit()

      expect(apiSaveBundle).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ contents: [{ itemId: 1, quantity: 3 }] }),
        undefined,
      )
    })

    // 19 clicks that each render a row take about a second alone, more while the whole suite runs
    it('should hold up to 20 rows', { timeout: 15_000 }, async () => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      for (let row = 1; row < 20; row += 1) {
        expect(getAddButton()).toBeEnabled()
        await userEvent.click(getAddButton())
      }

      expect(getItemSelects()).toHaveLength(20)
      expect(getAddButton()).toBeDisabled()
    })
  })

  describe('saving', () => {
    it('should create the bundle with its contents and the price in cents', async () => {
      const view = renderDialog()
      await screen.findByText(`${labels}.header`)

      await type(getField('name'), 'Menü')
      await type(getField('description'), 'Pizza und Cola')
      await type(getField('price'), '7.5')
      await selectItem(0, 'Pizza')
      await userEvent.click(getAddButton())
      await selectItem(1, 'Cola')
      await type(getQuantities()[1], '2')
      await submit()

      expect(apiSaveBundle).toHaveBeenCalledExactlyOnceWith(
        {
          name: 'Menü',
          description: 'Pizza und Cola',
          price: 750,
          isActive: true,
          contents: [
            { itemId: 2, quantity: 1 },
            { itemId: 1, quantity: 2 },
          ],
        },
        undefined,
      )
      expect(apiSetImage).not.toHaveBeenCalled()
      expect(apiRemoveImage).not.toHaveBeenCalled()
      expect(view.emitted('saved')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it.each([
      ['2.5', 250],
      ['2,5', 250],
      ['0.1', 10],
      ['0', 0],
      ['1000', 100000],
    ])('should send %s euros as %i cents', async (euros, cents) => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      await fillRequired()
      await type(getField('price'), euros)
      await submit()

      expect(apiSaveBundle).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ price: cents }),
        undefined,
      )
    })

    it('should send the name and the description without the spaces around them', async () => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      await fillRequired()
      await type(getField('name'), '  Menü ')
      await type(getField('description'), ' Pizza und Cola  ')
      await submit()

      expect(apiSaveBundle).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          name: 'Menü',
          description: 'Pizza und Cola',
        }),
        undefined,
      )
    })

    it('should send a bundle that is switched off', async () => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      await fillRequired()
      await userEvent.click(getField('isActive'))
      await submit()

      expect(apiSaveBundle).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ isActive: false }),
        undefined,
      )
    })

    it('should set the image of the new bundle after the bundle was saved', async () => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      await fillRequired()
      await userEvent.upload(getField('image'), image)
      await submit()

      expect(apiSetImage).toHaveBeenCalledExactlyOnceWith('bundles', 9, image)
      expect(apiSaveBundle.mock.invocationCallOrder[0]).toBeLessThan(
        apiSetImage.mock.invocationCallOrder[0],
      )
    })

    it('should start the next bundle from an empty form with one row', async () => {
      const view = renderDialog()
      await screen.findByText(`${labels}.header`)
      await fillRequired()
      await userEvent.click(getAddButton())
      await submit()

      await view.rerender({ modelValue: false })
      await view.rerender({ modelValue: true })

      expect(getField('name')).toHaveValue('')
      expect(getField('price')).toHaveValue('')
      expect(getItemSelects()).toHaveLength(1)
      expect(getQuantities()[0]).toHaveValue(1)
    })

    it('should stay open and keep the input when saving fails', async () => {
      apiSaveBundle.mockResolvedValue(null)
      const view = renderDialog()
      await screen.findByText(`${labels}.header`)

      await fillRequired()
      await userEvent.upload(getField('image'), image)
      await submit()

      expect(apiSaveBundle).toHaveBeenCalledOnce()
      expect(apiSetImage).not.toHaveBeenCalled()
      expect(apiRemoveImage).not.toHaveBeenCalled()
      expect(view.emitted('saved')).toBeUndefined()
      expect(view.emitted('update:modelValue')).toBeUndefined()
      expect(getField('name')).toHaveValue('Menü')
      expect(getSelectedItems()).toEqual(['Pizza'])
    })

    it('should report the saved bundle and close when only the image fails', async () => {
      apiSetImage.mockResolvedValue(null)
      const view = renderDialog()
      await screen.findByText(`${labels}.header`)

      await fillRequired()
      await userEvent.upload(getField('image'), image)
      await submit()

      expect(view.emitted('saved')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should not save twice while the first request is on its way', async () => {
      let answer: (value: { id: number }) => void = () => undefined
      apiSaveBundle.mockReturnValue(
        new Promise((resolve) => {
          answer = resolve
        }),
      )
      renderDialog()
      await screen.findByText(`${labels}.header`)
      await fillRequired()

      await submit()
      await submit()

      expect(apiSaveBundle).toHaveBeenCalledOnce()
      expect(getSubmit()).toBeDisabled()

      answer({ id: 9 })
      await flushPromises()
    })
  })

  describe('validation', () => {
    it('should not save an empty form', async () => {
      const view = renderDialog()
      await screen.findByText(`${labels}.header`)

      await submit()

      // the name, the price and the item of the row
      expect(
        await screen.findAllByText('form.validation.required'),
      ).toHaveLength(3)
      expect(apiSaveBundle).not.toHaveBeenCalled()
      expect(view.emitted('saved')).toBeUndefined()
    })

    it('should not save a bundle without a content row', async () => {
      const view = renderDialog()
      await screen.findByText(`${labels}.header`)
      await fillRequired()
      await userEvent.click(getRemoveButtons()[0])

      expect(
        screen.getByText(`${texts}.validation.contentsRequired`),
      ).toBeVisible()
      expect(screen.queryAllByRole('combobox')).toHaveLength(0)

      await submit()

      expect(apiSaveBundle).not.toHaveBeenCalled()
      expect(view.emitted('saved')).toBeUndefined()
      expect(view.emitted('update:modelValue')).toBeUndefined()

      await userEvent.click(getAddButton())

      expect(
        screen.queryByText(`${texts}.validation.contentsRequired`),
      ).not.toBeInTheDocument()
    })

    it('should not take a name of spaces', async () => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      await fillRequired()
      await type(getField('name'), '   ')
      await submit()

      expect(
        await screen.findByText('form.validation.required'),
      ).toBeInTheDocument()
      expect(apiSaveBundle).not.toHaveBeenCalled()
    })

    it.each(['-1', '1000.01', '2.555'])(
      'should refuse the price %s',
      async (price) => {
        renderDialog()
        await screen.findByText(`${labels}.header`)

        await fillRequired()
        await type(getField('price'), price)
        await submit()

        expect(apiSaveBundle).not.toHaveBeenCalled()
        expect(useI18n().t).toHaveBeenCalledWith(
          `${texts}.validation.priceInvalid`,
          { min: 0, max: 1000 },
        )
      },
    )

    it.each(['0', '21', '-1', '1.5', ''])(
      'should refuse the quantity "%s"',
      async (quantity) => {
        renderDialog()
        await screen.findByText(`${labels}.header`)

        await fillRequired()
        await type(getQuantities()[0], quantity)
        await submit()

        expect(apiSaveBundle).not.toHaveBeenCalled()
        expect(useI18n().t).toHaveBeenCalledWith(
          `${texts}.validation.quantityInvalid`,
          { min: 1, max: 20 },
        )
      },
    )

    it.each([1, 20])('should accept the quantity %i', async (quantity) => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      await fillRequired()
      await type(getQuantities()[0], String(quantity))
      await submit()

      expect(apiSaveBundle).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ contents: [{ itemId: 2, quantity }] }),
        undefined,
      )
    })
  })

  describe('editing', () => {
    it('should fill the form from the bundle, the price in euros', async () => {
      renderDialog(bundle)

      expect(await screen.findByText(`${labels}.editHeader`)).toBeVisible()
      expect(getField('name')).toHaveValue('Menü')
      expect(getField('description')).toHaveValue('Pizza und Cola')
      expect(getField('price')).toHaveValue('7.50')
      expect(getField('isActive')).toBeChecked()
      expect(getItemSelects()).toHaveLength(2)
      expect(
        getQuantities().map((field) => (field as HTMLInputElement).value),
      ).toEqual(['1', '2'])
      expect(getSelectedItems()).toEqual(['Pizza', 'Cola'])
      expect(getSubmit('form.edit')).toBeVisible()
    })

    it('should change the bundle by its id', async () => {
      const view = renderDialog(bundle)
      await screen.findByText(`${labels}.editHeader`)

      await type(getQuantities()[1], '3')
      await submit('form.edit')

      expect(apiSaveBundle).toHaveBeenCalledExactlyOnceWith(
        {
          name: 'Menü',
          description: 'Pizza und Cola',
          price: 750,
          isActive: true,
          contents: [
            { itemId: 2, quantity: 1 },
            { itemId: 1, quantity: 3 },
          ],
        },
        5,
      )
      expect(apiSetImage).not.toHaveBeenCalled()
      expect(apiRemoveImage).not.toHaveBeenCalled()
      expect(view.emitted('saved')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should replace the image of the bundle', async () => {
      renderDialog(bundle)
      await screen.findByText(`${labels}.editHeader`)

      await userEvent.upload(getField('image'), image)
      await submit('form.edit')

      expect(apiSetImage).toHaveBeenCalledExactlyOnceWith('bundles', 5, image)
    })

    it('should remove the image when asked to', async () => {
      renderDialog(bundle)
      await screen.findByText(`${labels}.editHeader`)

      expect(getField('removeImage')).not.toBeChecked()
      await userEvent.click(getField('removeImage'))
      await submit('form.edit')

      expect(apiRemoveImage).toHaveBeenCalledExactlyOnceWith('bundles', 5)
      expect(apiSetImage).not.toHaveBeenCalled()
    })

    it('should set a chosen image instead of removing the old one', async () => {
      renderDialog(bundle)
      await screen.findByText(`${labels}.editHeader`)

      await userEvent.click(getField('removeImage'))
      await userEvent.upload(getField('image'), image)
      expect(getField('removeImage')).toBeDisabled()
      await submit('form.edit')

      expect(apiSetImage).toHaveBeenCalledExactlyOnceWith('bundles', 5, image)
      expect(apiRemoveImage).not.toHaveBeenCalled()
    })

    it('should offer no removal for a bundle without an image', async () => {
      renderDialog({ ...bundle, imagePath: null })
      await screen.findByText(`${labels}.editHeader`)

      expect(
        screen.queryByLabelText(`${labels}.removeImage`),
      ).not.toBeInTheDocument()
    })

    it('should show the bundle again when the dialog opens, not what was typed before', async () => {
      const view = renderDialog(bundle)
      await screen.findByText(`${labels}.editHeader`)
      await type(getField('name'), 'Fanta')
      await userEvent.click(getRemoveButtons()[0])
      await userEvent.click(getField('removeImage'))

      await view.rerender({ modelValue: false })
      await view.rerender({ modelValue: true })

      expect(getField('name')).toHaveValue('Menü')
      expect(getItemSelects()).toHaveLength(2)
      expect(getField('removeImage')).not.toBeChecked()
    })

    it('should add a bundle from an empty form after editing one', async () => {
      const view = renderDialog(bundle)
      await screen.findByText(`${labels}.editHeader`)
      await view.rerender({ modelValue: false })

      await view.rerender({ modelValue: true, data: null })

      expect(await screen.findByText(`${labels}.header`)).toBeVisible()
      expect(getField('name')).toHaveValue('')
      expect(getItemSelects()).toHaveLength(1)
    })
  })
})
