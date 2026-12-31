import { type Static, Type } from '@fastify/type-provider-typebox'

export const screenPanelSchema = Type.Object({
  id: Type.Integer(),
  title: Type.String(),
  markup: Type.Union([Type.String(), Type.Null()]),
  // the stored path of the image like the sponsors' logos, the client puts the public url in front; null without one
  imageUrl: Type.Union([Type.String(), Type.Null()]),
  // the ISO times between which the panel is on show; null leaves that side open
  showFrom: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
  showUntil: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
})
export type ScreenPanelItem = Static<typeof screenPanelSchema>

export const listScreenPanelsPayloadSchema = Type.Object({
  panels: Type.Array(screenPanelSchema),
})
export type ListScreenPanelsPayload = Static<
  typeof listScreenPanelsPayloadSchema
>
