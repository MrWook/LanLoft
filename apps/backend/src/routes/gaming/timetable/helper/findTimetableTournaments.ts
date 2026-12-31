import type SettingsRepository from '../../../../db/repository/Settings'
import type TournamentRepository from '../../../../db/repository/Tournament'
import type { TimetableTournamentRow } from '../../../../db/repository/Tournament'

// Whether the timetable shows the tournaments, which also decides whether their starts are reminded of. A database
// without the setting shows them, as the seed and the migration turn it on.
export const isShowingTimetableTournaments = async (
  settingsRepository: Pick<SettingsRepository, 'findValue'>,
): Promise<boolean> => {
  const showTournaments = await settingsRepository.findValue(
    'timetableShowTournaments',
  )
  return showTournaments !== 'false'
}

// The tournaments the timetable shows, none while the setting is off
export const findTimetableTournaments = async (
  settingsRepository: Pick<SettingsRepository, 'findValue'>,
  tournamentRepository: Pick<TournamentRepository, 'listForTimetable'>,
): Promise<TimetableTournamentRow[]> => {
  const isShowing = await isShowingTimetableTournaments(settingsRepository)
  if (!isShowing) {
    return []
  }

  return await tournamentRepository.listForTimetable()
}
