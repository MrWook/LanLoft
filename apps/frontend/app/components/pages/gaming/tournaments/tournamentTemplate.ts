import { addMinutes } from 'date-fns'
import type { TournamentDetails } from '@repo/shared/src/api/gaming/tournaments/tournamentDetails.schema'
import {
  TOURNAMENT_TEMPLATE_MAX_OFFSET_MINUTES,
  type TournamentTemplate,
  type TournamentTemplateBodySchema,
} from '@repo/shared/src/api/gaming/tournaments/templates.schema'

const MILLISECONDS_PER_MINUTE = 60_000

// Before the settings loaded, or with a start that is no date, there is no start of the party to measure from.
const isValidDate = (date: Date) => !Number.isNaN(date.getTime())

// The minutes from the party's start to the tournament's, null without a party start and for a start further away than
// a template stores (the backend refuses it).
export const getStartOffsetMinutes = (
  startsAt: string,
  partyStart: Date,
): number | null => {
  const start = new Date(startsAt)
  if (!isValidDate(partyStart) || !isValidDate(start)) {
    return null
  }
  const minutes = Math.round(
    (start.getTime() - partyStart.getTime()) / MILLISECONDS_PER_MINUTE,
  )
  return Math.abs(minutes) <= TOURNAMENT_TEMPLATE_MAX_OFFSET_MINUTES
    ? minutes
    : null
}

// The start of a tournament made from a template, null while the template has no offset or the party no start
export const getStartFromOffset = (
  startOffsetMinutes: TournamentTemplate['startOffsetMinutes'],
  partyStart: Date,
): Date | null => {
  if (startOffsetMinutes === null || !isValidDate(partyStart)) {
    return null
  }
  return addMinutes(partyStart, startOffsetMinutes)
}

export const toTemplateBody = (
  tournament: TournamentDetails['tournament'],
  name: string,
  partyStart: Date,
): TournamentTemplateBodySchema => ({
  name,
  gameName: tournament.gameName,
  mode: tournament.mode,
  teamSize: tournament.teamSize,
  minTeamSize: tournament.minTeamSize,
  maxTeams: tournament.maxTeams,
  description: tournament.description,
  rules: tournament.rules,
  settings: tournament.settings,
  startOffsetMinutes: getStartOffsetMinutes(tournament.startsAt, partyStart),
})

// A rename keeps everything else, the edit route takes the whole template
export const toRenamedBody = (
  template: TournamentTemplate,
  name: string,
): TournamentTemplateBodySchema => {
  return {
    name,
    gameName: template.gameName,
    mode: template.mode,
    teamSize: template.teamSize,
    minTeamSize: template.minTeamSize,
    maxTeams: template.maxTeams,
    description: template.description,
    rules: template.rules,
    settings: template.settings,
    startOffsetMinutes: template.startOffsetMinutes,
  }
}
