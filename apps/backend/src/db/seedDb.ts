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
import seedItemTags from './seeds/seedItemTags'
import seedLauncherSettings from './seeds/seedLauncherSettings'
import seedChatRooms from './seeds/seedChatRooms'
import seedDownloadCategories from './seeds/seedDownloadCategories'

// Returns the generated password of the seeded admin, unless initialAdminPassword set one, see seeds/seedUsers.ts.
// Runs in one transaction, as the server seeds only while the settings are empty: a first start that died after the
// settings would otherwise never seed the admin and the permission groups.
export default async function seedDb(
  db: MySql2Database,
  initialAdminPassword: string | undefined,
) {
  return await db.transaction(async (tx) => {
    await seedSettings(tx)
    await seedMarkupContent(tx)
    await seedMenu(tx)
    await seedPermissionGroups(tx)
    await seedPermissions(tx)
    await seedPredefinedPermissions(tx)
    const generatedAdminPassword = await seedUsers(tx, initialAdminPassword)
    await seedGameInformation(tx)
    await seedRules(tx)
    await seedGames(tx)
    await seedItemTags(tx)
    await seedLauncherSettings(tx)
    await seedChatRooms(tx)
    await seedDownloadCategories(tx)
    return { generatedAdminPassword }
  })
}
