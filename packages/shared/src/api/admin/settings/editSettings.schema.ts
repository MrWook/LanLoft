import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'
import { languageTypebox } from '../../language.schema'
import { PARTY_NAME_MAX_LENGTH } from '../parties/archiveParty.schema'

// the panels the big screen at /screen can show, by id
export const SCREEN_PANELS = [
  'nowNext',
  'announcement',
  'tournaments',
  'playing',
  'livestream',
  'duty',
  'poll',
  'seating',
  'sponsors',
] as const

export type ScreenPanel = (typeof SCREEN_PANELS)[number]

// the seconds a panel of the big screen stays on show
export const SCREEN_INTERVAL_MIN = 5
export const SCREEN_INTERVAL_MAX = 300

// The seed stores a day as yyyy-MM-dd, the settings page sends the ISO time of its midnight UTC
const dayTypebox = Type.Union([
  Type.String({ format: 'date' }),
  Type.String({ format: 'date-time' }),
])

const flagTypebox = Type.Union([Type.Literal('true'), Type.Literal('false')])

const QUIET_HOURS_PATTERN = '^$|^([01]\\d|2[0-3]):[0-5]\\d$'

const screenPanelPattern = `(${SCREEN_PANELS.join('|')})`

// Every setting is optional, so a client may save one of them. An unknown key fails instead of being stripped by
// removeAdditional, so a typo doesn't pass for a saved setting.
export const editableSettingsTypebox = Type.Object(
  {
    lanPartyStart: Type.Optional(dayTypebox),
    lanPartyEnd: Type.Optional(dayTypebox),
    language: Type.Optional(languageTypebox),
    // the archive stores the name in parties.name
    name: Type.Optional(
      Type.String({ minLength: 1, maxLength: PARTY_NAME_MAX_LENGTH }),
    ),
    // The livestream and screen pages hand the address to the player, so it is a web address and no javascript: or
    // data: one. flv.js plays http(s) and websocket streams; empty means there is no stream.
    livestreamUrl: Type.Optional(
      Type.String({ pattern: '^$|^(https?|wss?)://\\S+$' }),
    ),
    // the route checks it against the zones Intl knows
    timeZone: Type.Optional(Type.String()),
    selfRegistration: Type.Optional(flagTypebox),
    selfRegistrationApproval: Type.Optional(flagTypebox),
    // the ids in the order they rotate, comma separated
    screenPanels: Type.Optional(
      Type.String({
        pattern: `^${screenPanelPattern}(,${screenPanelPattern})*$`,
      }),
    ),
    // the default night of the push notifications: empty for none, else a time of day
    quietHoursStart: Type.Optional(
      Type.String({ pattern: QUIET_HOURS_PATTERN }),
    ),
    quietHoursEnd: Type.Optional(Type.String({ pattern: QUIET_HOURS_PATTERN })),
    screenInterval: Type.Optional(
      Type.Integer({
        minimum: SCREEN_INTERVAL_MIN,
        maximum: SCREEN_INTERVAL_MAX,
      }),
    ),
  },
  { additionalProperties: Type.Never() },
)

export const editSettingsBodySchema = Type.Object({
  settings: editableSettingsTypebox,
  menu: Type.Array(Type.Integer()),
})

export const editSettingsPayloadSchema = emptyResponseTypebox

export type EditSettingsBodySchema = Static<typeof editSettingsBodySchema>
export type EditSettingsPayloadSchema = typeof editSettingsPayloadSchema
