import { describe, expect, it } from 'vitest'
import {
  WebhookEventKind,
  WebhookFormat,
} from '@repo/shared/src/api/admin/settings/webhooks.schema'
import { TournamentMode } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import formatPayload, { type WebhookEvent } from './formatPayload'

const SENT_AT = new Date('2026-12-27T20:00:00.000Z')

const announcement: WebhookEvent = {
  kind: WebhookEventKind.ANNOUNCEMENT,
  text: 'Pizza is here',
  sentAt: new Date('2026-12-27T19:59:58.000Z'),
}

const tournament: WebhookEvent = {
  kind: WebhookEventKind.TOURNAMENT_FINISHED,
  name: 'LAN Cup',
  gameName: 'Quake III Arena',
  mode: TournamentMode.DOUBLE_ELIMINATION,
  top: [
    { place: 1, teamName: 'Rockets' },
    { place: 2, teamName: 'Rails' },
    { place: 3, teamName: 'Gauntlets' },
    { place: 4, teamName: 'Shotguns' },
  ],
}

describe('formatPayload', () => {
  it('writes the generic JSON', () => {
    expect(
      formatPayload(WebhookFormat.JSON, announcement, 'LanLoft 2026', SENT_AT),
    ).toEqual({
      event: 'announcement',
      sentAt: '2026-12-27T20:00:00.000Z',
      party: 'LanLoft 2026',
      data: { text: 'Pizza is here', sentAt: '2026-12-27T19:59:58.000Z' },
    })
    expect(
      formatPayload(WebhookFormat.JSON, tournament, 'LanLoft 2026', SENT_AT),
    ).toEqual({
      event: 'tournamentFinished',
      sentAt: '2026-12-27T20:00:00.000Z',
      party: 'LanLoft 2026',
      data: {
        name: 'LAN Cup',
        game: 'Quake III Arena',
        mode: 'doubleElimination',
        top: [
          { place: 1, teamName: 'Rockets' },
          { place: 2, teamName: 'Rails' },
          { place: 3, teamName: 'Gauntlets' },
        ],
      },
    })
  })

  it('writes a Discord announcement', () => {
    expect(
      formatPayload(
        WebhookFormat.DISCORD,
        announcement,
        'LanLoft 2026',
        SENT_AT,
      ),
    ).toEqual({
      content: 'New announcement at LanLoft 2026',
      allowed_mentions: { parse: [] },
      embeds: [
        {
          title: 'Announcement',
          description: 'Pizza is here',
          timestamp: '2026-12-27T19:59:58.000Z',
        },
      ],
    })
  })

  it('writes a Discord tournament with the top 3', () => {
    expect(
      formatPayload(WebhookFormat.DISCORD, tournament, 'LanLoft 2026', SENT_AT),
    ).toEqual({
      content: 'LAN Cup is finished at LanLoft 2026',
      allowed_mentions: { parse: [] },
      embeds: [
        {
          title: 'LAN Cup — Quake III Arena',
          fields: [
            { name: '1st', value: 'Rockets', inline: true },
            { name: '2nd', value: 'Rails', inline: true },
            { name: '3rd', value: 'Gauntlets', inline: true },
          ],
          footer: { text: 'Double elimination' },
          timestamp: '2026-12-27T20:00:00.000Z',
        },
      ],
    })
  })

  it('leaves the game out of the title of a tournament without one, and keeps two teams on one place', () => {
    const payload = formatPayload(
      WebhookFormat.DISCORD,
      {
        ...tournament,
        gameName: null,
        top: [
          { place: 1, teamName: 'Rockets' },
          { place: 2, teamName: 'Rails' },
          { place: 3, teamName: 'Gauntlets' },
          { place: 3, teamName: 'Shotguns' },
        ],
      },
      'LanLoft 2026',
      SENT_AT,
    )

    expect(payload).toMatchObject({
      embeds: [
        {
          title: 'LAN Cup',
          fields: [
            { name: '1st', value: 'Rockets', inline: true },
            { name: '2nd', value: 'Rails', inline: true },
            { name: '3rd', value: 'Gauntlets', inline: true },
            { name: '3rd', value: 'Shotguns', inline: true },
          ],
        },
      ],
    })
  })
})
