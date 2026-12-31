import { describe, expect, it, vi } from 'vitest'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import de from '~~/apps/i18n/locales/de.json'
import en from '~~/apps/i18n/locales/en.json'
import type { CreateGameSearchBodySchema } from '@repo/shared/src/api/gaming/gameSearch/createGameSearch.schema'
import type { GameSearchAction } from '~/utils/gameSearchActions'
import useGameSearch from './useGameSearch'

vi.mock('~/composables/utils/useApiCall')

type GameSearch = ReturnType<typeof useGameSearch>

const messages = 'pages.gameSearch.messages'

const body: CreateGameSearchBodySchema = {
  gameName: 'Counter-Strike 2',
  note: 'Wingman on Inferno',
  maxPlayers: 4,
}

// Every call with the request it sends, the message path is the third argument
const requests: [string, (gameSearch: GameSearch) => unknown, unknown[]][] = [
  ['list the searches', (g) => g.apiList(), ['/gaming/game-search', {}]],
  ['list the games', (g) => g.apiGames(), ['/gaming/game-search/games', {}]],
  [
    'create a search',
    (g) => g.apiCreate(body),
    ['/gaming/game-search', { method: 'post', body }, `${messages}.create`],
  ],
  [
    'join a search',
    (g) => g.apiAction(5, 'join'),
    ['/gaming/game-search/5/players/me', { method: 'put' }, `${messages}.join`],
  ],
  [
    'leave a search',
    (g) => g.apiAction(5, 'leave'),
    [
      '/gaming/game-search/5/players/me',
      { method: 'delete' },
      `${messages}.leave`,
    ],
  ],
  [
    'start a search',
    (g) => g.apiAction(5, 'start'),
    [
      '/gaming/game-search/5/status',
      { method: 'put', body: { status: 'running' } },
      `${messages}.start`,
    ],
  ],
  [
    'reopen a search',
    (g) => g.apiAction(5, 'reopen'),
    [
      '/gaming/game-search/5/status',
      { method: 'put', body: { status: 'open' } },
      `${messages}.reopen`,
    ],
  ],
  [
    'cancel a search',
    (g) => g.apiAction(5, 'cancel'),
    [
      '/gaming/game-search/5/status',
      { method: 'put', body: { status: 'done' } },
      `${messages}.cancel`,
    ],
  ],
  [
    'finish a search',
    (g) => g.apiAction(5, 'finish'),
    [
      '/gaming/game-search/5/status',
      { method: 'put', body: { status: 'done' } },
      `${messages}.finish`,
    ],
  ],
  [
    'remove a search',
    (g) => g.apiAction(5, 'remove'),
    ['/gaming/game-search/5', { method: 'delete' }, `${messages}.remove`],
  ],
]

const permissions = [
  ['isAllowedToCreate', 'gameSearchCreate'],
  ['isAllowedToJoin', 'gameSearchJoin'],
  ['isAllowedToUpdateStatus', 'gameSearchUpdateStatus'],
  ['isAllowedToRemove', 'gameSearchRemove'],
] as const

describe('useGameSearch', () => {
  it.each(requests)('should %s', async (_, request, args) => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 5 })

    expect(await request(useGameSearch())).toEqual({ id: 5 })
    expect(useApiCall).toHaveBeenCalledOnce()
    expect(useApiCall).toHaveBeenCalledWith(...args)
  })

  it.each(requests)(
    'should return nothing when it fails to %s',
    async (_, request) => {
      vi.mocked(useApiCall).mockResolvedValue(null)

      expect(await request(useGameSearch())).toBeNull()
    },
  )

  it.each(permissions)('should grant %s with %s', (permission, routeName) => {
    const gameSearch = useGameSearch()

    expect(gameSearch[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(gameSearch[permission].value).toBe(true)
  })

  it('should not grant a permission with the route of another one', () => {
    const gameSearch = useGameSearch()

    grantPermissions('gameSearchJoin')

    const granted = permissions.filter(
      ([permission]) => gameSearch[permission].value,
    )
    expect(granted).toEqual([['isAllowedToJoin', 'gameSearchJoin']])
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

describe('the game search texts', () => {
  const germanTexts = flatten(de.pages.gameSearch)
  const englishTexts = flatten(en.pages.gameSearch)
  const actions: GameSearchAction[] = [
    'join',
    'leave',
    'start',
    'cancel',
    'reopen',
    'finish',
    'remove',
  ]

  it('should have the same keys in German and English', () => {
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

  it('should have a label for every action', () => {
    actions.forEach((action) => {
      expect(germanTexts[`actions.${action}`], action).toBeTruthy()
      expect(englishTexts[`actions.${action}`], action).toBeTruthy()
    })
  })

  it('should have a success text and no error text for every message path', () => {
    const messagePaths = requests
      .map(([, , args]) => args[2])
      .filter((path): path is string => typeof path === 'string')

    expect(messagePaths).toHaveLength(8)
    messagePaths.forEach((path) => {
      const key = path.replace('pages.gameSearch.', '')

      expect(germanTexts[`${key}.success`]).toBeTruthy()
      expect(englishTexts[`${key}.success`]).toBeTruthy()
      // an error text replaces the text of the error code the backend sends
      expect(germanTexts[`${key}.error`]).toBeUndefined()
      expect(englishTexts[`${key}.error`]).toBeUndefined()
    })
  })
})
