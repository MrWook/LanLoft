import { Type } from '@fastify/type-provider-typebox'

// The length of the varchar(191) column permissionGroups.name
export const PERMISSION_GROUP_NAME_MAX_LENGTH = 191

// Migrations grant the permissions of new attendee routes to the group of this name, so it can't be renamed or
// removed; what it may do can still be changed
export const ATTENDEE_PERMISSION_GROUP_NAME = 'user'

// The group the seed creates for the orga, which gets the notifications that concern the whole LAN, e.g. a game server
// that went down
export const ADMIN_PERMISSION_GROUP_NAME = 'admin'

// Permissions that amount to every permission, which the admin page points out: the database export holds the password
// hash of every user. Handing out the others is limited to what the requester's own group holds
export const FULL_ADMIN_PERMISSIONS = ['settingsExportDatabase']

// At least one character that is not whitespace
export const permissionGroupNameTypebox = Type.String({
  minLength: 1,
  maxLength: PERMISSION_GROUP_NAME_MAX_LENGTH,
  pattern: '\\S',
})

// The config.name of routes that need a permission, one of the grantable permissions of the list route
export const permissionRouteNamesTypebox = Type.Array(Type.String())
