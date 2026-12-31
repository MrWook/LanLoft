import { Type } from '@fastify/type-provider-typebox'

// The length of the varchar(191) column permissionGroups.name
export const PERMISSION_GROUP_NAME_MAX_LENGTH = 191

// Migrations grant the permissions of new attendee routes to the group of this name, so it can't be renamed or
// removed; what it may do can still be changed
export const ATTENDEE_PERMISSION_GROUP_NAME = 'user'

// The group the seed creates for the orga, which gets the notifications that concern the whole LAN, e.g. a game server
// that went down
export const ADMIN_PERMISSION_GROUP_NAME = 'admin'

// The groups of the staff that the seed creates next to admin and user, each for one area of the party
export const STAFF_PERMISSION_GROUP_NAMES = [
  'orga',
  'content',
  'tournaments',
  'orders',
  'entrance',
  'servers',
] as const

export type StaffPermissionGroupName =
  (typeof STAFF_PERMISSION_GROUP_NAMES)[number]

// The group whose members get the notifications about the game servers
export const SERVERS_PERMISSION_GROUP_NAME: StaffPermissionGroupName = 'servers'

// The group whose members get the notifications about an item running low, next to admin
export const ORDERS_PERMISSION_GROUP_NAME: StaffPermissionGroupName = 'orders'

// The group whose members get the notifications about a taken duty shift, next to admin
export const ORGA_PERMISSION_GROUP_NAME: StaffPermissionGroupName = 'orga'

// In the order of their ids in a seeded database
export const PREDEFINED_PERMISSION_GROUP_NAMES: string[] = [
  ADMIN_PERMISSION_GROUP_NAME,
  ATTENDEE_PERMISSION_GROUP_NAME,
  ...STAFF_PERMISSION_GROUP_NAMES,
]

// Migrations grant to these two by name, so they can't be renamed or removed; the staff groups can
export const UNREMOVABLE_PERMISSION_GROUP_NAMES = [
  ADMIN_PERMISSION_GROUP_NAME,
  ATTENDEE_PERMISSION_GROUP_NAME,
]

// The column permissionGroups.name is case-insensitive, so Orga is the group orga and the checks ignore the case
export const isPredefinedPermissionGroup = (name: string) =>
  PREDEFINED_PERMISSION_GROUP_NAMES.includes(name.toLowerCase())

export const isUnremovablePermissionGroup = (name: string) =>
  UNREMOVABLE_PERMISSION_GROUP_NAMES.includes(name.toLowerCase())

// Permissions that amount to every permission, which the admin page points out: the database export and the backup
// hold the password hash of every user. Handing out the others is limited to what the requester's own group holds
export const FULL_ADMIN_PERMISSIONS: readonly string[] = [
  'settingsExportDatabase',
  'settingsBackup',
]

// At least one character that is not whitespace
export const permissionGroupNameTypebox = Type.String({
  minLength: 1,
  maxLength: PERMISSION_GROUP_NAME_MAX_LENGTH,
  pattern: '\\S',
})

// The config.name of routes that need a permission, one of the grantable permissions of the list route
export const permissionRouteNamesTypebox = Type.Array(Type.String())
