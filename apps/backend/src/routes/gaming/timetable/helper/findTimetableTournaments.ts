import type SettingsRepository from '../../../../db/repository/Settings'
import type TournamentRepository from '../../../../db/repository/Tournament'
import type { TimetableTournamentRow } from '../../../../db/repository/Tournament'

// The tournaments the timetable shows, none while the setting is off. A database without the setting shows them, as
// the seed and the migration turn it on.
export const findTimetableTournaments = async (
  settingsRepository: Pick<SettingsRepository, 'findValue'>,
  tournamentRepository: Pick<TournamentRepository, 'listForTimetable'>,
): Promise<TimetableTournamentRow[]> => {
  const showTournaments = await settingsRepository.findValue(
    'timetableShowTournaments',
  )
  if (showTournaments === 'false') {
    return []
  }

  return await tournamentRepository.listForTimetable()
}
