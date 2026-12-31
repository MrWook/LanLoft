export enum TournamentMode {
  SINGLE_ELIMINATION = 'singleElimination',
  PLACEMENT_ELIMINATION = 'placementElimination',
  DOUBLE_ELIMINATION = 'doubleElimination',
  GROUPS_PLAYOFFS = 'groupsPlayoffs',
  FFA_RANK_POINTS = 'ffaRankPoints',
  FFA_SCORE = 'ffaScore',
  ROUND_ROBIN = 'roundRobin',
  SWISS = 'swiss',
}

export enum TournamentStatus {
  DRAFT = 'draft',
  REGISTRATION = 'registration',
  CHECK_IN = 'checkIn',
  RUNNING = 'running',
  DONE = 'done',
}

export enum TournamentTeamStatus {
  REGISTERED = 'registered',
  CHECKED_IN = 'checkedIn',
  PLAYING = 'playing',
  NOT_STARTED = 'notStarted',
  // Left a running Swiss tournament: it stays in the standings, but is drawn no more
  WITHDRAWN = 'withdrawn',
}

export enum TournamentMatchStatus {
  PENDING = 'pending',
  READY = 'ready',
  REPORTED = 'reported',
  DISPUTED = 'disputed',
  DONE = 'done',
}

export enum TournamentMatchStage {
  BRACKET = 'bracket',
  LOSERS = 'losers',
  GRAND_FINAL = 'grandFinal',
  THIRD_PLACE = 'thirdPlace',
  PLACEMENT = 'placement',
  GROUP = 'group',
  PLAYOFFS = 'playoffs',
  ROUND = 'round',
}

// What a match is reported with: the score of both sides, the rank of every team, the ranks that earn points or the
// score the game itself counted
export enum TournamentResultKind {
  SCORE = 'score',
  RANK = 'rank',
  RANK_POINTS = 'rankPoints',
  IN_GAME_SCORE = 'inGameScore',
}

// The lengths of the varchar(191) column tournaments.name and the varchar(64) columns of the teams and guests
export const TOURNAMENT_NAME_MAX_LENGTH = 191
export const TOURNAMENT_TEAM_NAME_MAX_LENGTH = 64
export const TOURNAMENT_GUEST_NAME_MAX_LENGTH = 64
export const TOURNAMENT_DESCRIPTION_MAX_LENGTH = 5000
export const TOURNAMENT_RULES_MAX_LENGTH = 20000
export const TOURNAMENT_MAX_TEAM_SIZE = 16
export const TOURNAMENT_MIN_TEAMS = 2
export const TOURNAMENT_MAX_TEAMS = 256
// A score is an integer between 0 and this, an in-game score between its negative and this
export const TOURNAMENT_SCORE_LIMIT = 1_000_000

export const DEFAULT_POINTS_PER_RANK = [10, 8, 6, 5, 4, 3, 2, 1]
