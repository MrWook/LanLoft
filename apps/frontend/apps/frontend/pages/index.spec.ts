// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { screen, within } from '@testing-library/vue'
import { renderAsyncComponent } from '~~/tests/utils/renderComponent'
import useSettings, { type MenuRoutes } from '~/composables/useSettings'
import Index from './index.vue'

const sections = ['playing', 'faq', 'server', 'gameInformation', 'rules']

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
  useSettings().settings.value.menu = menuRoutes
  return renderAsyncComponent(Index, {
    global: {
      stubs: {
        PlayingStats: true,
        PageFaq: true,
        PageServer: true,
        PageGameInformation: true,
        PageRules: true,
      },
    },
  })
}

const shownSections = () => {
  return sections.filter((name) => screen.queryByTestId(`home-${name}`))
}

describe('home page', () => {
  it('should show the sections of the active pages', async () => {
    await renderPage(menu)

    expect(shownSections()).toEqual(['playing', 'faq', 'server'])
  })

  it('should show every section with all pages active', async () => {
    await renderPage([
      menuEntry(1, '/gaming/playing'),
      menuEntry(2, '/general/faq'),
      menuEntry(3, '/gaming/server'),
      menuEntry(4, '/gaming/gameInformation'),
      menuEntry(5, '/general/rules'),
    ])

    expect(shownSections()).toEqual(sections)
  })

  it('should hide the sections of the pages in an inactive group', async () => {
    await renderPage([{ ...menu[0], isActive: false }, menu[1]])

    expect(shownSections()).toEqual(['playing', 'server'])
  })

  it('should show no section without an active page', async () => {
    await renderPage([])

    expect(shownSections()).toEqual([])
  })

  it('should separate the shown sections by dividers', async () => {
    // The last section of the page (rules) is inactive
    await renderPage(menu)

    expect(screen.getAllByRole('separator')).toHaveLength(2)
    expect(
      within(screen.getByTestId('home-server')).queryByRole('separator'),
    ).not.toBeInTheDocument()
  })

  it('should show no divider for a single section', async () => {
    await renderPage([menuEntry(1, '/general/faq')])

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
        disablecta: 'true',
        ispreview: 'true',
      },
    ],
    [
      'server',
      'page-server-stub',
      {
        showmorelink: '/gaming/server',
        disablecta: 'true',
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

    expect(
      screen
        .getByTestId('home-gameInformation')
        .querySelector('page-game-information-stub'),
    ).toHaveAttribute('maxentries', '4')
    expect(
      screen.getByTestId('home-rules').querySelector('page-rules-stub'),
    ).toHaveAttribute('maxentries', '3')
  })
})
