import type { MySql2Database } from 'drizzle-orm/mysql2'
import DownloadCategoriesRepository from '../../../../db/repository/DownloadCategories'
import GamesRepository from '../../../../db/repository/Games'

interface PlacementFields {
  categoryId?: { value: string }
  gameName?: { value: string }
  isMustHave?: { value: string }
}

export interface DownloadPlacement {
  categoryId: number | null
  gameName: string | null
  isMustHave: boolean
}

// The schema already limits the fields (digits, a flag, a length), an empty or missing field counts as none.
export const readDownloadPlacement = (
  body: PlacementFields,
): DownloadPlacement => {
  const categoryId = body.categoryId?.value.trim() ?? ''
  const gameName = body.gameName?.value.trim() ?? ''
  return {
    categoryId: categoryId === '' ? null : Number(categoryId),
    gameName: gameName === '' ? null : gameName,
    isMustHave: body.isMustHave?.value === 'true',
  }
}

// Names what does not exist, so a form can't point at a category or a game that is gone. A delete that wins the race
// after this check is caught by the foreign keys, which the route turns into the same answers.
export const findMissingPlacement = async (
  db: MySql2Database,
  placement: DownloadPlacement,
): Promise<'category' | 'game' | null> => {
  if (placement.categoryId !== null) {
    const isKnown = await new DownloadCategoriesRepository(db).exists(
      placement.categoryId,
    )
    if (!isKnown) {
      return 'category'
    }
  }
  if (placement.gameName !== null) {
    const game = await new GamesRepository(db).findByName(placement.gameName)
    if (!game) {
      return 'game'
    }
  }
  return null
}
