// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogFoodRunMenuItem from './DialogFoodRunMenuItem.vue'

const labels = 'pages.foodRuns.dialog'

const submit = async (name = 'form.submit') => {
  await userEvent.click(screen.getByRole('button', { name }))
}

describe('DialogFoodRunMenuItem', () => {
  const onSave = vi.fn()
  const onEdit = vi.fn()

  beforeEach(() => {
    onSave.mockReset().mockResolvedValue(true)
    onEdit.mockReset().mockResolvedValue(true)
  })

  it('adds a dish with its price in cents and closes', async () => {
    const view = renderComponent(DialogFoodRunMenuItem, {
      props: { modelValue: true, data: null, onSave, onEdit },
    })

    await userEvent.type(
      screen.getByLabelText(`${labels}.itemName`),
      ' Funghi ',
    )
    await userEvent.type(screen.getByLabelText(`${labels}.itemPrice`), '9,50')
    await submit()

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith({ name: 'Funghi', price: 950 })
    })
    expect(onEdit).not.toHaveBeenCalled()
    expect(view.emitted('update:modelValue')).toEqual([[false]])
  })

  it('refuses a price that is no amount', async () => {
    renderComponent(DialogFoodRunMenuItem, {
      props: { modelValue: true, data: null, onSave, onEdit },
    })

    await userEvent.type(screen.getByLabelText(`${labels}.itemName`), 'Funghi')
    await userEvent.type(screen.getByLabelText(`${labels}.itemPrice`), 'abc')
    await submit()

    expect(await screen.findByText(`${labels}.priceInvalid`)).toBeTruthy()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('edits a dish from its saved values and stays open when the save fails', async () => {
    onEdit.mockResolvedValue(false)
    const view = renderComponent(DialogFoodRunMenuItem, {
      props: {
        modelValue: true,
        data: { id: 11, name: 'Margherita', price: 950, addedByUserId: 3 },
        onSave,
        onEdit,
      },
    })

    expect(screen.getByLabelText(`${labels}.itemName`)).toHaveValue(
      'Margherita',
    )
    expect(screen.getByLabelText(`${labels}.itemPrice`)).toHaveValue('9.50')
    await userEvent.type(screen.getByLabelText(`${labels}.itemName`), ' XL')
    await submit('form.edit')

    await waitFor(() => {
      expect(onEdit).toHaveBeenCalledWith({
        name: 'Margherita XL',
        price: 950,
      })
    })
    expect(onSave).not.toHaveBeenCalled()
    expect(view.emitted('update:modelValue')).toBeUndefined()
  })
})
