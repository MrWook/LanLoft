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
      expect(getAmount()).toHaveValue(null)
    })

    it('should offer the presets 5, 10, 20 and 50 €', async () => {
      renderDialog()
      await screen.findByLabelText(`${counter}.amount`)

      expect(
        screen
          .getAllByTestId(/^balance-booking-preset-/)
          .map((preset) => preset.textContent?.trim()),
      ).toEqual(['currency 5', 'currency 10', 'currency 20', 'currency 50'])
    })

    it('should send the 10 € preset as 1000 cents', async () => {
      const view = renderDialog()
      await screen.findByLabelText(`${counter}.amount`)

      await userEvent.click(screen.getByTestId('balance-booking-preset-1000'))
      expect(getAmount()).toHaveValue(10)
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
            euros === ''
              ? 'pages.ordersAdmin.validation.required'
              : amountInvalid,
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
    it('should be titled and start with the whole balance', async () => {
      renderDialog({ kind: 'payout' })

      expect(
        await screen.findByText(`${counter}.payout`, { selector: 'h2' }),
      ).toBeInTheDocument()
      expect(getAmount()).toHaveValue(12.5)
      expect(
        screen.queryByTestId(/^balance-booking-preset-/),
      ).not.toBeInTheDocument()
    })

    it('should pay out the whole balance', async () => {
      renderDialog({ kind: 'payout' })
      await screen.findByLabelText(`${counter}.amount`)

      await submit('payout')

      expect(apiBook).toHaveBeenCalledExactlyOnceWith(5, 'payout', 1250)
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
    it('should start with at most 500 € of a larger balance', async () => {
      renderDialog({ kind: 'payout', balance: 60000 })
      await screen.findByLabelText(`${counter}.amount`)

      expect(getAmount()).toHaveValue(500)
      await submit('payout')

      expect(apiBook).toHaveBeenCalledExactlyOnceWith(5, 'payout', 50000)
    })

    it('should start with the balance it has when the dialog opens', async () => {
      const view = renderDialog({ kind: 'payout', modelValue: false })

      await view.rerender({ modelValue: true, balance: 800 })

      expect(getAmount()).toHaveValue(8)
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
    expect(getAmount()).toHaveValue(20)
  })

  it('should not book twice while the first request is on its way', async () => {
    let answer: (value: { balance: number }) => void = () => undefined
    apiBook.mockReturnValue(
      // eslint-disable-next-line compat/compat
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

    expect(getAmount()).toHaveValue(null)
  })
})
