import { Type, type Static } from '@fastify/type-provider-typebox'

// The settings every visitor gets. A setting added later stays with the holders of the settings permission until it
// is added here, so a secret never turns public by accident.
export const PUBLIC_SETTINGS = [
  'lanPartyStart',
  'lanPartyEnd',
  'language',
  'name',
  'livestreamUrl',
  'timeZone',
  'selfRegistration',
  'selfRegistrationApproval',
  'screenPanels',
  'screenInterval',
  'screenQrCorner',
  'shopClosed',
  'shopClosedReason',
  'shopReopensAt',
  'shopOpeningHours',
  'homeSections',
]

export const listSettingsPayloadSchema = Type.Object({
  settings: Type.Record(Type.String(), Type.String()),
  menu: Type.Array(Type.String()),
})

export type ListSettingsPayloadSchema = Static<typeof listSettingsPayloadSchema>
