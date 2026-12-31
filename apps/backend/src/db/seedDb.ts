import { MySql2Database } from 'drizzle-orm/mysql2'
import seedSettings from './seeds/seedSettings'
import seedMarkupContent from './seeds/seedMarkupContent'
import seedMenu from './seeds/seedMenu'
import seedPermissionGroups from './seeds/seedPermissionGroups'
import seedPermissions from './seeds/seedPermissions'
import seedPredefinedPermissions from './seeds/seedPredefinedPermissions'
import seedUsers from './seeds/seedUsers'
import seedGameInformation from './seeds/seedGameInformation'
import seedRules from './seeds/seedRules'
import seedGames from './seeds/seedGames'

// Returns the generated password of the seeded admin, unless initialAdminPassword set one, see seeds/seedUsers.ts
export default async function seedDb(
  db: MySql2Database,
  initialAdminPassword: string | undefined,
) {
  await seedSettings(db)
  await seedMarkupContent(db)
  await seedMenu(db)
  await seedPermissionGroups(db)
  await seedPermissions(db)
  await seedPredefinedPermissions(db)
  const generatedAdminPassword = await seedUsers(db, initialAdminPassword)
  await seedGameInformation(db)
  await seedRules(db)
  await seedGames(db)
  return { generatedAdminPassword }
}
