// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen } from '@testing-library/vue'
import renderComponent from '~~/tests/utils/renderComponent'
import ShopClosedBanner from './ShopClosedBanner.vue'

const renderBanner = (
  props: Partial<InstanceType<typeof ShopClosedBanner>['$props']> = {},
) =>
  renderComponent(ShopClosedBanner, {
    props: { reason: '', reopensAt: null, nextOpening: null, ...props },
    global: {
      mocks: {
        $t: (key: string, params?: Record<string, unknown>) =>
          params ? `${key} ${JSON.stringify(params)}` : key,
      },
    },
  })

describe('ShopClosedBanner', () => {
  it('should say the shop is closed', () => {
    renderBanner()

    expect(screen.getByTestId('shop-closed-banner')).toHaveTextContent(
      'pages.orders.closed.title',
    )
    expect(screen.queryByTestId('shop-closed-reason')).not.toBeInTheDocument()
    expect(screen.queryByTestId('shop-closed-reopens')).not.toBeInTheDocument()
    expect(screen.queryByTestId('shop-closed-next')).not.toBeInTheDocument()
  })

  it('should say the reason and the reopening time', () => {
    renderBanner({
      reason: 'Out of cola',
      reopensAt: new Date('2026-12-24T18:30:00Z'),
    })

    expect(screen.getByTestId('shop-closed-reason')).toHaveTextContent(
      'Out of cola',
    )
    expect(screen.getByTestId('shop-closed-reopens')).toHaveTextContent(
      'dateDayTime 2026-12-24T18:30:00.000Z',
    )
  })

  it('should say closed until the next window', () => {
    renderBanner({ nextOpening: new Date('2026-12-24T17:00:00Z') })

    expect(screen.getByTestId('shop-closed-next')).toHaveTextContent(
      'dateDayTime 2026-12-24T17:00:00.000Z',
    )
    expect(screen.queryByTestId('shop-closed-reopens')).not.toBeInTheDocument()
  })
})
