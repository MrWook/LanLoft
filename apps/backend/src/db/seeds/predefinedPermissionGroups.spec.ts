import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { ADMIN_PERMISSION_GROUP_NAME } from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import {
  ADMIN_ONLY_PERMISSIONS,
  STAFF_GROUP_PERMISSIONS,
  predefinedGrants,
} from './predefinedPermissionGroups'

describe('predefined permission groups', () => {
  it('should give the admin group every staff permission and the admin-only ones', () => {
    const expected = [
      ...new Set([
        ...Object.values(STAFF_GROUP_PERMISSIONS).flat(),
        ...ADMIN_ONLY_PERMISSIONS,
      ]),
    ].sort()
    const actual = predefinedGrants()
      .filter((grant) => grant.groupName === ADMIN_PERMISSION_GROUP_NAME)
      .map((grant) => grant.routeName)
      .sort()

    expect(actual).toEqual(expected)
  })

  it('should list no permission twice within a group', () => {
    const keys = predefinedGrants().map(
      (grant) => `${grant.groupName}:${grant.routeName}`,
    )

    expect(new Set(keys).size).toBe(keys.length)
  })

  // a subset check, so it stays true when later features extend the mapping
  it('should grant in the migration only what the mapping holds', () => {
    const migrations = path.join(__dirname, '../migrations')
    const folder = fs
      .readdirSync(migrations)
      .find((name) => name.endsWith('_predefined_groups'))
    expect(folder).toBeDefined()
    const sql = fs.readFileSync(
      path.join(migrations, folder!, 'migration.sql'),
      'utf8',
    )
    const pairs = [...sql.matchAll(/'([A-Za-z]+)', '([A-Za-z]+)'/g)].map(
      (match) => `${match[1]}:${match[2]}`,
    )
    const known = new Set(
      predefinedGrants().map(
        (grant) => `${grant.groupName}:${grant.routeName}`,
      ),
    )

    expect(pairs.length).toBeGreaterThan(0)
    expect(pairs.filter((pair) => !known.has(pair))).toEqual([])
  })
})
