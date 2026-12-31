import { MySql2Database } from 'drizzle-orm/mysql2'
import permissionsTable from '../schema/permissions'

export default async function seedPermissions(db: MySql2Database) {
  await db
    .insert(permissionsTable)
    .values([
      { id: 1, routeName: 'gameSearchCreate', permissionGroupId: 2 },
      { id: 2, routeName: 'gameSearchJoin', permissionGroupId: 2 },
      { id: 3, routeName: 'gameSearchUpdateStatus', permissionGroupId: 2 },
      { id: 4, routeName: 'profileUpdate', permissionGroupId: 2 },
      { id: 5, routeName: 'seatingCheckIn', permissionGroupId: 2 },
      { id: 6, routeName: 'tournamentJoin', permissionGroupId: 2 },
      { id: 7, routeName: 'tournamentUpdateWinner', permissionGroupId: 2 },
      { id: 8, routeName: 'ordersList', permissionGroupId: 2 },
      { id: 9, routeName: 'ordersCreate', permissionGroupId: 2 },
      { id: 10, routeName: 'ordersUpdate', permissionGroupId: 2 },
      { id: 12, routeName: 'pollVote', permissionGroupId: 2 },
      { id: 13, routeName: 'tournamentTeamJoin', permissionGroupId: 2 },
      { id: 14, routeName: 'tournamentLeave', permissionGroupId: 2 },
      { id: 15, routeName: 'tournamentCheckIn', permissionGroupId: 2 },
      { id: 16, routeName: 'tournamentTeamRename', permissionGroupId: 2 },
      { id: 17, routeName: 'tournamentTeamKick', permissionGroupId: 2 },
      { id: 18, routeName: 'tournamentConfirmResult', permissionGroupId: 2 },
      { id: 19, routeName: 'tournamentDisputeResult', permissionGroupId: 2 },
      { id: 20, routeName: 'profilePushSubscribe', permissionGroupId: 2 },
      { id: 21, routeName: 'profilePushUnsubscribe', permissionGroupId: 2 },
      { id: 22, routeName: 'profileDetail', permissionGroupId: 2 },
      { id: 23, routeName: 'profileEdit', permissionGroupId: 2 },
      { id: 24, routeName: 'attendeesList', permissionGroupId: 2 },
      { id: 25, routeName: 'timetableRemind', permissionGroupId: 2 },
      { id: 26, routeName: 'timetableReminders', permissionGroupId: 2 },
      { id: 27, routeName: 'boardList', permissionGroupId: 2 },
      { id: 28, routeName: 'boardCreate', permissionGroupId: 2 },
      { id: 29, routeName: 'boardEdit', permissionGroupId: 2 },
      { id: 30, routeName: 'boardDelete', permissionGroupId: 2 },
      { id: 31, routeName: 'boardLend', permissionGroupId: 2 },
      { id: 32, routeName: 'boardBorrowRequest', permissionGroupId: 2 },
      { id: 33, routeName: 'dutyList', permissionGroupId: 2 },
      { id: 34, routeName: 'helpDeskCreate', permissionGroupId: 2 },
      { id: 35, routeName: 'helpDeskMine', permissionGroupId: 2 },
      { id: 36, routeName: 'helpDeskClose', permissionGroupId: 2 },
      { id: 38, routeName: 'auditLogList', permissionGroupId: 1 },
      { id: 39, routeName: 'foodRunsList', permissionGroupId: 2 },
      { id: 40, routeName: 'foodRunsJoin', permissionGroupId: 2 },
      { id: 41, routeName: 'foodRunsHost', permissionGroupId: 2 },
      { id: 42, routeName: 'playingClaim', permissionGroupId: 2 },
      { id: 43, routeName: 'profileNotificationsDetail', permissionGroupId: 2 },
      { id: 44, routeName: 'profileNotificationsEdit', permissionGroupId: 2 },
    ])
    .execute()
}
