// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogBalanceBooking from './DialogBalanceBooking.vue'

const { apiBook } = vi.hoisted(() => ({ apiBook: vi.fn() }))
vi.mock('~/composables/pages/admin/useOrderCounter', () => ({
  default: () => ({ apiBook }),
}))

const counter = 'pages.ordersAdmin.counter'
const amountInvalid = 'pages.ordersAdmin.validation.amountInvalid'

const renderDialog = (
  props: {
    modelValue?: boolean
    kind?: 'topUp' | 'payout'
    balance?: number
  } = {},
) =>
  renderComponent(DialogBalanceBooking, {
    props: {
      modelValue: true,
      kind: 'topUp',
      userId: 5,
      balance: 1250,
      ...props,
    },
  })

const getAmount = () => screen.getByLabelText(`${counter}.amount`)
const getSubmit = (kind: 'topUp' | 'payout' = 'topUp') =>
  screen.getByRole('button', { name: `${counter}.${kind}` })
const typeAmount = async (euros: string) => {
  await userEvent.clear(getAmount())
  if (euros) {
    await userEvent.type(getAmount(), euros)
  }
}
const submit = async (kind: 'topUp' | 'payout' = 'topUp') => {
  await userEvent.click(getSubmit(kind))
  await flushPromises()
}

describe('DialogBalanceBooking', () => {
  beforeEach(() => {
    apiBook.mockReset().mockResolvedValue({ balance: 3250 })
  })

  describe('topping up', () => {
    it('should be titled and start without an amount', async () => {
      renderDialog()

      expect(
        await screen.findByText(`${counter}.topUp`, { selector: 'h2' }),
      ).toBeInTheDocument()
      expect(getAmount()).toHaveValue('')
    })

    it('should show the balance now and what it will be afterwards', async () => {
      renderDialog()
      await screen.findByLabelText(`${counter}.amount`)

      expect(screen.getByTestId('balance-booking-now')).toHaveTextContent(
        `${counter}.balanceNow`,
      )
      expect(
        screen.queryByTestId('balance-booking-after'),
      ).not.toBeInTheDocument()

      await typeAmount('20')

      expect(screen.getByTestId('balance-booking-after')).toHaveTextContent(
        `${counter}.balanceAfter`,
      )
    })

    // a German keyboard types a comma
    it('should take a comma as the decimal separator', async () => {
      renderDialog()
      await screen.findByLabelText(`${counter}.amount`)

      await typeAmount('12,34')
      await submit()

      expect(apiBook).toHaveBeenCalledExactlyOnceWith(5, 'topUp', 1234)
    })

    it('should offer the presets 5, 10, 20 and 50 €', async () => {
      renderDialog()
      await screen.findByLabelText(`${counter}.amount`)

      expect(
        screen
          .getAllByTestId(/^balance-booking-preset-/)
          .map((preset) => preset.textContent.trim()),
      ).toEqual(['currency 5', 'currency 10', 'currency 20', 'currency 50'])
    })

    it('should send the 10 € preset as 1000 cents', async () => {
      const view = renderDialog()
      await screen.findByLabelText(`${counter}.amount`)

      await userEvent.click(screen.getByTestId('balance-booking-preset-1000'))
      expect(getAmount()).toHaveValue('10.00')
      await submit()

      expect(apiBook).toHaveBeenCalledExactlyOnceWith(5, 'topUp', 1000)
      expect(view.emitted('booked')).toEqual([[3250]])
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    it('should send a free amount in cents', async () => {
      renderDialog()
      await screen.findByLabelText(`${counter}.amount`)

      await typeAmount('12.34')
      await submit()

      expect(apiBook).toHaveBeenCalledExactlyOnceWith(5, 'topUp', 1234)
    })

    it('should take up to 500 € at once', async () => {
      renderDialog()
      await screen.findByLabelText(`${counter}.amount`)

      await typeAmount('500')
      await submit()

      expect(apiBook).toHaveBeenCalledExactlyOnceWith(5, 'topUp', 50000)
    })

    it.each([['500.01'], ['0'], ['1.234'], ['']])(
      'should refuse the amount "%s"',
      async (euros) => {
        const view = renderDialog()
        await screen.findByLabelText(`${counter}.amount`)

        await typeAmount(euros)
        await submit()

        expect(
          await screen.findByText(
            euros === '' ? 'form.validation.required' : amountInvalid,
          ),
        ).toBeInTheDocument()
        expect(apiBook).not.toHaveBeenCalled()
        expect(view.emitted('booked')).toBeUndefined()
      },
    )

    it('should name the limits of a top-up in the error', async () => {
      renderDialog()
      await screen.findByLabelText(`${counter}.amount`)

      await typeAmount('500.01')
      await submit()

      expect(useI18n().t).toHaveBeenCalledWith(amountInvalid, {
        min: 'currency 0.01',
        max: 'currency 500',
      })
    })
  })

  describe('paying out', () => {
    // a slip of the save button hands out no more than was typed
    it('should be titled and start without an amount', async () => {
      renderDialog({ kind: 'payout' })

      expect(
        await screen.findByText(`${counter}.payout`, { selector: 'h2' }),
      ).toBeInTheDocument()
      expect(getAmount()).toHaveValue('')
      expect(
        screen.queryByTestId(/^balance-booking-preset-/),
      ).not.toBeInTheDocument()
    })

    it('should pay out the whole balance with its button', async () => {
      renderDialog({ kind: 'payout' })
      await screen.findByLabelText(`${counter}.amount`)

      await userEvent.click(screen.getByTestId('balance-booking-payout-all'))
      expect(getAmount()).toHaveValue('12.50')
      await submit('payout')

      expect(apiBook).toHaveBeenCalledExactlyOnceWith(5, 'payout', 1250)
    })

    it('should not offer the whole balance of an empty account', async () => {
      renderDialog({ kind: 'payout', balance: 0 })
      await screen.findByLabelText(`${counter}.amount`)

      expect(screen.getByTestId('balance-booking-payout-all')).toBeDisabled()
    })

    it('should show what is left after the payout', async () => {
      renderDialog({ kind: 'payout' })
      await screen.findByLabelText(`${counter}.amount`)

      await typeAmount('2.5')
      expect(screen.getByTestId('balance-booking-after')).toBeInTheDocument()

      // more than the balance has no after
      await typeAmount('12.51')
      expect(
        screen.queryByTestId('balance-booking-after'),
      ).not.toBeInTheDocument()
    })

    it('should pay out a part of the balance', async () => {
      renderDialog({ kind: 'payout' })
      await screen.findByLabelText(`${counter}.amount`)

      await typeAmount('2.5')
      await submit('payout')

      expect(apiBook).toHaveBeenCalledExactlyOnceWith(5, 'payout', 250)
    })

    it('should refuse more than the balance and name it as the limit', async () => {
      renderDialog({ kind: 'payout' })
      await screen.findByLabelText(`${counter}.amount`)

      await typeAmount('12.51')
      await submit('payout')

      expect(await screen.findByText(amountInvalid)).toBeInTheDocument()
      expect(useI18n().t).toHaveBeenCalledWith(amountInvalid, {
        min: 'currency 0.01',
        max: 'currency 12.5',
      })
      expect(apiBook).not.toHaveBeenCalled()
    })

    // more than one booking may take
    it('should pay out at most 500 € of a larger balance with the button for the whole balance', async () => {
      renderDialog({ kind: 'payout', balance: 60000 })
      await screen.findByLabelText(`${counter}.amount`)

      await userEvent.click(screen.getByTestId('balance-booking-payout-all'))
      expect(getAmount()).toHaveValue('500.00')
      await submit('payout')

      expect(apiBook).toHaveBeenCalledExactlyOnceWith(5, 'payout', 50000)
    })

    it('should offer the balance it has when the dialog opens', async () => {
      const view = renderDialog({ kind: 'payout', modelValue: false })

      await view.rerender({ modelValue: true, balance: 800 })
      await userEvent.click(screen.getByTestId('balance-booking-payout-all'))

      expect(getAmount()).toHaveValue('8.00')
    })
  })

  it('should stay open and keep the amount when the booking is refused', async () => {
    apiBook.mockResolvedValue(null)
    const view = renderDialog()
    await screen.findByLabelText(`${counter}.amount`)

    await typeAmount('20')
    await submit()

    expect(apiBook).toHaveBeenCalledOnce()
    expect(view.emitted('booked')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect(getAmount()).toHaveValue('20')
  })

  it('should not book twice while the first request is on its way', async () => {
    let answer: (value: { balance: number }) => void = () => undefined
    apiBook.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve
      }),
    )
    const view = renderDialog()
    await screen.findByLabelText(`${counter}.amount`)
    await typeAmount('20')

    await userEvent.click(getSubmit())
    await userEvent.click(getSubmit())

    expect(apiBook).toHaveBeenCalledOnce()
    expect(getSubmit()).toBeDisabled()

    answer({ balance: 3250 })
    await flushPromises()

    expect(view.emitted('booked')).toEqual([[3250]])
  })

  it('should start the next top-up without an amount', async () => {
    const view = renderDialog()
    await screen.findByLabelText(`${counter}.amount`)
    await typeAmount('20')
    await submit()

    await view.rerender({ modelValue: false })
    await view.rerender({ modelValue: true })

    expect(getAmount()).toHaveValue('')
  })
})
