import {
  mdiDesktopTowerMonitor,
  mdiHelpCircle,
  mdiLan,
  mdiPackageVariant,
} from '@mdi/js'
import { HelpDeskCategory } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'

// Every category gets its own icon, so the cards can be scanned without reading
export const HELP_DESK_CATEGORIES: Record<HelpDeskCategory, { icon: string }> =
  {
    [HelpDeskCategory.HARDWARE]: { icon: mdiDesktopTowerMonitor },
    [HelpDeskCategory.NETWORK]: { icon: mdiLan },
    [HelpDeskCategory.SUPPLIES]: { icon: mdiPackageVariant },
    [HelpDeskCategory.OTHER]: { icon: mdiHelpCircle },
  }

export const HELP_DESK_CATEGORY_LIST: HelpDeskCategory[] =
  Object.values(HelpDeskCategory)
