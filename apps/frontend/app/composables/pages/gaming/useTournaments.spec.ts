import { describe, expect, it, vi } from 'vitest'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import de from '~~/i18n/locales/de.json'
import en from '~~/i18n/locales/en.json'
import {
  TournamentMatchStatus,
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import useTournaments from './useTournaments'

vi.mock('~/composables/utils/useApiCall')

type Tournaments = ReturnType<typeof useTournaments>

const tournamentBody = {
  name: 'CS2 Cup',
  gameName: 'Counter-Strike 2',
  mode: TournamentMode.SINGLE_ELIMINATION,
  startsAt: '2019-11-22T18:00:00.000Z',
  teamSize: 5,
  minTeamSize: 4,
  maxTeams: 16,
  description: 'Best of three',
  rules: '',
  settings: { matchSize: 2, bestOf: 3 },
}

const result = [
  { teamId: 1, score: 16, rank: null },
  { teamId: 2, score: 12, rank: null },
]

const loadedMatch = {
  status: TournamentMatchStatus.REPORTED,
  teams: [
    { teamId: 1, score: 13, rank: null },
    { teamId: 2, score: 16, rank: null },
  ],
}

const editBody = { ...tournamentBody, loaded: tournamentBody }

const messages = 'pages.tournaments.messages'

// Every call with the request it sends, the message path is the third argument
const requests: [string, (tournaments: Tournaments) => unknown, unknown[]][] = [
  ['list the tournaments', (t) => t.apiList(), ['/gaming/tournaments', {}]],
  [
    'load the current matches',
    (t) => t.apiCurrent(),
    ['/gaming/tournaments/current', {}],
  ],
  [
    'load the details of a tournament',
    (t) => t.apiDetails(3),
    ['/gaming/tournaments/3', {}],
  ],
  [
    'create a tournament',
    (t) => t.apiCreate(tournamentBody),
    ['/gaming/tournaments', { method: 'post', body: tournamentBody }],
  ],
  [
    'delete a tournament',
    (t) => t.apiDelete(3),
    ['/gaming/tournaments/3', { method: 'delete' }],
  ],
  [
    'set the status of a tournament',
    (t) => t.apiSetStatus(3, TournamentStatus.CHECK_IN),
    [
      '/gaming/tournaments/3/status',
      { method: 'put', body: { status: 'checkIn' } },
      `${messages}.setStatus`,
    ],
  ],
  [
    'start a tournament',
    (t) => t.apiStart(3),
    ['/gaming/tournaments/3/start', { method: 'post' }, `${messages}.start`],
  ],
  [
    'reset a tournament',
    (t) => t.apiReset(3),
    ['/gaming/tournaments/3/reset', { method: 'post' }, `${messages}.reset`],
  ],
  [
    'sign up for a tournament with a team name',
    (t) => t.apiSignUp(3, 'Team A'),
    [
      '/gaming/tournaments/3/teams',
      { method: 'post', body: { name: 'Team A' } },
      `${messages}.signUp`,
    ],
  ],
  [
    'sign up for a tournament without a team name',
    (t) => t.apiSignUp(3),
    [
      '/gaming/tournaments/3/teams',
      { method: 'post', body: {} },
      `${messages}.signUp`,
    ],
  ],
  [
    'join a team of a tournament',
    (t) => t.apiJoinTeam(3, 5),
    [
      '/gaming/tournaments/3/teams/5/join',
      { method: 'post' },
      `${messages}.joinTeam`,
    ],
  ],
  [
    'leave a tournament',
    (t) => t.apiLeave(3),
    ['/gaming/tournaments/3/leave', { method: 'post' }, `${messages}.leave`],
  ],
  [
    'check in for a tournament',
    (t) => t.apiCheckIn(3, true),
    [
      '/gaming/tournaments/3/check-in',
      { method: 'put', body: { checkedIn: true } },
      `${messages}.checkIn`,
    ],
  ],
  [
    'check out of a tournament',
    (t) => t.apiCheckIn(3, false),
    [
      '/gaming/tournaments/3/check-in',
      { method: 'put', body: { checkedIn: false } },
      `${messages}.checkIn`,
    ],
  ],
  [
    'rename a team of a tournament',
    (t) => t.apiRenameTeam(3, 5, 'Team B'),
    [
      '/gaming/tournaments/3/teams/5',
      { method: 'put', body: { name: 'Team B' } },
      `${messages}.renameTeam`,
    ],
  ],
  [
    'kick a member out of a team',
    (t) => t.apiKickMember(3, 5, 9),
    [
      '/gaming/tournaments/3/teams/5/members/9',
      { method: 'delete' },
      `${messages}.kickMember`,
    ],
  ],
  [
    'add a team to a tournament as an admin',
    (t) =>
      t.apiAdminAddTeam(3, {
        name: 'Team C',
        members: [{ username: 'anna' }, { guestName: 'Ben' }],
      }),
    [
      '/gaming/tournaments/3/admin/teams',
      {
        method: 'post',
        body: {
          name: 'Team C',
          members: [{ username: 'anna' }, { guestName: 'Ben' }],
        },
      },
    ],
  ],
  [
    'edit a team as an admin',
    (t) => t.apiAdminEditTeam(3, 5, { name: 'Team D', checkedIn: true }),
    [
      '/gaming/tournaments/3/admin/teams/5',
      { method: 'put', body: { name: 'Team D', checkedIn: true } },
    ],
  ],
  [
    'remove a team as an admin',
    (t) => t.apiAdminRemoveTeam(3, 5),
    ['/gaming/tournaments/3/admin/teams/5', { method: 'delete' }],
  ],
  [
    'drop a team out of a Swiss tournament',
    (t) => t.apiWithdrawTeam(3, 5),
    [
      '/gaming/tournaments/3/admin/teams/5/withdraw',
      { method: 'post' },
      `${messages}.withdrawTeam`,
    ],
  ],
  [
    'add a member to a team as an admin',
    (t) => t.apiAdminAddMember(3, 5, { guestName: 'Ben' }),
    [
      '/gaming/tournaments/3/admin/teams/5/members',
      { method: 'post', body: { guestName: 'Ben' } },
    ],
  ],
  [
    'remove a member as an admin',
    (t) => t.apiAdminRemoveMember(3, 9),
    ['/gaming/tournaments/3/admin/members/9', { method: 'delete' }],
  ],
  [
    'set the seeds of a tournament',
    (t) => t.apiSetSeeds(3, [5, 4, 6]),
    [
      '/gaming/tournaments/3/admin/seeds',
      { method: 'put', body: { teamIds: [5, 4, 6] } },
      `${messages}.setSeeds`,
    ],
  ],
  [
    'report the result of a match',
    (t) => t.apiReport(3, 7, result),
    [
      '/gaming/tournaments/3/matches/7/report',
      { method: 'post', body: { teams: result } },
      `${messages}.report`,
    ],
  ],
  [
    'set the server of a match',
    (t) => t.apiSetServer(3, 7, 2),
    [
      '/gaming/tournaments/3/matches/7/server',
      { method: 'put', body: { gameServerId: 2 } },
      `${messages}.setServer`,
    ],
  ],
  [
    'clear the server of a match',
    (t) => t.apiSetServer(3, 7, null),
    [
      '/gaming/tournaments/3/matches/7/server',
      { method: 'put', body: { gameServerId: null } },
      `${messages}.setServer`,
    ],
  ],
]

// The calls that send what the user saw and tell a refusal over a change meanwhile apart from any other failure: each
// with the request it sends and the error code of that refusal
const staleRequests: [
  string,
  (tournaments: Tournaments) => Promise<string>,
  unknown[],
  string,
  string,
][] = [
  [
    'update a tournament',
    (t) => t.apiUpdate(3, editBody),
    ['/gaming/tournaments/3', { method: 'put', body: editBody }, undefined],
    'tournamentChanged',
    'tournamentChanged',
  ],
  [
    'confirm the result of a match',
    (t) => t.apiConfirm(3, 7, { teams: loadedMatch.teams }),
    [
      '/gaming/tournaments/3/matches/7/confirm',
      { method: 'post', body: { loaded: { teams: loadedMatch.teams } } },
      `${messages}.confirm`,
    ],
    'tournamentMatchChanged',
    'matchChanged',
  ],
  [
    'dispute the result of a match',
    (t) => t.apiDispute(3, 7, { teams: loadedMatch.teams }),
    [
      '/gaming/tournaments/3/matches/7/dispute',
      { method: 'post', body: { loaded: { teams: loadedMatch.teams } } },
      `${messages}.dispute`,
    ],
    'tournamentMatchChanged',
    'matchChanged',
  ],
  [
    'set the result of a match as an admin',
    (t) => t.apiSetResult(3, 7, result, loadedMatch),
    [
      '/gaming/tournaments/3/matches/7/result',
      { method: 'put', body: { teams: result, loaded: loadedMatch } },
      `${messages}.setResult`,
    ],
    'tournamentMatchChanged',
    'matchChanged',
  ],
]

const permissions = [
  ['isAllowedToAdd', 'tournamentCreate'],
  ['isAllowedToEdit', 'tournamentEdit'],
  ['isAllowedToDelete', 'tournamentDelete'],
  ['isAllowedToChangeStatus', 'tournamentStatus'],
  ['isAllowedToStart', 'tournamentStart'],
  ['isAllowedToReset', 'tournamentReset'],
  ['isAllowedToManageTeams', 'tournamentTeamAdd'],
  ['isAllowedToSetResult', 'tournamentSetResult'],
  ['isAllowedToSetServer', 'tournamentMatchServer'],
  ['isAllowedToSignUp', 'tournamentJoin'],
  ['isAllowedToJoinTeam', 'tournamentTeamJoin'],
  ['isAllowedToLeave', 'tournamentLeave'],
  ['isAllowedToCheckIn', 'tournamentCheckIn'],
  ['isAllowedToReport', 'tournamentUpdateWinner'],
  ['isAllowedToConfirm', 'tournamentConfirmResult'],
  ['isAllowedToDispute', 'tournamentDisputeResult'],
  ['isAllowedToRenameTeam', 'tournamentTeamRename'],
  ['isAllowedToKick', 'tournamentTeamKick'],
  ['isAllowedToRemoveTeam', 'tournamentTeamRemove'],
  ['isAllowedToWithdraw', 'tournamentTeamWithdraw'],
  ['isAllowedToAddMember', 'tournamentMemberAdd'],
  ['isAllowedToRemoveMember', 'tournamentMemberRemove'],
  ['isAllowedToEditSeeds', 'tournamentSeedsEdit'],
  ['isAllowedToEditTeam', 'tournamentTeamEdit'],
] as const

describe('useTournaments', () => {
  it.each(requests)('should %s', async (_, request, args) => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 3 })

    expect(await request(useTournaments())).toEqual({ id: 3 })
    expect(useApiCall).toHaveBeenCalledOnce()
    expect(useApiCall).toHaveBeenCalledWith(...args)
  })

  describe.each(staleRequests)(
    'when asked to %s',
    (_, request, args, staleCode, staleResult) => {
      it('should send what the user saw and answer saved', async () => {
        vi.mocked(useApiCall).mockResolvedValue({ id: 3 })

        expect(await request(useTournaments())).toBe('saved')
        expect(useApiCall).toHaveBeenCalledOnce()
        expect(useApiCall).toHaveBeenCalledWith(...args, expect.any(Function))
      })

      it(`should answer ${staleResult} when the server refuses it with ${staleCode} and keep the toast`, async () => {
        vi.mocked(useApiCall).mockImplementation(
          async (_url, _options, _messagePath, onError) => {
            expect(onError?.(staleCode)).toBe(false)
            return null
          },
        )

        expect(await request(useTournaments())).toBe(staleResult)
      })

      it('should answer failed on any other error', async () => {
        vi.mocked(useApiCall).mockImplementation(
          async (_url, _options, _messagePath, onError) => {
            expect(onError?.('notFound')).toBe(false)
            return null
          },
        )

        expect(await request(useTournaments())).toBe('failed')
      })
    },
  )

  // The page shows that the tournament does not exist, any other failure still toasts
  it('should tell the page of a tournament that does not exist and leave out its toast', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    const onNotFound = vi.fn()
    await useTournaments().apiDetails(3, onNotFound)
    const onError = vi.mocked(useApiCall).mock.lastCall![3]!

    expect(onError('internalServerError')).toBe(false)
    expect(onNotFound).not.toHaveBeenCalled()
    expect(onError('notFound')).toBe(true)
    expect(onNotFound).toHaveBeenCalledOnce()
  })

  it('should return nothing when the request failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useTournaments().apiDetails(3)).toBeNull()
  })

  it.each(permissions)('should grant %s with %s', (permission, routeName) => {
    const tournaments = useTournaments()

    expect(tournaments[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(tournaments[permission].value).toBe(true)
  })

  it('should not grant a permission with the route of another one', () => {
    const tournaments = useTournaments()

    grantPermissions('tournamentJoin')

    const granted = permissions.filter(
      ([permission]) => tournaments[permission].value,
    )
    expect(granted).toEqual([['isAllowedToSignUp', 'tournamentJoin']])
  })
})

type Texts = Record<string, unknown>

const flatten = (texts: Texts, prefix = ''): Record<string, string> =>
  Object.entries(texts).reduce<Record<string, string>>(
    (flat, [key, value]) => ({
      ...flat,
      ...(typeof value === 'object' && value !== null
        ? flatten(value as Texts, `${prefix}${key}.`)
        : { [`${prefix}${key}`]: String(value) }),
    }),
    {},
  )

const placeholders = (text: string) =>
  (text.match(/\{[^}]*\}/g) ?? []).sort().join(' ')

const tournamentErrorCodes = [
  'tournamentNotOpen',
  'tournamentNotRunning',
  'tournamentFull',
  'tournamentTeamFull',
  'tournamentAlreadySignedUp',
  'tournamentNotSignedUp',
  'tournamentTeamNameTaken',
  'tournamentTeamIncomplete',
  'tournamentNotParticipant',
  'tournamentOwnReport',
  'tournamentMatchNotReady',
  'tournamentResultInvalid',
  'tournamentResultLocked',
  'tournamentNotEnoughTeams',
  'tournamentNotEnoughTeamsForGroups',
  'tournamentSettingsInvalid',
  'tournamentSettingsLocked',
  'tournamentLimitBelowSignUps',
  'tournamentMatchChanged',
  'tournamentChanged',
  'tournamentTemplateNameTaken',
  'tournamentTemplateNotFound',
  'tournamentWithdrawUnsupported',
]

describe('the tournament texts', () => {
  const germanTexts = flatten(de.pages.tournaments)
  const englishTexts = flatten(en.pages.tournaments)
  const germanErrors = flatten(de.fetch.errors)
  const englishErrors = flatten(en.fetch.errors)

  it('should have the same keys in German and English', () => {
    expect(Object.keys(germanTexts).length).toBeGreaterThan(0)
    expect(Object.keys(englishTexts).sort()).toEqual(
      Object.keys(germanTexts).sort(),
    )
  })

  it('should have no empty text', () => {
    const empty = [
      ...Object.entries(germanTexts),
      ...Object.entries(englishTexts),
    ].filter(([, text]) => text.trim() === '')

    expect(empty).toEqual([])
  })

  it('should keep the menu entry of the tournaments', () => {
    expect(de.menu.gaming.tournaments).toBe('Turniere')
    expect(en.menu.gaming.tournaments).toBeTruthy()
  })

  it('should translate every tournament error code in both languages', () => {
    const codesOf = (errors: Record<string, string>) =>
      Object.keys(errors)
        .filter((key) => key.startsWith('tournament'))
        .sort()

    expect(codesOf(germanErrors)).toEqual([...tournamentErrorCodes].sort())
    expect(codesOf(englishErrors)).toEqual([...tournamentErrorCodes].sort())
  })

  it('should use the same placeholders and plural forms in both languages', () => {
    const differing = Object.keys(germanTexts).filter(
      (key) =>
        placeholders(germanTexts[key]) !== placeholders(englishTexts[key]) ||
        germanTexts[key].split('|').length !==
          englishTexts[key].split('|').length,
    )

    expect(differing).toEqual([])
  })

  it('should keep the syntax characters of vue-i18n out of the texts', () => {
    const errorTexts = Object.entries({ ...germanErrors, ...englishErrors })
      .filter(([key]) => key.startsWith('tournament'))
      .map(([, text]) => text)
    const texts = [
      ...Object.values(germanTexts),
      ...Object.values(englishTexts),
      ...errorTexts,
    ]

    // a linked message (@), a $ or a brace that is no placeholder breaks the translation
    const broken = texts.filter((text) =>
      /[@${}]/.test(text.replace(/\{[A-Za-z]+\}/g, '')),
    )
    expect(broken).toEqual([])
    // the error texts have a single form
    expect(errorTexts.filter((text) => text.includes('|'))).toEqual([])
  })

  it('should not word joining a tournament like logging in', () => {
    // Anmelden and Abmelden are the login and the logout of the app
    const german = [
      ...Object.entries(germanTexts),
      ...Object.entries(germanErrors).filter(([key]) =>
        key.startsWith('tournament'),
      ),
    ]

    expect(german.filter(([, text]) => /(an|ab)(ge)?meld/i.test(text))).toEqual(
      [],
    )
  })

  it('should have a success text and no error text for every message path', () => {
    const messagePaths = [...requests, ...staleRequests]
      .map(([, , args]) => args[2])
      .filter((path): path is string => typeof path === 'string')

    expect(messagePaths.length).toBeGreaterThan(0)
    messagePaths.forEach((path) => {
      const key = path.replace('pages.tournaments.', '')

      expect(germanTexts[`${key}.success`]).toBeTruthy()
      expect(englishTexts[`${key}.success`]).toBeTruthy()
      // an error text replaces the text of the error code the backend sends
      expect(germanTexts[`${key}.error`]).toBeUndefined()
      expect(englishTexts[`${key}.error`]).toBeUndefined()
    })
  })
})
