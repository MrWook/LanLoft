import { Type, type Static } from '@fastify/type-provider-typebox'

// The dates are ISO strings, as they are in the JSON file the user downloads
const dateString = Type.String()
const nullableDateString = Type.Union([Type.String(), Type.Null()])
const nullableString = Type.Union([Type.String(), Type.Null()])
const nullableInteger = Type.Union([Type.Integer(), Type.Null()])

// The user row without the password hash and the time of its last change
const exportProfileSchema = Type.Object({
  id: Type.Integer(),
  username: Type.String(),
  status: Type.String(),
  isSuper: Type.Boolean(),
  mustChangePassword: Type.Boolean(),
  nickname: nullableString,
  clanTag: nullableString,
  steam: nullableString,
  discord: nullableString,
  battleNet: nullableString,
  epic: nullableString,
  paidAt: nullableDateString,
  checkedInAt: nullableDateString,
  isSimulated: Type.Boolean(),
  quietHoursMode: Type.String(),
  quietHoursStart: nullableString,
  quietHoursEnd: nullableString,
  permissionGroupId: Type.Integer(),
})

const exportOrderSchema = Type.Object({
  id: Type.Integer(),
  status: Type.String(),
  isPaid: Type.Boolean(),
  note: Type.String(),
  paymentMethod: Type.String(),
  createdAt: dateString,
  statusChangedAt: dateString,
  items: Type.Array(
    Type.Object({
      name: Type.String(),
      quantity: Type.Integer(),
      price: Type.Integer(),
      contents: Type.Any(),
    }),
  ),
})

const exportBalanceTransactionSchema = Type.Object({
  id: Type.Integer(),
  amount: Type.Integer(),
  kind: Type.String(),
  orderId: nullableInteger,
  foodRunId: nullableInteger,
  createdAt: dateString,
})

const exportFoodRunShareSchema = Type.Object({
  foodRunId: Type.Integer(),
  foodRunTitle: Type.String(),
  payment: Type.String(),
  paidAt: nullableDateString,
  chargedAmount: nullableInteger,
  lines: Type.Array(
    Type.Object({
      name: Type.String(),
      price: Type.Integer(),
      quantity: Type.Integer(),
      note: Type.String(),
    }),
  ),
})

const exportTournamentTeamSchema = Type.Object({
  tournamentId: Type.Integer(),
  tournamentName: Type.String(),
  teamId: Type.Integer(),
  teamName: Type.String(),
  isCaptain: Type.Boolean(),
  joinedAt: dateString,
})

const exportPollVoteSchema = Type.Object({
  pollId: Type.Integer(),
  pollTitle: Type.String(),
  itemId: Type.Integer(),
  itemName: Type.String(),
})

const exportBoardPostSchema = Type.Object({
  id: Type.Integer(),
  kind: Type.String(),
  title: Type.String(),
  body: nullableString,
  resolvedAt: nullableDateString,
  lentAt: nullableDateString,
  createdAt: dateString,
})

const exportHelpDeskTicketSchema = Type.Object({
  id: Type.Integer(),
  category: Type.String(),
  text: Type.String(),
  seatLabel: nullableString,
  createdAt: dateString,
  claimedAt: nullableDateString,
  closedAt: nullableDateString,
  // what the duty answered when they closed the ticket
  answer: nullableString,
})

const exportGameSearchSchema = Type.Object({
  id: Type.Integer(),
  gameName: Type.String(),
  note: Type.String(),
  maxPlayers: Type.Integer(),
  status: Type.String(),
  isCreator: Type.Boolean(),
  joinedAt: dateString,
})

const exportSeatSchema = Type.Object({
  planName: Type.String(),
  label: Type.String(),
})

const exportTimetableReminderSchema = Type.Object({
  timetableId: Type.Integer(),
  title: Type.String(),
  startsAt: dateString,
})

// The tournaments the user set a reminder for, with the start it was sent for (null while it waits)
const exportTournamentReminderSchema = Type.Object({
  tournamentId: Type.Integer(),
  name: Type.String(),
  sentForStart: nullableDateString,
})

const exportDutyShiftSchema = Type.Object({
  id: Type.Integer(),
  title: Type.String(),
  start: dateString,
  end: dateString,
  note: nullableString,
  offeredAt: nullableDateString,
})

const exportHostedFoodRunSchema = Type.Object({
  id: Type.Integer(),
  title: Type.String(),
  description: Type.String(),
  status: Type.String(),
  deadline: dateString,
  createdAt: dateString,
  orderedAt: nullableDateString,
  deliveredAt: nullableDateString,
})

const exportBalanceCardSchema = Type.Object({
  uid: Type.String(),
  linkedAt: dateString,
})

const exportEtiPlayerLinkSchema = Type.Object({
  source: Type.String(),
  sourceKey: Type.String(),
  linkedAt: dateString,
})

const exportAuditEntrySchema = Type.Object({
  createdAt: dateString,
  method: Type.String(),
  routeName: Type.String(),
  url: Type.String(),
  targetId: nullableInteger,
  change: nullableString,
})

export const exportProfilePayloadSchema = Type.Object({
  exportedAt: dateString,
  profile: exportProfileSchema,
  orders: Type.Array(exportOrderSchema),
  balanceTransactions: Type.Array(exportBalanceTransactionSchema),
  foodRunShares: Type.Array(exportFoodRunShareSchema),
  tournamentTeams: Type.Array(exportTournamentTeamSchema),
  pollVotes: Type.Array(exportPollVoteSchema),
  boardPosts: Type.Array(exportBoardPostSchema),
  helpDeskTickets: Type.Array(exportHelpDeskTicketSchema),
  gameSearches: Type.Array(exportGameSearchSchema),
  seat: Type.Union([exportSeatSchema, Type.Null()]),
  timetableReminders: Type.Array(exportTimetableReminderSchema),
  tournamentReminders: Type.Array(exportTournamentReminderSchema),
  dutyShifts: Type.Array(exportDutyShiftSchema),
  hostedFoodRuns: Type.Array(exportHostedFoodRunSchema),
  balanceCard: Type.Union([exportBalanceCardSchema, Type.Null()]),
  etiPlayerLinks: Type.Array(exportEtiPlayerLinkSchema),
  // The areas the user turned off
  notificationMutes: Type.Array(Type.String()),
  // The names of the games the user follows
  gameFollows: Type.Array(Type.String()),
  // The user's own order of the home page's sections (null follows the party's default) and the ones they hid
  homeLayout: Type.Object({
    order: Type.Union([Type.Array(Type.String()), Type.Null()]),
    hiddenSections: Type.Array(Type.String()),
  }),
  auditEntries: Type.Array(exportAuditEntrySchema),
})

export type ExportProfilePayloadSchema = Static<
  typeof exportProfilePayloadSchema
>
