// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import type { BalanceAccount } from '@repo/shared/src/api/admin/orders/adminBalance.schema'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogBalanceCard from './DialogBalanceCard.vue'

const { apiLinkCard } = vi.hoisted(() => ({ apiLinkCard: vi.fn() }))
vi.mock('~/composables/pages/admin/useOrderCounter', () => ({
  default: () => ({ apiLinkCard }),
}))

const counter = 'pages.ordersAdmin.counter'
const required = 'form.validation.required'

const accounts: BalanceAccount[] = [
  { userId: 5, username: 'anna', cardUid: 'A1B2C3D4', balance: 2000 },
  { userId: 6, username: 'ben', cardUid: null, balance: 0 },
]

const renderDialog = (
  props: {
    modelValue?: boolean
    uid?: string | null
    userId?: number | null
  } = {},
) =>
  renderComponent(DialogBalanceCard, {
    props: { modelValue: true, uid: null, userId: null, accounts, ...props },
  })

const getUid = () => screen.getByLabelText(`${counter}.card`)
const getUser = () => screen.getByRole('combobox', { name: `${counter}.user` })
const shownUser = () =>
  getUser().closest('.v-field')?.querySelector('.v-autocomplete__selection')
    ?.textContent
// the button says replace for a user who has a card already
const getSubmit = () =>
  screen.getByRole('button', {
    name: /^pages\.ordersAdmin\.counter\.(link|replace)$/,
  })
const pickUser = async (username: string) => {
  await userEvent.click(getUser())
  await userEvent.click(await screen.findByRole('option', { name: username }))
}
const submit = async () => {
  await userEvent.click(getSubmit())
  await flushPromises()
}

describe('DialogBalanceCard', () => {
  beforeEach(() => {
    apiLinkCard.mockReset().mockResolvedValue(true)
  })

  describe('linking a card that was scanned', () => {
    it('should be titled and take the uid of the scan', async () => {
      renderDialog({ uid: 'A1B2C3D4' })

      expect(
        await screen.findByText(`${counter}.link`, { selector: 'h2' }),
      ).toBeInTheDocument()
      expect(getUid()).toHaveValue('A1B2C3D4')
      expect(shownUser()).toBeUndefined()
    })

    it('should offer the attendees by name', async () => {
      renderDialog({ uid: 'A1B2C3D4' })
      await screen.findByLabelText(`${counter}.card`)

      await userEvent.click(getUser())

      const options = await screen.findAllByRole('option')
      expect(options.map((option) => option.textContent)).toEqual([
        'anna',
        'ben',
      ])
    })

    it('should send the uid and the picked user', async () => {
      const view = renderDialog({ uid: 'A1B2C3D4' })
      await screen.findByLabelText(`${counter}.card`)

      await pickUser('ben')
      await submit()

      expect(apiLinkCard).toHaveBeenCalledExactlyOnceWith(6, 'A1B2C3D4')
      expect(view.emitted('linked')).toHaveLength(1)
      expect(view.emitted('update:modelValue')).toEqual([[false]])
    })

    // the scanned card takes the place of the one the picked attendee holds
    it('should be titled after the card of the attendee who was picked', async () => {
      renderDialog({ uid: 'FFFF0000' })
      await screen.findByLabelText(`${counter}.card`)

      await pickUser('anna')
      expect(
        await screen.findByText(`${counter}.replaceCard`, { selector: 'h2' }),
      ).toBeInTheDocument()

      await pickUser('ben')
      expect(
        await screen.findByText(`${counter}.link`, { selector: 'h2' }),
      ).toBeInTheDocument()
    })

    it('should not send without a user', async () => {
      const view = renderDialog({ uid: 'A1B2C3D4' })
      await screen.findByLabelText(`${counter}.card`)

      await submit()

      expect(await screen.findByText(required)).toBeInTheDocument()
      expect(apiLinkCard).not.toHaveBeenCalled()
      expect(view.emitted('linked')).toBeUndefined()
    })
  })

  describe('giving a known user a card', () => {
    it('should be titled to replace the card of a user who has one', async () => {
      renderDialog({ userId: 5 })

      expect(
        await screen.findByText(`${counter}.replaceCard`, { selector: 'h2' }),
      ).toBeInTheDocument()
      expect(shownUser()).toBe('anna')
      expect(getUid()).toHaveValue('')
    })

    // the old card would otherwise be thought to still pay
    it('should say the old card stops working once replaced', async () => {
      renderDialog({ userId: 5 })

      expect(
        await screen.findByRole('button', { name: `${counter}.replace` }),
      ).toBeInTheDocument()
      expect(screen.getByTestId('balance-card-replace-hint')).toHaveTextContent(
        `${counter}.replaceHint`,
      )
    })

    it('should not warn of a replaced card for a user without one', async () => {
      renderDialog({ userId: 6 })

      expect(
        await screen.findByRole('button', { name: `${counter}.link` }),
      ).toBeInTheDocument()
      expect(
        screen.queryByTestId('balance-card-replace-hint'),
      ).not.toBeInTheDocument()
    })

    it('should be titled to link a card for a user without one', async () => {
      renderDialog({ userId: 6 })

      expect(
        await screen.findByText(`${counter}.link`, { selector: 'h2' }),
      ).toBeInTheDocument()
      expect(shownUser()).toBe('ben')
    })

    it('should send the uid that was typed without the spaces around it', async () => {
      renderDialog({ userId: 5 })
      await screen.findByLabelText(`${counter}.card`)

      await userEvent.type(getUid(), '  04:a2:2b:1c ')
      await submit()

      expect(apiLinkCard).toHaveBeenCalledExactlyOnceWith(5, '04:a2:2b:1c')
    })

    // the reader types the uid and Enter
    it('should send on Enter in the uid field', async () => {
      const view = renderDialog({ userId: 5 })
      await screen.findByLabelText(`${counter}.card`)

      await userEvent.type(getUid(), '04A22B1C{Enter}')
      await flushPromises()

      expect(apiLinkCard).toHaveBeenCalledExactlyOnceWith(5, '04A22B1C')
      expect(view.emitted('linked')).toHaveLength(1)
    })

    it.each([[''], ['   ']])('should not send the uid "%s"', async (uid) => {
      renderDialog({ userId: 5 })
      await screen.findByLabelText(`${counter}.card`)

      if (uid) {
        await userEvent.type(getUid(), uid)
      }
      await submit()

      expect(await screen.findByText(required)).toBeInTheDocument()
      expect(apiLinkCard).not.toHaveBeenCalled()
    })
  })

  it('should stay open and keep the input when the link is refused', async () => {
    apiLinkCard.mockResolvedValue(null)
    const view = renderDialog({ uid: 'A1B2C3D4', userId: 6 })
    await screen.findByLabelText(`${counter}.card`)

    await submit()

    expect(apiLinkCard).toHaveBeenCalledOnce()
    expect(view.emitted('linked')).toBeUndefined()
    expect(view.emitted('update:modelValue')).toBeUndefined()
    expect(getUid()).toHaveValue('A1B2C3D4')
  })

  it('should not send twice while the first request is on its way', async () => {
    let answer: (value: boolean) => void = () => undefined
    apiLinkCard.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve
      }),
    )
    const view = renderDialog({ uid: 'A1B2C3D4', userId: 6 })
    await screen.findByLabelText(`${counter}.card`)

    await userEvent.click(getSubmit())
    await userEvent.click(getSubmit())

    expect(apiLinkCard).toHaveBeenCalledOnce()
    answer(true)
    await flushPromises()
    expect(view.emitted('linked')).toHaveLength(1)
  })

  // The field takes the focus once the dialog has opened, whose transition Test Utils would stub
  describe('the focus', () => {
    const renderOpening = (props: {
      uid: string | null
      userId: number | null
    }) =>
      renderComponent(DialogBalanceCard, {
        props: { modelValue: false, accounts, ...props },
        global: { stubs: { transition: false } },
      })

    // the reader's next Enter sends what it typed
    it.each([
      ['to replace the card of a user', 5],
      ['to link a card for a user without one', 6],
    ])('should be in the card field when it opens %s', async (_, userId) => {
      const view = renderOpening({ uid: null, userId })

      await view.rerender({ modelValue: true })

      await waitFor(() => {
        expect(getUid()).toHaveFocus()
      })
    })

    it('should be in the user field when it opens for a card that was scanned', async () => {
      const view = renderOpening({ uid: 'A1B2C3D4', userId: null })

      await view.rerender({ modelValue: true })

      await waitFor(() => {
        expect(getUser()).toHaveFocus()
      })
    })

    it('should be in the field of the next opening', async () => {
      const view = renderOpening({ uid: 'A1B2C3D4', userId: null })
      await view.rerender({ modelValue: true })
      await waitFor(() => {
        expect(getUser()).toHaveFocus()
      })

      await view.rerender({ modelValue: false })
      await view.rerender({ modelValue: true, uid: null, userId: 5 })

      await waitFor(() => {
        expect(getUid()).toHaveFocus()
      })
    })
  })

  it('should show the scan and the user of the next opening, not what was typed before', async () => {
    const view = renderDialog({ uid: 'A1B2C3D4' })
    await screen.findByLabelText(`${counter}.card`)
    await userEvent.clear(getUid())
    await userEvent.type(getUid(), 'FFFF')
    await pickUser('ben')

    await view.rerender({ modelValue: false })
    await view.rerender({ modelValue: true, uid: null, userId: 5 })

    expect(getUid()).toHaveValue('')
    expect(shownUser()).toBe('anna')
  })
})
