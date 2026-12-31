import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HOME_SECTIONS } from '@repo/shared/src/api/admin/settings/settingsTypes'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useApiCall from '~/composables/utils/useApiCall'
import useSettings from '~/composables/useSettings'
import useUser from '~/composables/useUser'
import useHomeLayout from './useHomeLayout'

vi.mock('~/composables/utils/useApiCall')

const logIn = (
  userId: number,
  mustChangePassword = false,
  permissions: readonly string[] = ['profileHomeLayoutDetail'],
) => {
  grantPermissions(...permissions)
  const { user } = useUser()
  user.value.userId = userId
  user.value.isLoggedIn = true
  user.value.mustChangePassword = mustChangePassword
}

describe('useHomeLayout', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
  })

  it('should give a guest the default order and request nothing', async () => {
    const { sections } = await useHomeLayout()

    expect(sections.value).toEqual(HOME_SECTIONS)
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should give a user who has to change the password the default order and request nothing', async () => {
    logIn(5, true)

    const { sections } = await useHomeLayout()

    expect(sections.value).toEqual(HOME_SECTIONS)
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should keep the default and request nothing without the permission to read the layout', async () => {
    logIn(5, false, [])

    const { sections } = await useHomeLayout()

    expect(sections.value).toEqual(HOME_SECTIONS)
    expect(useApiCall).not.toHaveBeenCalled()
  })

  it('should not ask again after a failed request', async () => {
    logIn(5)
    vi.mocked(useApiCall).mockResolvedValue(null)

    await useHomeLayout()
    await useHomeLayout()

    expect(useApiCall).toHaveBeenCalledTimes(1)
  })

  it('should load the layout once across two calls', async () => {
    logIn(5)
    vi.mocked(useApiCall).mockResolvedValue({
      order: null,
      hiddenSections: ['faq'],
    })

    await useHomeLayout()
    const { sections } = await useHomeLayout()

    expect(useApiCall).toHaveBeenCalledTimes(1)
    expect(useApiCall).toHaveBeenCalledWith('/profile/home-layout', {})
    expect(sections.value).toEqual(HOME_SECTIONS.filter((id) => id !== 'faq'))
  })

  it('should follow the order of the settings while the player has none', async () => {
    logIn(5)
    vi.mocked(useApiCall).mockResolvedValue({
      order: null,
      hiddenSections: [],
    })
    const { settings } = useSettings()
    settings.value.config.homeSections = ['faq', ...HOME_SECTIONS.slice(0, -1)]

    const { sections } = await useHomeLayout()

    expect(sections.value.at(0)).toBe('faq')
  })

  it('should load the layout of another user who logs in on the same tab', async () => {
    logIn(5)
    vi.mocked(useApiCall).mockResolvedValue({
      order: null,
      hiddenSections: ['faq'],
    })
    await useHomeLayout()
    logIn(6)
    vi.mocked(useApiCall).mockResolvedValue({
      order: null,
      hiddenSections: ['rules'],
    })

    const { layout } = await useHomeLayout()

    expect(useApiCall).toHaveBeenCalledTimes(2)
    expect(layout.value.hiddenSections).toEqual(['rules'])
  })

  it('should keep the default when the request failed', async () => {
    logIn(5)
    vi.mocked(useApiCall).mockResolvedValue(null)

    const { sections } = await useHomeLayout()

    expect(sections.value).toEqual(HOME_SECTIONS)
  })

  it('should hide a section by saving it in the hidden ones', async () => {
    logIn(5)
    vi.mocked(useApiCall).mockResolvedValueOnce({
      order: null,
      hiddenSections: [],
    })
    const { hide, sections } = await useHomeLayout()
    vi.mocked(useApiCall).mockResolvedValueOnce({
      order: null,
      hiddenSections: ['faq'],
    })

    await hide('faq')

    expect(useApiCall).toHaveBeenLastCalledWith(
      '/profile/home-layout',
      { method: 'put', body: { order: null, hiddenSections: ['faq'] } },
      'pages.home.layout',
    )
    expect(sections.value).not.toContain('faq')
  })

  it('should save with the message path of the caller', async () => {
    logIn(5)
    vi.mocked(useApiCall).mockResolvedValueOnce({
      order: null,
      hiddenSections: [],
    })
    const { hide } = await useHomeLayout()
    vi.mocked(useApiCall).mockResolvedValueOnce({
      order: null,
      hiddenSections: ['faq'],
    })

    await hide('faq', 'pages.firstSteps.hide')

    expect(useApiCall).toHaveBeenLastCalledWith(
      '/profile/home-layout',
      { method: 'put', body: { order: null, hiddenSections: ['faq'] } },
      'pages.firstSteps.hide',
    )
  })

  it('should keep the layout when saving failed', async () => {
    logIn(5)
    vi.mocked(useApiCall).mockResolvedValueOnce({
      order: null,
      hiddenSections: [],
    })
    const { hide, layout } = await useHomeLayout()
    vi.mocked(useApiCall).mockResolvedValueOnce(null)

    await hide('faq')

    expect(layout.value.hiddenSections).toEqual([])
  })

  it('should reset to the empty layout', async () => {
    logIn(5)
    vi.mocked(useApiCall).mockResolvedValueOnce({
      order: [...HOME_SECTIONS].reverse(),
      hiddenSections: ['faq'],
    })
    const { reset, layout } = await useHomeLayout()
    vi.mocked(useApiCall).mockResolvedValueOnce({
      order: null,
      hiddenSections: [],
    })

    await reset()

    expect(useApiCall).toHaveBeenLastCalledWith(
      '/profile/home-layout',
      { method: 'put', body: { order: null, hiddenSections: [] } },
      'pages.home.layout',
    )
    expect(layout.value).toEqual({ order: null, hiddenSections: [] })
  })

  it('should drop the layout on logout', async () => {
    logIn(5)
    vi.mocked(useApiCall).mockResolvedValue({
      order: null,
      hiddenSections: ['faq'],
    })
    const { layout } = await useHomeLayout()

    await useUser().logout()

    expect(layout.value).toEqual({ order: null, hiddenSections: [] })
  })
})
