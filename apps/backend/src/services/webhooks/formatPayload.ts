import {
  WebhookEventKind,
  WebhookFormat,
} from '@repo/shared/src/api/admin/settings/webhooks.schema'
import { TournamentMode } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

// What happened, as the triggers hand it to the deliveries
export type WebhookEvent =
  | {
      kind: WebhookEventKind.ANNOUNCEMENT
      text: string
      sentAt: Date
    }
  | {
      kind: WebhookEventKind.TOURNAMENT_FINISHED
      name: string
      gameName: string | null
      mode: TournamentMode
      // the final standings; teams that share a place share its number
      top: readonly { place: number; teamName: string }[]
    }

// The places a result names; a tie on the third place names both teams
const TOP_PLACES = 3
// Discord's limits of an embed's title and description
const DISCORD_TITLE_MAX_LENGTH = 256
const DISCORD_DESCRIPTION_MAX_LENGTH = 4096
// Discord refuses an embed with more fields with a 400. A round robin full of draws can put more teams on the podium,
// so the last field counts the ones left out. With team names of at most TOURNAMENT_TEAM_NAME_MAX_LENGTH, 25 fields
// and the title stay far below the 6000 characters Discord allows an embed in all.
const DISCORD_FIELDS_MAX = 25

const podiumOf = (top: readonly { place: number; teamName: string }[]) =>
  top
    .filter(({ place }) => place <= TOP_PLACES)
    .map(({ place, teamName }) => ({ place, teamName }))

const discordFieldsOf = (
  top: readonly { place: number; teamName: string }[],
) => {
  const podium = podiumOf(top)
  const fields = podium.map(({ place, teamName }) => ({
    name: ordinalOf(place),
    value: teamName,
    inline: true,
  }))
  if (fields.length <= DISCORD_FIELDS_MAX) {
    return fields
  }
  const shown = fields.slice(0, DISCORD_FIELDS_MAX - 1)
  return [
    ...shown,
    {
      name: 'More',
      value: `+${fields.length - shown.length} more`,
      inline: true,
    },
  ]
}

const ordinalOf = (place: number): string => {
  if (place === 1) return '1st'
  if (place === 2) return '2nd'
  if (place === 3) return '3rd'
  return `${place}th`
}

// The receivers are outside the LAN, so the Discord message is in English, like the JSON's keys
const modeLabelOf = (mode: TournamentMode): string => {
  switch (mode) {
    case TournamentMode.SINGLE_ELIMINATION:
      return 'Single elimination'
    case TournamentMode.PLACEMENT_ELIMINATION:
      return 'Single elimination with placement matches'
    case TournamentMode.DOUBLE_ELIMINATION:
      return 'Double elimination'
    case TournamentMode.GROUPS_PLAYOFFS:
      return 'Groups and playoffs'
    case TournamentMode.FFA_RANK_POINTS:
      return 'Free for all, points by rank'
    case TournamentMode.FFA_SCORE:
      return 'Free for all, by score'
    case TournamentMode.ROUND_ROBIN:
      return 'Round robin'
    case TournamentMode.SWISS:
      return 'Swiss'
    default: {
      const unknownMode: never = mode
      throw new Error(`Unhandled mode ${JSON.stringify(unknownMode)}`)
    }
  }
}

// The generic JSON is a stable contract for any receiver (docs: settings.md), so a change here is a breaking one
const toJson = (event: WebhookEvent, party: string, sentAt: Date) => {
  const envelope = { event: event.kind, sentAt: sentAt.toISOString(), party }
  switch (event.kind) {
    case WebhookEventKind.ANNOUNCEMENT:
      return {
        ...envelope,
        data: { text: event.text, sentAt: event.sentAt.toISOString() },
      }
    case WebhookEventKind.TOURNAMENT_FINISHED:
      return {
        ...envelope,
        data: {
          name: event.name,
          game: event.gameName,
          mode: event.mode,
          top: podiumOf(event.top),
        },
      }
    default: {
      const unknownEvent: never = event
      throw new Error(`Unhandled event ${JSON.stringify(unknownEvent)}`)
    }
  }
}

// Discord's `content` with one embed. No mention in a text an admin wrote may ping the channel (@everyone).
const toDiscord = (event: WebhookEvent, party: string, sentAt: Date) => {
  const allowedMentions = { parse: [] }
  switch (event.kind) {
    case WebhookEventKind.ANNOUNCEMENT:
      return {
        content: `New announcement at ${party}`,
        allowed_mentions: allowedMentions,
        embeds: [
          {
            title: 'Announcement',
            description: event.text.slice(0, DISCORD_DESCRIPTION_MAX_LENGTH),
            timestamp: event.sentAt.toISOString(),
          },
        ],
      }
    case WebhookEventKind.TOURNAMENT_FINISHED: {
      const title = event.gameName
        ? `${event.name} — ${event.gameName}`
        : event.name
      return {
        content: `${event.name} is finished at ${party}`,
        allowed_mentions: allowedMentions,
        embeds: [
          {
            title: title.slice(0, DISCORD_TITLE_MAX_LENGTH),
            fields: discordFieldsOf(event.top),
            footer: { text: modeLabelOf(event.mode) },
            timestamp: sentAt.toISOString(),
          },
        ],
      }
    }
    default: {
      const unknownEvent: never = event
      throw new Error(`Unhandled event ${JSON.stringify(unknownEvent)}`)
    }
  }
}

// The request body of one delivery, in the webhook's format; `party` is the name of the party from the settings
export default function formatPayload(
  format: WebhookFormat,
  event: WebhookEvent,
  party: string,
  sentAt: Date,
): unknown {
  switch (format) {
    case WebhookFormat.JSON:
      return toJson(event, party, sentAt)
    case WebhookFormat.DISCORD:
      return toDiscord(event, party, sentAt)
    default: {
      const unknownFormat: never = format
      throw new Error(`Unhandled format ${JSON.stringify(unknownFormat)}`)
    }
  }
}
