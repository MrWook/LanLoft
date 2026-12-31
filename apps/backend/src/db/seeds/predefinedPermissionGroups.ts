import {
  ADMIN_PERMISSION_GROUP_NAME,
  STAFF_PERMISSION_GROUP_NAMES,
  type StaffPermissionGroupName,
} from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'

export const STAFF_GROUP_PERMISSIONS: Record<
  StaffPermissionGroupName,
  string[]
> = {
  orga: [
    'timetableCreate',
    'timetableEdit',
    'timetableDelete',
    'dutyCreate',
    'dutyEdit',
    'dutyDelete',
    'announcementsAdminList',
    'announcementsCreate',
    'announcementsDelete',
    'announcementsScheduledEdit',
    'announcementsScheduledDelete',
    'sponsorsAdminList',
    'sponsorsCreate',
    'sponsorsEdit',
    'sponsorsDelete',
    'pollCreate',
    'pollEdit',
    'pollClose',
    'pollDelete',
    'feedbackList',
    'feedbackHandle',
    'boardModerate',
    'gameSearchRemove',
    'deletePlaying',
    'deletePlayingMachine',
    'playingLinkEdit',
    'seatingPlansList',
    'seatingPlanGet',
    'seatingPlanCreate',
    'seatingPlanEdit',
    'seatingPlanDelete',
    'seatingPlanActivate',
    'seatingClear',
    'helpDeskQueue',
    'helpDeskClaim',
    'faqQuestionAdd',
  ],
  content: [
    'rulesCreate',
    'rulesEdit',
    'rulesDelete',
    'markupCreate',
    'markupCreateFile',
    'markupEdit',
    'markupDelete',
    'downloadsCreate',
    'downloadsEdit',
    'downloadsDelete',
    'gameInformationCreate',
    'gameInformationEdit',
    'gameInformationDelete',
    'gameInformationUpdateContent',
    'gamesList',
    'gamesMerge',
    'gamesUpdateData',
  ],
  tournaments: [
    'tournamentCreate',
    'tournamentEdit',
    'tournamentDelete',
    'tournamentStart',
    'tournamentStatus',
    'tournamentReset',
    'tournamentSetResult',
    'tournamentSeedsEdit',
    'tournamentMatchServer',
    'tournamentTeamAdd',
    'tournamentTeamEdit',
    'tournamentTeamRemove',
    'tournamentMemberAdd',
    'tournamentMemberRemove',
  ],
  orders: [
    'ordersAdminList',
    'ordersAdminUpdate',
    'ordersAdminRemove',
    'ordersAdminSell',
    'ordersAdminReport',
    'ordersCatalogList',
    'ordersCatalogEdit',
    'ordersShoppingList',
    'ordersRestock',
    'ordersBalanceView',
    'ordersBalanceEdit',
    'foodRunsManage',
    'restaurantsManage',
  ],
  entrance: [
    'attendanceList',
    'attendanceUpdate',
    'usersList',
    'usersPendingCount',
    'usersApprove',
    'seatingAssign',
  ],
  servers: ['gameServerCreate', 'gameServerEdit', 'gameServerDelete'],
}

// What only the admin group holds: the settings, the groups, the user accounts and the archive of a party
export const ADMIN_ONLY_PERMISSIONS: string[] = [
  'settingsEdit',
  'settingsExportDatabase',
  'settingsVersion',
  'settingsBackup',
  'permissionGroupsList',
  'permissionGroupsCreate',
  'permissionGroupsEdit',
  'permissionGroupsDelete',
  'usersCreate',
  'usersEdit',
  'usersDelete',
  'partiesArchive',
  'simulationStatus',
  'launcherSettingsList',
  'launcherSettingsEdit',
]

// The admin group holds every staff permission and the admin-only ones, so a new staff permission reaches it too
export function predefinedGrants(): { groupName: string; routeName: string }[] {
  const staff = STAFF_PERMISSION_GROUP_NAMES.flatMap((groupName) =>
    STAFF_GROUP_PERMISSIONS[groupName].map((routeName) => ({
      groupName,
      routeName,
    })),
  )
  const adminNames = new Set([
    ...STAFF_PERMISSION_GROUP_NAMES.flatMap(
      (groupName) => STAFF_GROUP_PERMISSIONS[groupName],
    ),
    ...ADMIN_ONLY_PERMISSIONS,
  ])
  const admin = [...adminNames].map((routeName) => ({
    groupName: ADMIN_PERMISSION_GROUP_NAME,
    routeName,
  }))
  return [...staff, ...admin]
}
