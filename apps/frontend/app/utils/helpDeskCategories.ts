import {
  mdiDesktopTowerMonitor,
  mdiHelpCircle,
  mdiKeyVariant,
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
    [HelpDeskCategory.PASSWORD]: { icon: mdiKeyVariant },
  }

export type CreatableHelpDeskCategory = Exclude<
  HelpDeskCategory,
  HelpDeskCategory.PASSWORD
>

const isCreatable = (
  category: HelpDeskCategory,
): category is CreatableHelpDeskCategory =>
  category !== HelpDeskCategory.PASSWORD

// The categories an attendee may file: a forgotten password has its own form for people who can't log in
export const HELP_DESK_CATEGORY_LIST: CreatableHelpDeskCategory[] =
  Object.values(HelpDeskCategory).filter(isCreatable)
