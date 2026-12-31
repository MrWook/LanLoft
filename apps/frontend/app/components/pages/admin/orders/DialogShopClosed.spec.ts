// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import { flushPromises } from '@vue/test-utils'
import renderComponent from '~~/tests/utils/renderComponent'
import DialogShopClosed from './DialogShopClosed.vue'

const { apiSetOpen } = vi.hoisted(() => ({ apiSetOpen: vi.fn() }))
vi.mock('~/composables/pages/admin/useOrderCounter', () => ({
  default: () => ({ apiSetOpen }),
}))

const shopClose = 'pages.ordersAdmin.counter.shopClose'

const renderDialog = () =>
  renderComponent(DialogShopClosed, { props: { modelValue: true } })

describe('DialogShopClosed', () => {
  beforeEach(() => {
    apiSetOpen.mockReset().mockImplementation(async (body: object) => body)
  })

  it('should send the reason without a reopening time', async () => {
    const view = renderDialog()

    await userEvent.type(
      await screen.findByLabelText(`${shopClose}.reason`),
      '  Cash up ',
    )
    await userEvent.click(
      screen.getByRole('button', { name: `${shopClose}.save` }),
    )
    await flushPromises()

    expect(apiSetOpen).toHaveBeenCalledExactlyOnceWith({
      isClosed: true,
      reason: 'Cash up',
      reopensAt: null,
    })
    expect(view.emitted('saved')).toHaveLength(1)
  })

  it('should not send a reopening time that has passed', async () => {
    renderDialog()

    await userEvent.type(
      await screen.findByLabelText(`${shopClose}.reopensAt`),
      '2000-01-01T10:00',
    )
    await userEvent.click(
      screen.getByRole('button', { name: `${shopClose}.save` }),
    )
    await flushPromises()

    expect(apiSetOpen).not.toHaveBeenCalled()
  })
})
