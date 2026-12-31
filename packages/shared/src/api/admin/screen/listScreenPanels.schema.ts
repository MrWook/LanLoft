import { type Static, Type } from '@fastify/type-provider-typebox'
import { screenPanelSchema } from '../../general/screen/screenPanels.schema'

// Every panel for the settings, the drafts and the ones whose window has not begun or has ended included
export const listAdminScreenPanelsPayloadSchema = Type.Object({
  panels: Type.Array(screenPanelSchema),
})
export type ListAdminScreenPanelsPayload = Static<
  typeof listAdminScreenPanelsPayloadSchema
>
