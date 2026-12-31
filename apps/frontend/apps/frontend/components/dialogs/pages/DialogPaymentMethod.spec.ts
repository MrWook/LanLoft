// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import { type AdminPaymentMethod } from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import { PaymentMethodKind } from '@repo/shared/src/api/general/orders/orderTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogPaymentMethod from './DialogPaymentMethod.vue'

const { apiSavePaymentMethod } = vi.hoisted(() => ({
  apiSavePaymentMethod: vi.fn(),
}))
vi.mock('~/composables/pages/admin/useOrderCatalogAdmin', () => ({
  default: () => ({ apiSavePaymentMethod }),
}))

const paymentMethod: AdminPaymentMethod = {
  id: 2,
  name: 'Bar',
  isActive: true,
  kind: PaymentMethodKind.MANUAL,
}

const texts = 'pages.ordersAdmin'
const labels = `${texts}.paymentMethods`
const getField = (name: string) => screen.getByLabelText(`${labels}.${name}`)
const getSubmit = (name = 'form.submit') => screen.getByRole('button', { name })

const renderDialog = (
  data: AdminPaymentMethod | null = null,
  modelValue = true,
) => renderComponent(DialogPaymentMethod, { props: { modelValue, data } })

const type = async (name: string, value: string) => {
  const field = getField(name)
  await userEvent.clear(field)
  if (value) {
    await userEvent.type(field, value)
  }
}
const submit = async (name?: string) => {
  await userEvent.click(getSubmit(name))
}

describe('DialogPaymentMethod', () => {
  beforeEach(() => {
    apiSavePaymentMethod.mockReset().mockResolvedValue({ id: 4 })
  })

  describe('adding', () => {
    it('should open an empty form for a payment method that is active', async () => {
      renderDialog()

      expect(await screen.findByText(`${labels}.header`)).toBeInTheDocument()
      expect(getField('name')).toHaveValue('')
      expect(getField('isActive')).toBeChecked()
      expect(getSubmit()).toBeVisible()
    })

    it('should limit the name to what the backend stores', async () => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      expect(getField('name')).toHaveAttribute('maxlength', '191')
    })

    it('should create the payment method with its name and whether it is active', async () => {
      const view = renderDialog()
      await screen.findByText(`${labels}.header`)

      await type('name', 'Bar')
      await submit()

      expect(apiSavePaymentMethod).toHaveBeenCalledExactlyOnceWith(
        { name: 'Bar', isActive: true, kind: PaymentMethodKind.MANUAL },
        undefined,
      )
      expect(view.emitted('saved')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should send a payment method that is switched off', async () => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      await type('name', 'Bar')
      await userEvent.click(getField('isActive'))
      await submit()

      expect(apiSavePaymentMethod).toHaveBeenCalledExactlyOnceWith(
        { name: 'Bar', isActive: false, kind: PaymentMethodKind.MANUAL },
        undefined,
      )
    })

    it('should send the name without the spaces around it', async () => {
      renderDialog()
      await screen.findByText(`${labels}.header`)

      await type('name', '  Bar ')
      await submit()

      expect(apiSavePaymentMethod).toHaveBeenCalledExactlyOnceWith(
        { name: 'Bar', isActive: true, kind: PaymentMethodKind.MANUAL },
        undefined,
      )
    })

    it('should start the next payment method from an empty form', async () => {
      const view = renderDialog()
      await screen.findByText(`${labels}.header`)
      await type('name', 'Bar')
      await userEvent.click(getField('isActive'))
      await submit()

      await view.rerender({ modelValue: false })
      await view.rerender({ modelValue: true })

      expect(getField('name')).toHaveValue('')
      expect(getField('isActive')).toBeChecked()
    })

    it('should stay open and keep the input when saving fails', async () => {
      apiSavePaymentMethod.mockResolvedValue(null)
      const view = renderDialog()
      await screen.findByText(`${labels}.header`)

      await type('name', 'Bar')
      await submit()

      expect(apiSavePaymentMethod).toHaveBeenCalledOnce()
      expect(view.emitted('saved')).toBeUndefined()
      expect(view.emitted('update:modelValue')).toBeUndefined()
      expect(getField('name')).toHaveValue('Bar')
    })

    it('should not save twice while the first request is on its way', async () => {
      let answer: (value: { id: number }) => void = () => undefined
      apiSavePaymentMethod.mockReturnValue(
        // eslint-disable-next-line compat/compat
        new Promise((resolve) => {
          answer = resolve
        }),
      )
      renderDialog()
      await screen.findByText(`${labels}.header`)
      await type('name', 'Bar')

      await submit()
      await submit()

      expect(apiSavePaymentMethod).toHaveBeenCalledOnce()
      expect(getSubmit()).toBeDisabled()

      answer({ id: 4 })
      await flushPromises()
    })
  })

  describe('validation', () => {
    it.each(['', '   '])('should not take the name "%s"', async (name) => {
      const view = renderDialog()
      await screen.findByText(`${labels}.header`)

      await type('name', name)
      await submit()

      expect(
        await screen.findByText(`${texts}.validation.required`),
      ).toBeInTheDocument()
      expect(apiSavePaymentMethod).not.toHaveBeenCalled()
      expect(view.emitted('saved')).toBeUndefined()
    })
  })

  describe('editing', () => {
    it('should fill the form from the payment method', async () => {
      renderDialog({ ...paymentMethod, isActive: false })

      expect(await screen.findByText(`${labels}.editHeader`)).toBeVisible()
      expect(getField('name')).toHaveValue('Bar')
      expect(getField('isActive')).not.toBeChecked()
      expect(getSubmit('form.edit')).toBeVisible()
    })

    it('should change the payment method by its id', async () => {
      const view = renderDialog(paymentMethod)
      await screen.findByText(`${labels}.editHeader`)

      await type('name', 'Bargeld')
      await submit('form.edit')

      expect(apiSavePaymentMethod).toHaveBeenCalledExactlyOnceWith(
        { name: 'Bargeld', isActive: true, kind: PaymentMethodKind.MANUAL },
        2,
      )
      expect(view.emitted('saved')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should keep the kind of the payment method when it is changed', async () => {
      renderDialog({ ...paymentMethod, kind: PaymentMethodKind.BALANCE })
      await screen.findByText(`${labels}.editHeader`)

      await type('name', 'Guthaben')
      await submit('form.edit')

      expect(apiSavePaymentMethod).toHaveBeenCalledExactlyOnceWith(
        { name: 'Guthaben', isActive: true, kind: PaymentMethodKind.BALANCE },
        2,
      )
    })

    it('should stay open and keep the input when saving fails', async () => {
      apiSavePaymentMethod.mockResolvedValue(null)
      const view = renderDialog(paymentMethod)
      await screen.findByText(`${labels}.editHeader`)

      await type('name', 'Bargeld')
      await submit('form.edit')

      expect(view.emitted('saved')).toBeUndefined()
      expect(view.emitted('update:modelValue')).toBeUndefined()
      expect(getField('name')).toHaveValue('Bargeld')
    })

    it('should show the payment method again when the dialog opens, not what was typed before', async () => {
      const view = renderDialog(paymentMethod)
      await screen.findByText(`${labels}.editHeader`)
      await type('name', 'Bargeld')

      await view.rerender({ modelValue: false })
      await view.rerender({ modelValue: true })

      expect(getField('name')).toHaveValue('Bar')
    })

    it('should add a payment method from an empty form after editing one', async () => {
      const view = renderDialog(paymentMethod)
      await screen.findByText(`${labels}.editHeader`)
      await view.rerender({ modelValue: false })

      await view.rerender({ modelValue: true, data: null })

      expect(await screen.findByText(`${labels}.header`)).toBeVisible()
      expect(getField('name')).toHaveValue('')
    })
  })
})
