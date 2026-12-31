import { type Static, Type } from '@fastify/type-provider-typebox'

// the length of the title column of the screenPanels table
export const SCREEN_PANEL_TITLE_MAX_LENGTH = 64

// The image goes through its own upload route, so the body leaves it out.
export const editScreenPanelBodySchema = Type.Object(
  {
    title: Type.String({
      minLength: 1,
      maxLength: SCREEN_PANEL_TITLE_MAX_LENGTH,
    }),
    markup: Type.Union([Type.String(), Type.Null()]),
    showFrom: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
    showUntil: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  },
  { additionalProperties: false },
)
export type EditScreenPanelBody = Static<typeof editScreenPanelBodySchema>

export const screenPanelParamsSchema = Type.Object({
  id: Type.Integer({ minimum: 1 }),
})
