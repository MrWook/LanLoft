import { type Static, Type } from '@fastify/type-provider-typebox'
import { nullableString } from '../../nullableString.schema'

// the length of the title column of the screenPanels table
export const SCREEN_PANEL_TITLE_MAX_LENGTH = 64
// the longest text of a panel, as long as a tournament's description
export const SCREEN_PANEL_MARKUP_MAX_LENGTH = 5000

// The image goes through its own upload route, so the body leaves it out.
export const editScreenPanelBodySchema = Type.Object(
  {
    title: Type.String({
      minLength: 1,
      maxLength: SCREEN_PANEL_TITLE_MAX_LENGTH,
    }),
    markup: nullableString({ maxLength: SCREEN_PANEL_MARKUP_MAX_LENGTH }),
    showFrom: nullableString({ format: 'date-time' }),
    showUntil: nullableString({ format: 'date-time' }),
  },
  { additionalProperties: false },
)
export type EditScreenPanelBody = Static<typeof editScreenPanelBodySchema>

export const screenPanelParamsSchema = Type.Object({
  id: Type.Integer({ minimum: 1 }),
})

// PNG, JPEG or WebP, as the sponsors' logos
export const screenPanelImageBodySchema = Type.Object({
  image: Type.Ref('#multipartSharedSchema', {
    isFile: true,
  }),
})

// the stored path of the new image, null once it is removed
export const screenPanelImagePayloadSchema = Type.Object({
  imageUrl: Type.Union([Type.String(), Type.Null()]),
})
export type ScreenPanelImagePayload = Static<
  typeof screenPanelImagePayloadSchema
>
