// @vitest-environment jsdom

import { describe, expect, it } from 'vitest'
import { defineComponent, h } from 'vue'
import { screen, within } from '@testing-library/vue'
import userEvent from '@testing-library/user-event'
import type {
  OfferBundle,
  OfferItem,
} from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import { OrderLineKind } from '@repo/shared/src/api/general/orders/orderTypes'
import renderComponent from '~~/tests/utils/renderComponent'
import OrderOfferCard from './OrderOfferCard.vue'

// VImg loads nothing in jsdom, so the stub shows the address it was given
const ImageWithFallback = defineComponent({
  props: { src: { type: String, default: '' } },
  setup: (props) => () => h('img', { src: props.src, alt: '' }),
})

const cola: OfferItem = {
  id: 1,
  name: 'Cola',
  description: '0,5 l',
  price: 250,
  listPrice: 250,
  discountId: null,
  stock: 3,
  imagePath: '/files/cola.png',
  tagIds: [],
}
const menu: OfferBundle = {
  id: 4,
  name: 'Menü',
  description: 'Cola und Chips',
  price: 500,
  listPrice: 500,
  discountId: null,
  available: 2,
  imagePath: null,
  tagIds: [],
  contents: [
    { itemId: 1, name: 'Cola', quantity: 1 },
    { itemId: 2, name: 'Chips', quantity: 2 },
  ],
}

const renderCard = (
  entry: OfferItem | OfferBundle = cola,
  props: {
    kind?: OrderLineKind
    canOrder?: boolean
    disabled?: boolean
    showImagePlaceholder?: boolean
    showTags?: boolean
  } = {},
) => {
  return renderComponent(OrderOfferCard, {
    props: { entry, kind: OrderLineKind.ITEM, canOrder: true, ...props },
    global: {
      stubs: { ImageWithFallback },
      mocks: {
        // with the parameters, so the specs see what the card puts into the texts
        $t: (key: string, params?: Record<string, unknown>) =>
          params ? `${key} ${JSON.stringify(params)}` : key,
      },
    },
  })
}

describe('OrderOfferCard', () => {
  it('should show the name, the description and the price', () => {
    renderCard()

    const card = screen.getByTestId('order-offer-card')
    expect(within(card).getByText('Cola')).toBeInTheDocument()
    expect(screen.getByTestId('order-offer-description')).toHaveTextContent(
      '0,5 l',
    )
    expect(screen.getByTestId('order-offer-price')).toHaveTextContent(
      'currency 2.5',
    )
  })

  it('should leave out an empty description', () => {
    renderCard({ ...cola, description: '' })

    expect(
      screen.queryByTestId('order-offer-description'),
    ).not.toBeInTheDocument()
  })

  describe('image', () => {
    it('should show the image of the entry', () => {
      renderCard()

      expect(screen.getByTestId('order-offer-image')).toHaveAttribute(
        'src',
        'http://localhost:3000/public/files/cola.png',
      )
    })

    it('should show the placeholder for an entry without an image', () => {
      renderCard({ ...cola, imagePath: null })

      expect(screen.getByTestId('order-offer-image')).toHaveAttribute(
        'src',
        '/image-not-found.png',
      )
    })

    // e.g. the counter, whose cards stay compact
    it('should keep no room for the image of an entry without one when told so', () => {
      renderCard({ ...cola, imagePath: null }, { showImagePlaceholder: false })

      expect(screen.queryByTestId('order-offer-image')).not.toBeInTheDocument()
      // the rest of the card is there
      expect(screen.getByTestId('order-offer-price')).toBeInTheDocument()
    })

    it('should still show the image of an entry that has one when told so', () => {
      renderCard(cola, { showImagePlaceholder: false })

      expect(screen.getByTestId('order-offer-image')).toHaveAttribute(
        'src',
        'http://localhost:3000/public/files/cola.png',
      )
    })
  })

  describe('stock', () => {
    it('should say how many are left', () => {
      renderCard({ ...cola, stock: 3 })

      expect(screen.getByTestId('order-offer-stock')).toHaveTextContent(
        'pages.orders.stockLeft {"count":3}',
      )
    })

    it('should say that an item is sold out and not let it be added', () => {
      renderCard({ ...cola, stock: 0 })

      expect(screen.getByTestId('order-offer-stock')).toHaveTextContent(
        'pages.orders.soldOut',
      )
      expect(screen.getByTestId('order-offer-add')).toBeDisabled()
    })

    it('should say nothing about the stock of an unlimited item', () => {
      renderCard({ ...cola, stock: null })

      expect(screen.queryByTestId('order-offer-stock')).not.toBeInTheDocument()
      expect(screen.getByTestId('order-offer-add')).toBeEnabled()
    })

    it('should count the bundles the stock allows', () => {
      renderCard(menu, { kind: OrderLineKind.BUNDLE })

      expect(screen.getByTestId('order-offer-stock')).toHaveTextContent(
        'pages.orders.stockLeft {"count":2}',
      )
    })

    it('should say that a bundle is sold out and not let it be added', () => {
      renderCard({ ...menu, available: 0 }, { kind: OrderLineKind.BUNDLE })

      expect(screen.getByTestId('order-offer-stock')).toHaveTextContent(
        'pages.orders.soldOut',
      )
      expect(screen.getByTestId('order-offer-add')).toBeDisabled()
    })

    it('should say nothing about a bundle of unlimited items', () => {
      renderCard({ ...menu, available: null }, { kind: OrderLineKind.BUNDLE })

      expect(screen.queryByTestId('order-offer-stock')).not.toBeInTheDocument()
    })
  })

  describe('bundle contents', () => {
    it('should show what is in a bundle', () => {
      renderCard(menu, { kind: OrderLineKind.BUNDLE })

      expect(
        screen
          .getAllByTestId('order-offer-content')
          .map((content) => content.textContent.trim()),
      ).toEqual(['1× Cola', '2× Chips'])
    })

    it('should show no contents for an item', () => {
      renderCard()

      expect(
        screen.queryByTestId('order-offer-content'),
      ).not.toBeInTheDocument()
    })
  })

  describe('tags', () => {
    // e.g. the counter, whose cards stay compact
    it('should show no tags when told so', () => {
      renderCard({ ...cola, tagIds: [11, 2] }, { showTags: false })

      expect(screen.queryByTestId('order-offer-tag')).not.toBeInTheDocument()
      expect(screen.queryByTestId('order-offer-tags')).not.toBeInTheDocument()
    })

    it('should show the tags, diets first', () => {
      renderCard({ ...cola, tagIds: [11, 2] })

      expect(
        screen
          .getAllByTestId('order-offer-tag')
          .map((tag) => tag.textContent.trim()),
      ).toEqual(['pages.orders.tags.vegan', 'pages.orders.tags.milk'])
    })

    it('should show no tag row without tags', () => {
      renderCard()

      expect(screen.queryByTestId('order-offer-tags')).not.toBeInTheDocument()
    })

    it("should show a bundle's tags", () => {
      renderCard({ ...menu, tagIds: [4] }, { kind: OrderLineKind.BUNDLE })

      expect(screen.getByTestId('order-offer-tag')).toHaveTextContent(
        'pages.orders.tags.alcohol',
      )
    })
  })

  describe('adding', () => {
    it('should offer to add the entry to the cart', async () => {
      const view = renderCard()

      await userEvent.click(
        screen.getByRole('button', { name: 'pages.orders.add' }),
      )

      expect(view.emitted('add')).toHaveLength(1)
    })

    it('should not offer it without the permission to order', () => {
      renderCard(cola, { canOrder: false })

      expect(screen.queryByTestId('order-offer-add')).not.toBeInTheDocument()
      // the offer itself is public
      expect(screen.getByTestId('order-offer-price')).toBeInTheDocument()
    })

    it('should not emit for a sold out entry', async () => {
      const view = renderCard({ ...cola, stock: 0 })

      await userEvent.click(screen.getByTestId('order-offer-add'))

      expect(view.emitted('add')).toBeUndefined()
    })

    // e.g. while the counter sells its cart
    it('should not let it be added while disabled', async () => {
      const view = renderCard(cola, { disabled: true })

      expect(screen.getByTestId('order-offer-add')).toBeDisabled()
      await userEvent.click(screen.getByTestId('order-offer-add'))
      expect(view.emitted('add')).toBeUndefined()
    })
  })
})
