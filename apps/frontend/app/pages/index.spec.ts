// @vitest-environment jsdom
import { HOME_SECTIONS } from '@repo/shared/src/api/admin/settings/settingsTypes'
import useApiCall from '~/composables/utils/useApiCall'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/vue'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import useSettings, { type MenuRoutes } from '~/composables/useSettings'
import useUser from '~/composables/useUser'
import { useHomeLayoutState } from '~/utils/homeLayoutState'
import Index from './index.vue'
import setMenu from '~~/tests/utils/setMenu'

vi.mock('~/utils/getMenu')
vi.mock('~/composables/utils/useApiCall')

const sections = [
  'announcements',
  'nowNext',
  'weekend',
  'gameSearch',
  'tournaments',
  'playing',
  'faq',
  'server',
  'gameInformation',
  'rules',
  'sponsors',
]

const menuEntry = (id: number, path: string, isActive = true): MenuRoutes => ({
  id,
  key: path,
  isActive,
  props: { to: path },
})

const menu: MenuRoutes[] = [
  {
    id: 1,
    key: 'general',
    isActive: true,
    children: [
      menuEntry(2, '/general/faq'),
      menuEntry(3, '/general/rules', false),
    ],
  },
  {
    id: 4,
    key: 'gaming',
    isActive: true,
    children: [
      menuEntry(5, '/gaming/playing'),
      menuEntry(6, '/gaming/server'),
      menuEntry(7, '/gaming/gameInformation', false),
    ],
  },
]

// The sections load their own data and are covered by their own specs. The
// page imports them async, so it renders once their imports resolved.
const renderPage = (menuRoutes: MenuRoutes[]) => {
  setMenu(menuRoutes)
  return renderAsyncComponent(Index, {
    global: {
      stubs: {
        AnnouncementsSection: true,
        MyWeekendSection: true,
        FirstStepsSection: true,
        TimetableNowNext: true,
        GameSearchSection: true,
        TournamentsSection: true,
        PlayingStats: true,
        PageFaq: true,
        PageServer: true,
        PageGameInformation: true,
        PageRules: true,
        SponsorsSection: true,
      },
    },
  })
}

// In the order of the page
const shownSections = () =>
  screen
    .getAllByTestId(/^home-/)
    .map((section) => section.dataset.testid?.replace('home-', ''))
    .filter((name) => name !== undefined && sections.includes(name))

const allPages = [
  menuEntry(1, '/gaming/playing'),
  menuEntry(2, '/general/faq'),
  menuEntry(3, '/gaming/server'),
  menuEntry(4, '/gaming/gameInformation'),
  menuEntry(5, '/general/rules'),
  menuEntry(6, '/gaming/timetable'),
  menuEntry(7, '/gaming/tournaments'),
  menuEntry(8, '/gaming/gameSearch'),
]

// Every home section, the first steps included
const allShownSections = () =>
  screen
    .getAllByTestId(/^home-/)
    .map((section) => section.dataset.testid?.replace('home-', ''))
    .filter((name) => name !== 'title')

describe('home page', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
  })

  it('should name the event in the level 1 heading', async () => {
    useSettings().settings.value.config.name = 'Rock n Frag'
    await renderPage(menu)

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Rock n Frag',
    )
  })

  it('should show the sections of the active pages', async () => {
    await renderPage(menu)

    expect(shownSections()).toEqual([
      'announcements',
      'weekend',
      'playing',
      'faq',
      'server',
      'sponsors',
    ])
  })

  it('should show every section with all pages active', async () => {
    await renderPage([
      menuEntry(1, '/gaming/playing'),
      menuEntry(2, '/general/faq'),
      menuEntry(3, '/gaming/server'),
      menuEntry(4, '/gaming/gameInformation'),
      menuEntry(5, '/general/rules'),
      menuEntry(6, '/gaming/timetable'),
      menuEntry(7, '/gaming/tournaments'),
      menuEntry(8, '/gaming/gameSearch'),
    ])

    expect(shownSections()).toEqual(sections)
  })

  it('should start with what runs now and next, limited to three events', async () => {
    await renderPage([
      menuEntry(1, '/gaming/playing'),
      menuEntry(2, '/gaming/timetable'),
    ])

    expect(shownSections()).toEqual([
      'announcements',
      'nowNext',
      'weekend',
      'playing',
      'sponsors',
    ])
    const nowNext = screen
      .getByTestId('home-nowNext')
      .querySelector('timetable-now-next-stub')
    expect(nowNext).toHaveAttribute('showmorelink', '/gaming/timetable')
    expect(nowNext).toHaveAttribute('maxentries', '3')
  })

  it('should show the game searches after what runs now and next, limited to four, as a link to the page', async () => {
    await renderPage([
      menuEntry(1, '/gaming/playing'),
      menuEntry(2, '/gaming/timetable'),
      menuEntry(3, '/gaming/tournaments'),
      menuEntry(4, '/gaming/gameSearch'),
    ])

    expect(shownSections()).toEqual([
      'announcements',
      'nowNext',
      'weekend',
      'gameSearch',
      'tournaments',
      'playing',
      'sponsors',
    ])
    const gameSearch = screen
      .getByTestId('home-gameSearch')
      .querySelector('game-search-section-stub')
    expect(gameSearch).toHaveAttribute('showmorelink', '/gaming/gameSearch')
    expect(gameSearch).toHaveAttribute('maxentries', '4')
  })

  it('should hide the game searches while their page is inactive', async () => {
    await renderPage([
      menuEntry(1, '/gaming/timetable'),
      menuEntry(2, '/gaming/gameSearch', false),
    ])

    expect(shownSections()).toEqual([
      'announcements',
      'nowNext',
      'weekend',
      'sponsors',
    ])
  })

  it('should show the tournaments after what runs now and next, as a link to the tournaments', async () => {
    await renderPage([
      menuEntry(1, '/gaming/playing'),
      menuEntry(2, '/gaming/timetable'),
      menuEntry(3, '/gaming/tournaments'),
    ])

    expect(shownSections()).toEqual([
      'announcements',
      'nowNext',
      'weekend',
      'tournaments',
      'playing',
      'sponsors',
    ])
    expect(
      screen
        .getByTestId('home-tournaments')
        .querySelector('tournaments-section-stub'),
    ).toHaveAttribute('showmorelink', '/gaming/tournaments')
  })

  it('should hide the tournaments while their page is inactive', async () => {
    await renderPage([
      menuEntry(1, '/gaming/timetable'),
      menuEntry(2, '/gaming/tournaments', false),
    ])

    expect(shownSections()).toEqual([
      'announcements',
      'nowNext',
      'weekend',
      'sponsors',
    ])
  })

  it('should hide the sections of the pages in an inactive group', async () => {
    await renderPage([{ ...menu[0], isActive: false }, menu[1]])

    expect(shownSections()).toEqual([
      'announcements',
      'weekend',
      'playing',
      'server',
      'sponsors',
    ])
  })

  // the other tests show that it comes first whatever pages are active
  it('should show the five newest announcements and the weekend and no other section without an active page', async () => {
    await renderPage([])

    expect(shownSections()).toEqual(['announcements', 'weekend', 'sponsors'])
    expect(
      screen
        .getByTestId('home-announcements')
        .querySelector('announcements-section-stub'),
    ).toHaveAttribute('maxentries', '5')
  })

  // each section starts with its own header, so space between them is enough
  it('should separate the sections without dividers', async () => {
    await renderPage(menu)

    expect(screen.queryByRole('separator')).not.toBeInTheDocument()
  })

  // The stubs show the props as lowercase attributes
  it.each([
    ['playing', 'playing-stats-stub', { showmorelink: '/gaming/playing' }],
    [
      'faq',
      'page-faq-stub',
      {
        showmorelink: '/general/faq',
        ispreview: 'true',
        maxentries: '5',
      },
    ],
    [
      'server',
      'page-server-stub',
      {
        showmorelink: '/gaming/server',
        ispreview: 'true',
        maxentries: '4',
      },
    ],
  ])(
    'should show the %s section as a preview',
    async (name, stubTag, attributes) => {
      await renderPage(menu)

      const section = screen.getByTestId(`home-${name}`).querySelector(stubTag)!
      Object.entries(attributes).forEach(([attribute, value]) => {
        expect(section).toHaveAttribute(attribute, value)
      })
    },
  )

  it('should limit the game information and rules previews', async () => {
    await renderPage([
      menuEntry(1, '/gaming/gameInformation'),
      menuEntry(2, '/general/rules'),
    ])

    const gameInformation = screen
      .getByTestId('home-gameInformation')
      .querySelector('page-game-information-stub')
    expect(gameInformation).toHaveAttribute('maxentries', '4')
    expect(gameInformation).toHaveAttribute('ispreview', 'true')
    const rules = screen
      .getByTestId('home-rules')
      .querySelector('page-rules-stub')
    expect(rules).toHaveAttribute('maxentries', '3')
    expect(rules).toHaveAttribute('ispreview', 'true')
  })

  it('should show the twelve sections in the order of the party to a guest', async () => {
    await renderPage(allPages)

    expect(allShownSections()).toEqual([
      'announcements',
      ...HOME_SECTIONS,
      'sponsors',
    ])
    expect(useApiCall).not.toHaveBeenCalled()
  })

  describe('with an own layout', () => {
    const logIn = () => {
      const { user } = useUser()
      user.value.userId = 5
      user.value.isLoggedIn = true
      user.value.mustChangePassword = false
      user.value.permissions = ['profileHomeLayoutDetail']
      const { layout, loadedFor } = useHomeLayoutState()
      layout.value = { order: null, hiddenSections: [] }
      loadedFor.value = null
    }

    it('should show the own order between the announcements and the sponsors', async () => {
      logIn()
      const order = [...HOME_SECTIONS].reverse()
      vi.mocked(useApiCall).mockResolvedValue({ order, hiddenSections: [] })

      await renderPage(allPages)

      expect(allShownSections()).toEqual([
        'announcements',
        ...order,
        'sponsors',
      ])
    })

    it('should leave a hidden section out', async () => {
      logIn()
      vi.mocked(useApiCall).mockResolvedValue({
        order: null,
        hiddenSections: ['faq', 'firstSteps'],
      })

      await renderPage(allPages)

      expect(screen.queryByTestId('home-faq')).not.toBeInTheDocument()
      expect(screen.queryByTestId('home-firstSteps')).not.toBeInTheDocument()
      expect(screen.getByTestId('home-rules')).toBeInTheDocument()
    })

    it('should say that the own layout could not be loaded and show the default order meanwhile', async () => {
      logIn()
      vi.mocked(useApiCall).mockResolvedValue(null)

      await renderPage(allPages)

      expect(screen.getByTestId('own-layout-load-failed')).toHaveTextContent(
        'pages.home.layout.loadFailed',
      )
      expect(allShownSections()).toEqual([
        'announcements',
        ...HOME_SECTIONS,
        'sponsors',
      ])
    })

    it('should show no hint once the own layout arrived', async () => {
      logIn()
      vi.mocked(useApiCall).mockResolvedValue({
        order: null,
        hiddenSections: [],
      })

      await renderPage(allPages)

      expect(
        screen.queryByTestId('own-layout-load-failed'),
      ).not.toBeInTheDocument()
    })

    it('should leave out a section whose page is switched off although the layout puts it first', async () => {
      logIn()
      vi.mocked(useApiCall).mockResolvedValue({
        order: ['rules', ...HOME_SECTIONS.filter((name) => name !== 'rules')],
        hiddenSections: [],
      })

      await renderPage([
        ...allPages.filter((entry) => entry.key !== '/general/rules'),
        menuEntry(9, '/general/rules', false),
      ])

      expect(screen.queryByTestId('home-rules')).not.toBeInTheDocument()
      expect(allShownSections().at(1)).toBe('nowNext')
    })
  })
})
