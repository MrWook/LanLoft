// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import type { AdminOrderItem } from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogOrderItem from './DialogOrderItem.vue'

const { apiSaveItem, apiSetImage, apiRemoveImage } = vi.hoisted(() => ({
  apiSaveItem: vi.fn(),
  apiSetImage: vi.fn(),
  apiRemoveImage: vi.fn(),
}))
vi.mock('~/composables/pages/admin/useOrderCatalogAdmin', () => ({
  default: () => ({ apiSaveItem, apiSetImage, apiRemoveImage }),
}))

const item: AdminOrderItem = {
  id: 3,
  name: 'Cola',
  description: '0,5 l',
  price: 250,
  stock: 12,
  minStock: null,
  restockAlertedAt: null,
  imagePath: '/files/cola.png',
  tagIds: [],
  isActive: true,
}
const image = new File(['image'], 'cola.png', { type: 'image/png' })

const texts = 'pages.ordersAdmin'
const labels = `${texts}.items`
const getField = (name: string) => screen.getByLabelText(`${labels}.${name}`)
const getSubmit = (name = 'form.submit') => screen.getByRole('button', { name })

const renderDialog = (data: AdminOrderItem | null = null, modelValue = true) =>
  renderComponent(DialogOrderItem, { props: { modelValue, data } })

const type = async (name: string, value: string) => {
  const field = getField(name)
  await userEvent.clear(field)
  if (value) {
    await userEvent.type(field, value)
  }
}
// the tags are chosen from the open list of the autocomplete
const chooseTag = async (key: string) => {
  await userEvent.click(
    screen.getByRole('combobox', { name: 'pages.ordersAdmin.items.tags' }),
  )
  await userEvent.click(await screen.findByText(`pages.orders.tags.${key}`))
}
const submit = async (name?: string) => {
  await userEvent.click(getSubmit(name))
}
// the smallest form the dialog accepts
const fillRequired = async () => {
  await type('name', 'Cola')
  await type('price', '2.5')
}

describe('DialogOrderItem', () => {
  beforeEach(() => {
    // a new item gets its id from the backend, a changed one keeps its own
    apiSaveItem
      .mockReset()
      .mockImplementation(async (_body: unknown, id?: number) => ({
        id: id ?? 7,
      }))
    apiSetImage.mockReset().mockResolvedValue({ imagePath: '/files/new.png' })
    apiRemoveImage.mockReset().mockResolvedValue({ imagePath: null })
  })

  describe('adding', () => {
    it('should open an empty form for an item on offer', async () => {
      renderDialog()

      expect(await screen.findByText(`${labels}.header`)).toBeInTheDocument()
      expect(getField('name')).toHaveValue('')
      expect(getField('description')).toHaveValue('')
      expect(getField('price')).toHaveValue('')
      expect(getField('stock')).toHaveValue(null)
      expect(getField('isActive')).toBeChecked()
      expect(getSubmit()).toBeVisible()
    })

    it('should explain what an empty stock and a stock of 0 mean', async () => {
      renderDialog()

      expect(await screen.findByText(`${labels}.stockHint`)).toBeVisible()
    })

    // a number field drops a comma, which a German keyboard types for cents
    it('should take the price as decimal text and a stock from 0', async () => {
      renderDialog()

      const price = await screen.findByLabelText(`${labels}.price`)
      expect(price).not.toHaveAttribute('type', 'number')
      expect(price).toHaveAttribute('inputmode', 'decimal')
      expect(getField('stock')).toHaveAttribute('min', '0')
    })

    it('should only accept the images the shop can show', async () => {
      renderDialog()

      expect(await screen.findByLabelText(`${labels}.image`)).toHaveAttribute(
        'accept',
        'image/png,image/jpeg,image/webp',
      )
    })

    it('should offer no removal of an image there is none of', async () => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      expect(
        screen.queryByLabelText(`${labels}.removeImage`),
      ).not.toBeInTheDocument()
    })

    it('should limit the name and the description to what the backend stores', async () => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      expect(getField('name')).toHaveAttribute('maxlength', '191')
      expect(getField('description')).toHaveAttribute('maxlength', '1000')
    })
  })

  describe('saving', () => {
    it('should create the item with the price in cents and no image request', async () => {
      const view = renderDialog()
      await screen.findByText(`${labels}.header`)

      await type('name', 'Cola')
      await type('description', '0,5 l')
      await type('price', '2.5')
      await type('stock', '12')
      await submit()

      expect(apiSaveItem).toHaveBeenCalledExactlyOnceWith(
        {
          name: 'Cola',
          description: '0,5 l',
          price: 250,
          stock: 12,
          minStock: null,
          tagIds: [],
          isActive: true,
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
      ['0.29', 29],
      ['1.15', 115],
      ['0', 0],
      ['1000', 100000],
    ])('should send %s euros as %i cents', async (euros, cents) => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      await type('name', 'Cola')
      await type('price', euros)
      await submit()

      expect(apiSaveItem).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ price: cents }),
        undefined,
      )
    })

    // an empty stock is unlimited, 0 is sold out
    it.each([
      ['', null],
      ['0', 0],
      ['12', 12],
      ['100000', 100000],
    ])('should send the stock "%s" as %s', async (stock, sent) => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      await fillRequired()
      await type('stock', stock)
      await submit()

      expect(apiSaveItem).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ stock: sent }),
        undefined,
      )
    })

    it('should send the name and the description without the spaces around them', async () => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      await type('name', '  Cola ')
      await type('description', ' 0,5 l  ')
      await type('price', '2.5')
      await submit()

      expect(apiSaveItem).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ name: 'Cola', description: '0,5 l' }),
        undefined,
      )
    })

    it('should send an item that is switched off', async () => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      await fillRequired()
      await userEvent.click(getField('isActive'))
      await submit()

      expect(apiSaveItem).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ isActive: false }),
        undefined,
      )
    })

    it('should send the tags that were chosen', async () => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      await fillRequired()
      await chooseTag('vegan')
      await chooseTag('milk')
      await submit()

      expect(apiSaveItem).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ tagIds: [2, 11] }),
        undefined,
      )
    })

    it('should set the image of the new item after the item was saved', async () => {
      const view = renderDialog()
      await screen.findByText(`${labels}.header`)

      await fillRequired()
      await userEvent.upload(getField('image'), image)
      await submit()

      expect(apiSetImage).toHaveBeenCalledExactlyOnceWith('items', 7, image)
      expect(apiSaveItem.mock.invocationCallOrder[0]).toBeLessThan(
        apiSetImage.mock.invocationCallOrder[0],
      )
      expect(apiRemoveImage).not.toHaveBeenCalled()
      expect(view.emitted('saved')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should start the next item from an empty form', async () => {
      const view = renderDialog()
      await screen.findByText(`${labels}.header`)
      await fillRequired()
      await submit()

      await view.rerender({ modelValue: false })
      await view.rerender({ modelValue: true })

      expect(getField('name')).toHaveValue('')
      expect(getField('price')).toHaveValue('')
      expect(getField('isActive')).toBeChecked()
    })

    it('should stay open and keep the input when saving fails', async () => {
      apiSaveItem.mockResolvedValue(null)
      const view = renderDialog()
      await screen.findByText(`${labels}.header`)

      await fillRequired()
      await userEvent.upload(getField('image'), image)
      await submit()

      expect(apiSaveItem).toHaveBeenCalledOnce()
      expect(apiSetImage).not.toHaveBeenCalled()
      expect(apiRemoveImage).not.toHaveBeenCalled()
      expect(view.emitted('saved')).toBeUndefined()
      expect(view.emitted('update:modelValue')).toBeUndefined()
      expect(getField('name')).toHaveValue('Cola')
      expect(getField('price')).toHaveValue('2.5')
    })

    it('should report the saved item and close when only the image fails', async () => {
      apiSetImage.mockResolvedValue(null)
      const view = renderDialog()
      await screen.findByText(`${labels}.header`)

      await fillRequired()
      await userEvent.upload(getField('image'), image)
      await submit()

      expect(apiSetImage).toHaveBeenCalledOnce()
      expect(view.emitted('saved')).toHaveLength(1)
      // closed, so a second try can't add the item twice
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should not save twice while the first request is on its way', async () => {
      let answer: (value: { id: number }) => void = () => undefined
      apiSaveItem.mockReturnValue(
        new Promise((resolve) => {
          answer = resolve
        }),
      )
      renderDialog()
      await screen.findByText(`${labels}.header`)
      await fillRequired()

      await submit()
      await submit()

      expect(apiSaveItem).toHaveBeenCalledOnce()
      expect(getSubmit()).toBeDisabled()

      answer({ id: 7 })
      await flushPromises()
    })
  })

  describe('validation', () => {
    it('should not save an empty form', async () => {
      const view = renderDialog()
      await screen.findByText(`${labels}.header`)

      await submit()

      expect(
        await screen.findAllByText('form.validation.required'),
      ).toHaveLength(2)
      expect(apiSaveItem).not.toHaveBeenCalled()
      expect(view.emitted('saved')).toBeUndefined()
    })

    it('should not take a name of spaces', async () => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      await type('name', '   ')
      await type('price', '2.5')
      await submit()

      expect(
        await screen.findByText('form.validation.required'),
      ).toBeInTheDocument()
      expect(apiSaveItem).not.toHaveBeenCalled()
    })

    it.each(['-1', '1000.01', '2.555', '1001'])(
      'should refuse the price %s',
      async (price) => {
        renderDialog()
        await screen.findByText(`${labels}.header`)

        await type('name', 'Cola')
        await type('price', price)
        await submit()

        expect(apiSaveItem).not.toHaveBeenCalled()
        expect(useI18n().t).toHaveBeenCalledWith(
          `${texts}.validation.priceInvalid`,
          { min: 0, max: 1000 },
        )
      },
    )

    it.each(['-1', '100001', '1.5'])(
      'should refuse the stock %s',
      async (stock) => {
        renderDialog()
        await screen.findByText(`${labels}.header`)

        await fillRequired()
        await type('stock', stock)
        await submit()

        expect(apiSaveItem).not.toHaveBeenCalled()
        expect(useI18n().t).toHaveBeenCalledWith(
          `${texts}.validation.stockInvalid`,
          { min: 0, max: 100000 },
        )
      },
    )
  })

  describe('editing', () => {
    it('should fill the form from the item, the price in euros', async () => {
      renderDialog(item)

      expect(await screen.findByText(`${labels}.editHeader`)).toBeVisible()
      expect(getField('name')).toHaveValue('Cola')
      expect(getField('description')).toHaveValue('0,5 l')
      expect(getField('price')).toHaveValue('2.50')
      expect(getField('stock')).toHaveValue(12)
      expect(getField('isActive')).toBeChecked()
      expect(getSubmit('form.edit')).toBeVisible()
    })

    it('should show an unlimited stock as an empty field and a sold out one as 0', async () => {
      const view = renderDialog({ ...item, stock: null })
      await screen.findByText(`${labels}.editHeader`)

      expect(getField('stock')).toHaveValue(null)

      await view.rerender({ modelValue: false })
      await view.rerender({ modelValue: false, data: { ...item, stock: 0 } })
      await view.rerender({ modelValue: true })

      expect(getField('stock')).toHaveValue(0)
    })

    it('should show an item that is switched off', async () => {
      renderDialog({ ...item, isActive: false })

      await screen.findByText(`${labels}.editHeader`)

      expect(getField('isActive')).not.toBeChecked()
    })

    it('should change the item by its id', async () => {
      const view = renderDialog(item)
      await screen.findByText(`${labels}.editHeader`)

      await type('price', '3')
      await type('stock', '')
      await submit('form.edit')

      expect(apiSaveItem).toHaveBeenCalledExactlyOnceWith(
        {
          name: 'Cola',
          description: '0,5 l',
          price: 300,
          stock: null,
          minStock: null,
          tagIds: [],
          isActive: true,
          loadedStock: 12,
        },
        3,
      )
      expect(apiSetImage).not.toHaveBeenCalled()
      expect(apiRemoveImage).not.toHaveBeenCalled()
      expect(view.emitted('saved')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should preselect the tags of the item', async () => {
      renderDialog({ ...item, tagIds: [2, 11] })
      await screen.findByText(`${labels}.editHeader`)

      expect(screen.getByText('pages.orders.tags.vegan')).toBeVisible()
      expect(screen.getByText('pages.orders.tags.milk')).toBeVisible()
      expect(screen.queryByText('pages.orders.tags.vegetarian')).toBeNull()
    })

    it('should send the tags of the item as loaded', async () => {
      renderDialog({ ...item, tagIds: [2, 11] })
      await screen.findByText(`${labels}.editHeader`)

      await submit('form.edit')

      expect(apiSaveItem).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ tagIds: [2, 11] }),
        3,
      )
    })

    // orders and restocks change the stock while the dialog is open, the server keeps theirs for a stock left alone
    it('should send the stock the form was loaded with, not the one of a refreshed item', async () => {
      const view = renderDialog(item)
      await screen.findByText(`${labels}.editHeader`)

      await view.rerender({ data: { ...item, stock: 9 } })
      await type('price', '3')
      await submit('form.edit')

      expect(apiSaveItem).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ stock: 12, loadedStock: 12 }),
        3,
      )
    })

    it('should load the stock again when the dialog opens again', async () => {
      const view = renderDialog(item, false)
      await view.rerender({ data: { ...item, stock: 9 } })
      await view.rerender({ modelValue: true })
      await screen.findByText(`${labels}.editHeader`)

      await submit('form.edit')

      expect(apiSaveItem).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ stock: 9, loadedStock: 9 }),
        3,
      )
    })

    it('should send the minimum stock of the field', async () => {
      renderDialog(item)
      await screen.findByText(`${labels}.editHeader`)

      await type('minStock', '10')
      await submit('form.edit')

      expect(apiSaveItem).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ minStock: 10 }),
        3,
      )
    })

    it('should send null for an empty minimum stock', async () => {
      renderDialog({ ...item, minStock: 10 })
      await screen.findByText(`${labels}.editHeader`)
      expect(getField('minStock')).toHaveValue(10)

      await type('minStock', '')
      await submit('form.edit')

      expect(apiSaveItem).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ minStock: null }),
        3,
      )
    })

    it('should not send a minimum stock the rules refuse', async () => {
      renderDialog(item)
      await screen.findByText(`${labels}.editHeader`)

      await type('minStock', '1.5')
      await submit('form.edit')

      expect(apiSaveItem).not.toHaveBeenCalled()
    })

    it('should replace the image of the item', async () => {
      renderDialog(item)
      await screen.findByText(`${labels}.editHeader`)

      await userEvent.upload(getField('image'), image)
      await submit('form.edit')

      expect(apiSaveItem).toHaveBeenCalledOnce()
      expect(apiSetImage).toHaveBeenCalledExactlyOnceWith('items', 3, image)
    })

    it('should remove the image when asked to', async () => {
      const view = renderDialog(item)
      await screen.findByText(`${labels}.editHeader`)

      expect(getField('removeImage')).not.toBeChecked()
      await userEvent.click(getField('removeImage'))
      await submit('form.edit')

      expect(apiRemoveImage).toHaveBeenCalledExactlyOnceWith('items', 3)
      expect(apiSetImage).not.toHaveBeenCalled()
      expect(apiSaveItem.mock.invocationCallOrder[0]).toBeLessThan(
        apiRemoveImage.mock.invocationCallOrder[0],
      )
      expect(view.emitted('saved')).toHaveLength(1)
    })

    it('should keep the image when it is not asked to remove it', async () => {
      renderDialog(item)
      await screen.findByText(`${labels}.editHeader`)

      await submit('form.edit')

      expect(apiRemoveImage).not.toHaveBeenCalled()
    })

    it('should set a chosen image instead of removing the old one', async () => {
      renderDialog(item)
      await screen.findByText(`${labels}.editHeader`)

      await userEvent.click(getField('removeImage'))
      await userEvent.upload(getField('image'), image)
      expect(getField('removeImage')).toBeDisabled()
      await submit('form.edit')

      expect(apiSetImage).toHaveBeenCalledExactlyOnceWith('items', 3, image)
      expect(apiRemoveImage).not.toHaveBeenCalled()
    })

    it('should offer no removal for an item without an image', async () => {
      renderDialog({ ...item, imagePath: null })
      await screen.findByText(`${labels}.editHeader`)

      expect(
        screen.queryByLabelText(`${labels}.removeImage`),
      ).not.toBeInTheDocument()
    })

    it('should stay open and keep the input when saving fails', async () => {
      apiSaveItem.mockResolvedValue(null)
      const view = renderDialog(item)
      await screen.findByText(`${labels}.editHeader`)

      await userEvent.click(getField('removeImage'))
      await type('name', 'Fanta')
      await submit('form.edit')

      expect(apiRemoveImage).not.toHaveBeenCalled()
      expect(view.emitted('saved')).toBeUndefined()
      expect(view.emitted('update:modelValue')).toBeUndefined()
      expect(getField('name')).toHaveValue('Fanta')
    })

    it('should show the item again when the dialog opens, not what was typed before', async () => {
      const view = renderDialog(item)
      await screen.findByText(`${labels}.editHeader`)
      await type('name', 'Fanta')
      await userEvent.click(getField('removeImage'))

      await view.rerender({ modelValue: false })
      await view.rerender({ modelValue: true })

      expect(getField('name')).toHaveValue('Cola')
      expect(getField('removeImage')).not.toBeChecked()
    })

    it('should fill the form from the next item the dialog opens for', async () => {
      const view = renderDialog(item)
      await screen.findByText(`${labels}.editHeader`)
      await view.rerender({ modelValue: false })

      await view.rerender({
        modelValue: true,
        data: { ...item, id: 4, name: 'Fanta', price: 300 },
      })

      expect(getField('name')).toHaveValue('Fanta')
      expect(getField('price')).toHaveValue('3.00')
    })

    it('should add an item from an empty form after editing one', async () => {
      const view = renderDialog(item)
      await screen.findByText(`${labels}.editHeader`)
      await view.rerender({ modelValue: false })

      await view.rerender({ modelValue: true, data: null })

      expect(await screen.findByText(`${labels}.header`)).toBeVisible()
      expect(getField('name')).toHaveValue('')
      expect(getField('price')).toHaveValue('')
    })
  })
})
