import { type Static, Type } from '@fastify/type-provider-typebox'
import { orderReportPayloadSchema } from '../../admin/orders/orderReport.schema'
import { feedbackSummaryTypebox } from '../../admin/feedback/listFeedback.schema'

// A recap is stored with its version, so a later shape can be read next to the rows of this one.
export const PARTY_RECAP_VERSION = 1

// Everything in a recap is copied as text or a number, never an id of a user or a file that the wipe could orphan.
export const partyRecapSchema = Type.Object({
  version: Type.Literal(PARTY_RECAP_VERSION),
  // The top 10 games by distinct ETI players. ETI keeps only who plays what right now, so these are the games played
  // at the end of the party.
  topGames: Type.Array(
    Type.Object({ name: Type.String(), players: Type.Integer() }),
  ),
  // The first three places of the finished tournaments by team name. Teams can tie and then share a place, so each
  // keeps its place and the podium can hold more than three teams.
  tournaments: Type.Array(
    Type.Object({
      name: Type.String(),
      game: Type.Union([Type.String(), Type.Null()]),
      podium: Type.Array(
        Type.Object({ place: Type.Integer(), name: Type.String() }),
      ),
    }),
  ),
  polls: Type.Array(
    Type.Object({
      question: Type.String(),
      options: Type.Array(
        Type.Object({ label: Type.String(), votes: Type.Integer() }),
      ),
    }),
  ),
  // The sponsors in the order the orga put them in, by name and link only: the logo is a file the wipe could orphan.
  // Optional, since a recap stored before the sponsors existed has none.
  sponsors: Type.Optional(
    Type.Array(
      Type.Object({
        name: Type.String(),
        link: Type.Union([Type.String(), Type.Null()]),
      }),
    ),
  ),
  // The clicks on the sponsors' links during the party, by name like the sponsors, every sponsor with its count (0
  // too). Only for the holders of the sponsors admin list: the routes leave it out for everyone else. Optional, since
  // a recap stored before the clicks were counted has none.
  sponsorClicks: Type.Optional(
    Type.Array(Type.Object({ name: Type.String(), clicks: Type.Integer() })),
  ),
  // The top 10 downloads by how often they were fetched during the party, with at least one fetch, by name since a
  // download can be deleted after the party. Optional, since a recap stored before the fetches were counted has none.
  downloads: Type.Optional(
    Type.Array(
      Type.Object({ name: Type.String(), fetchCount: Type.Integer() }),
    ),
  ),
  // The orders with the status done count, and the top items are the 5 they hold most.
  orders: Type.Object({
    count: Type.Integer(),
    topItems: Type.Array(
      Type.Object({ name: Type.String(), amount: Type.Integer() }),
    ),
  }),
  // The money is always stored and left out for callers that may not see the orders report.
  money: Type.Optional(orderReportPayloadSchema),
  // The averages and counts of the feedback's four scales. Only for the holders of the feedback list: the routes leave
  // it out for everyone else. Optional, since a recap stored before the ratings existed has none.
  ratings: Type.Optional(feedbackSummaryTypebox),
  attendees: Type.Object({
    registered: Type.Integer(),
    checkedIn: Type.Union([Type.Integer(), Type.Null()]),
  }),
})

export type PartyRecap = Static<typeof partyRecapSchema>
