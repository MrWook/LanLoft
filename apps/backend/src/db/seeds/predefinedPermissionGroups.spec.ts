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
    // the first row of the union names its columns with an alias
    const pairs = [
      ...sql.matchAll(
        /'([A-Za-z]+)'(?: AS `\w+`)?, '([A-Za-z]+)'(?: AS `\w+`)?/g,
      ),
    ].map((match) => `${match[1]}:${match[2]}`)
    // every row of the grants table starts with SELECT and a quoted group name; the outer select names columns
    const rows = sql.match(/SELECT '[A-Za-z]+'(?: AS `\w+`)?, '/g) ?? []
    // a later migration deletes the permissions whose routes are gone, which takes their grants along
    const removed = new Set(
      fs
        .readdirSync(migrations)
        .filter((name) => name > folder!)
        .flatMap((name) => {
          const later = fs.readFileSync(
            path.join(migrations, name, 'migration.sql'),
            'utf8',
          )
          return [
            ...later.matchAll(
              /DELETE FROM `permissions` WHERE `name` IN \(([^)]*)\)/g,
            ),
          ].flatMap((match) => [...match[1].matchAll(/'([A-Za-z]+)'/g)])
        })
        .map((match) => match[1]),
    )
    const known = new Set(
      predefinedGrants().map(
        (grant) => `${grant.groupName}:${grant.routeName}`,
      ),
    )

    expect(pairs.length).toBeGreaterThan(0)
    expect(pairs).toHaveLength(rows.length)
    expect(
      pairs.filter(
        (pair) => !known.has(pair) && !removed.has(pair.split(':')[1]),
      ),
    ).toEqual([])
  })
})
