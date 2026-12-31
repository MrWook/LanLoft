import { type Static, Type } from '@fastify/type-provider-typebox'

const pollItemEntry = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  // null while the poll is open and the user has not voted, the results show only after voting or once it closed
  votes: Type.Union([Type.Number(), Type.Null()]),
})
export type PollItemEntry = Static<typeof pollItemEntry>

const pollEntry = Type.Object({
  id: Type.Number(),
  title: Type.String(),
  description: Type.String(),
  expires: Type.String({ format: 'date-time' }),
  createdAt: Type.String({ format: 'date-time' }),
  multiSelect: Type.Boolean(),
  items: Type.Array(pollItemEntry),
  // how many users voted
  voters: Type.Number(),
  // the items the logged in user voted for, empty when not logged in or not voted yet
  ownVotes: Type.Array(Type.Number()),
})
export type PollEntry = Static<typeof pollEntry>

// The server time lets the clients tell whether a poll is closed without trusting their own clock
export const listPollsPayloadSchema = Type.Object({
  serverTime: Type.String({ format: 'date-time' }),
  polls: Type.Array(pollEntry),
})
export type ListPollsPayloadSchema = Static<typeof listPollsPayloadSchema>
