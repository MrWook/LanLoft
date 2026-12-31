import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'
import { languageTypebox } from '../../language.schema'
import { PARTY_NAME_MAX_LENGTH } from '../parties/archiveParty.schema'
import {
  CUSTOM_PANEL_PREFIX,
  HOME_SECTIONS,
  OPENING_HOURS_PATTERN,
  SCREEN_INTERVAL_MAX,
  SCREEN_INTERVAL_MIN,
  SCREEN_PANELS,
  TIME_PATTERN,
  customPanelId,
  isCustomPanel,
  type HomeSection,
  type ScreenPanel,
  type ScreenPanelEntry,
} from './settingsTypes'

export {
  CUSTOM_PANEL_PREFIX,
  customPanelId,
  isCustomPanel,
  HOME_SECTIONS,
  SCREEN_INTERVAL_MAX,
  SCREEN_INTERVAL_MIN,
  SCREEN_PANELS,
  type HomeSection,
  type ScreenPanel,
  type ScreenPanelEntry,
}

// The seed stores a day as yyyy-MM-dd, the settings page sends the ISO time of its midnight UTC
const dayTypebox = Type.Union([
  Type.String({ format: 'date' }),
  Type.String({ format: 'date-time' }),
])

// The shortest token the poll agent may use; a random one of this length can't be guessed
export const AGENT_TOKEN_MIN_LENGTH = 32
// Empty switches the agent off, so the settings form checks a typed or pasted token against the same pattern. Only
// printable ASCII without spaces: the HTTP stack trims whitespace around the Authorization header, so such a token
// would never match, and fetch refuses a header with a character above Latin-1.
export const AGENT_TOKEN_PATTERN = `^$|^[\\x21-\\x7E]{${AGENT_TOKEN_MIN_LENGTH},}$`

const flagTypebox = Type.Union([Type.Literal('true'), Type.Literal('false')])

const QUIET_HOURS_PATTERN = `^$|^${TIME_PATTERN}$`

const screenPanelPattern = `(${SCREEN_PANELS.join('|')}|${CUSTOM_PANEL_PREFIX}\\d+)`
const homeSectionPattern = `(${HOME_SECTIONS.join('|')})`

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
    // the bearer token of the game server poll agent: empty switches the agent off, else at least the minimum length
    gameServerPollAgentToken: Type.Optional(
      Type.String({ pattern: AGENT_TOKEN_PATTERN }),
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
    // the ids of the home page's sections in the party's order, comma separated
    homeSections: Type.Optional(
      Type.String({
        pattern: `^${homeSectionPattern}(,${homeSectionPattern})*$`,
      }),
    ),
    // the default night of the push notifications: empty for none, else a time of day
    quietHoursStart: Type.Optional(
      Type.String({ pattern: QUIET_HOURS_PATTERN }),
    ),
    quietHoursEnd: Type.Optional(Type.String({ pattern: QUIET_HOURS_PATTERN })),
    // whether every panel of the big screen shows a small QR code in its corner
    screenQrCorner: Type.Optional(flagTypebox),
    // whether a team of a tournament and a game search get a chat group of their members
    chatFeatureGroups: Type.Optional(flagTypebox),
    // whether the timetable lists the starts of the tournaments next to its own entries
    timetableShowTournaments: Type.Optional(flagTypebox),
    // the id of the read-only chat room that announcements to everyone are posted into, empty for none; the route
    // refuses a room that doesn't exist or is not read-only
    announcementsChatRoomId: Type.Optional(
      Type.String({ pattern: '^$|^[1-9][0-9]*$' }),
    ),
    // the minutes an open help request waits before it reminds the duty, the orga after twice as many; 0 switches the
    // reminders off
    helpDeskReminderMinutes: Type.Optional(
      Type.Integer({ minimum: 0, maximum: 120 }),
    ),
    // the minutes before the start of a duty shift its holder is reminded; 0 switches the reminders off
    dutyReminderMinutes: Type.Optional(
      Type.Integer({ minimum: 0, maximum: 240 }),
    ),
    // the daily windows the shop is open, empty for always; the route refuses overlapping windows
    shopOpeningHours: Type.Optional(
      Type.String({ pattern: OPENING_HOURS_PATTERN }),
    ),
    screenInterval: Type.Optional(
      Type.Integer({
        minimum: SCREEN_INTERVAL_MIN,
        maximum: SCREEN_INTERVAL_MAX,
      }),
    ),
  },
  { additionalProperties: Type.Never() },
)

// The settings page and the section it sits in stay switched on whatever the body sends: a page switched off is refused
// to everyone, super users included, so unticking them would lock everyone out of the page that switches them on.
export const ALWAYS_ACTIVE_MENU_KEYS: readonly string[] = ['system', 'settings']

export const editSettingsBodySchema = Type.Object({
  settings: editableSettingsTypebox,
  menu: Type.Array(Type.Integer()),
})

export const editSettingsPayloadSchema = emptyResponseTypebox

export type EditSettingsBodySchema = Static<typeof editSettingsBodySchema>
export type EditSettingsPayloadSchema = typeof editSettingsPayloadSchema
