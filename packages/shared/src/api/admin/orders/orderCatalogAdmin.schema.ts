import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  offerBundleTypebox,
  offerItemTypebox,
  offerPaymentMethodTypebox,
} from '../../general/orders/orderCatalog.schema'
import { itemTagIdsTypebox } from '../../general/orders/itemTags'
import {
  ORDER_BUNDLE_MAX_CONTENTS,
  ORDER_DESCRIPTION_MAX_LENGTH,
  ORDER_LINE_MAX_QUANTITY,
  ORDER_NAME_MAX_LENGTH,
  ORDER_PRICE_MAX,
  PaymentMethodKind,
  nullableStockTypebox,
} from '../../general/orders/orderTypes'

// At least one character that is not whitespace
export const nameTypebox = Type.String({
  minLength: 1,
  maxLength: ORDER_NAME_MAX_LENGTH,
  pattern: '\\S',
})
const descriptionTypebox = Type.String({
  maxLength: ORDER_DESCRIPTION_MAX_LENGTH,
})
const priceTypebox = Type.Integer({ minimum: 0, maximum: ORDER_PRICE_MAX })

export const orderItemBodySchema = Type.Object({
  name: nameTypebox,
  description: descriptionTypebox,
  price: priceTypebox,
  stock: nullableStockTypebox,
  minStock: nullableStockTypebox,
  isActive: Type.Boolean(),
  tagIds: itemTagIdsTypebox,
})

// An edit names the stock its form was loaded with: orders and restocks change the stock while the form is open, so a
// stock left as loaded keeps the current one, and a changed one is refused once the stock moved meanwhile. The loaded
// stock has no maximum, so a stock stored above it before the cap existed can still be edited down.
export const orderItemEditBodySchema = Type.Object({
  ...orderItemBodySchema.properties,
  loadedStock: Type.Unsafe<number | null>({
    type: ['integer', 'null'],
    minimum: 0,
  }),
})

export const orderBundleBodySchema = Type.Object({
  name: nameTypebox,
  description: descriptionTypebox,
  price: priceTypebox,
  isActive: Type.Boolean(),
  contents: Type.Array(
    Type.Object({
      itemId: Type.Integer({ minimum: 1 }),
      quantity: Type.Integer({ minimum: 1, maximum: ORDER_LINE_MAX_QUANTITY }),
    }),
    { minItems: 1, maxItems: ORDER_BUNDLE_MAX_CONTENTS },
  ),
})

export const paymentMethodBodySchema = Type.Object({
  name: nameTypebox,
  isActive: Type.Boolean(),
  kind: Type.Enum(PaymentMethodKind),
})

export const catalogImageParamsSchema = Type.Object({
  kind: Type.Union([Type.Literal('items'), Type.Literal('bundles')]),
  id: Type.Integer({ minimum: 1 }),
})

export const catalogImageBodySchema = Type.Object({
  image: Type.Ref('#multipartSharedSchema', {
    isFile: true,
  }),
})

export const catalogImagePayloadSchema = Type.Object({
  imagePath: Type.Union([Type.String(), Type.Null()]),
})

// The admin's catalog also holds what is switched off. A bundle has no available count there, only the public offer
// works it out.
const adminOrderItemTypebox = Type.Object({
  ...offerItemTypebox.properties,
  minStock: nullableStockTypebox,
  restockAlertedAt: Type.Union([
    Type.String({ format: 'date-time' }),
    Type.Null(),
  ]),
  isActive: Type.Boolean(),
})
const adminOrderBundleTypebox = Type.Object({
  ...Type.Omit(offerBundleTypebox, ['available', 'tagIds']).properties,
  isActive: Type.Boolean(),
})
const adminPaymentMethodTypebox = Type.Object({
  ...offerPaymentMethodTypebox.properties,
  isActive: Type.Boolean(),
})

export const adminOrderCatalogPayloadSchema = Type.Object({
  items: Type.Array(adminOrderItemTypebox),
  bundles: Type.Array(adminOrderBundleTypebox),
  paymentMethods: Type.Array(adminPaymentMethodTypebox),
})

export type OrderItemBody = Static<typeof orderItemBodySchema>
export type OrderItemEditBody = Static<typeof orderItemEditBodySchema>
export type OrderBundleBody = Static<typeof orderBundleBodySchema>
export type PaymentMethodBody = Static<typeof paymentMethodBodySchema>
export type CatalogImageKind = Static<typeof catalogImageParamsSchema>['kind']
export type AdminOrderItem = Static<typeof adminOrderItemTypebox>
export type AdminOrderBundle = Static<typeof adminOrderBundleTypebox>
export type AdminPaymentMethod = Static<typeof adminPaymentMethodTypebox>
export type AdminOrderCatalogPayload = Static<
  typeof adminOrderCatalogPayloadSchema
>
