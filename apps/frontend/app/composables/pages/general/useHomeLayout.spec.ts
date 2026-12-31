import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'
import { HOME_SECTIONS } from '@repo/shared/src/api/admin/settings/settingsTypes'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useApiCall from '~/composables/utils/useApiCall'
import useSettings from '~/composables/useSettings'
import useUser from '~/composables/useUser'
import useToast, { ToastType } from '~/composables/utils/useToast'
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

  // The login dialog doesn't navigate, so the page that loaded the guest's default stays open.
  it('should load the layout of a user who logs in on the open page', async () => {
    const { layout } = await useHomeLayout()
    vi.mocked(useApiCall).mockResolvedValue({
      order: null,
      hiddenSections: ['firstSteps', 'faq'],
    })

    logIn(5)
    await flushPromises()

    expect(useApiCall).toHaveBeenCalledTimes(1)
    expect(layout.value.hiddenSections).toEqual(['firstSteps', 'faq'])
  })

  it('should not save the default of the guest over the stored layout before it arrived', async () => {
    const { hide } = await useHomeLayout()
    let answer: (layout: {
      order: null
      hiddenSections: string[]
    }) => void = () => undefined
    vi.mocked(useApiCall).mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve
      }),
    )
    logIn(5)
    await nextTick()

    await hide('firstSteps')

    expect(useApiCall).toHaveBeenCalledTimes(1)
    expect(useApiCall).not.toHaveBeenCalledWith(
      '/profile/home-layout',
      expect.objectContaining({ method: 'put' }),
      expect.anything(),
    )
    answer({ order: null, hiddenSections: ['faq'] })
  })

  it('should drop the answer for a user who logged out meanwhile', async () => {
    let answer: (layout: {
      order: null
      hiddenSections: string[]
    }) => void = () => undefined
    vi.mocked(useApiCall).mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve
      }),
    )
    logIn(5)
    const loading = useHomeLayout()
    await useUser().logout()
    answer({ order: null, hiddenSections: ['faq'] })

    const { layout } = await loading

    expect(layout.value).toEqual({ order: null, hiddenSections: [] })
  })

  it('should keep the default and mark the load as failed when the request failed', async () => {
    logIn(5)
    vi.mocked(useApiCall).mockResolvedValue(null)

    const { sections, isLoadFailed } = await useHomeLayout()

    expect(sections.value).toEqual(HOME_SECTIONS)
    expect(isLoadFailed.value).toBe(true)
  })

  it('should load the layout again on a retry and clear the failure', async () => {
    logIn(5)
    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    const { isLoadFailed, layout, retry } = await useHomeLayout()
    vi.mocked(useApiCall).mockResolvedValueOnce({
      order: null,
      hiddenSections: ['faq'],
    })

    await retry()

    expect(useApiCall).toHaveBeenCalledTimes(2)
    expect(isLoadFailed.value).toBe(false)
    expect(layout.value.hiddenSections).toEqual(['faq'])
  })

  // The default on screen would otherwise overwrite the stored order and hidden sections.
  it('should not save a hidden section over a stored layout that could not be loaded again', async () => {
    logIn(5)
    vi.mocked(useApiCall).mockResolvedValue(null)
    const { hide, isLoadFailed } = await useHomeLayout()

    await hide('firstSteps', 'pages.firstSteps.hide')

    expect(useApiCall).toHaveBeenCalledTimes(2)
    expect(useApiCall).not.toHaveBeenCalledWith(
      '/profile/home-layout',
      expect.objectContaining({ method: 'put' }),
      expect.anything(),
    )
    expect(isLoadFailed.value).toBe(true)
    expect(useToast().type.value).toBe(ToastType.ERROR)
    expect(useToast().message.value).toBe('pages.home.layout.notSaved')
  })

  it('should hide a section on top of the stored layout once it loaded on the second try', async () => {
    logIn(5)
    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    const { hide, layout } = await useHomeLayout()
    vi.mocked(useApiCall)
      .mockResolvedValueOnce({ order: null, hiddenSections: ['faq'] })
      .mockResolvedValueOnce({
        order: null,
        hiddenSections: ['faq', 'firstSteps'],
      })

    await hide('firstSteps', 'pages.firstSteps.hide')

    expect(useApiCall).toHaveBeenLastCalledWith(
      '/profile/home-layout',
      {
        method: 'put',
        body: { order: null, hiddenSections: ['faq', 'firstSteps'] },
      },
      'pages.firstSteps.hide',
    )
    expect(layout.value.hiddenSections).toEqual(['faq', 'firstSteps'])
  })

  // The change was made on the default, so it would drop what the stored layout holds.
  it('should not save a change made while the layout could not be loaded, and load it again', async () => {
    logIn(5)
    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    const { save, layout } = await useHomeLayout()
    vi.mocked(useApiCall).mockResolvedValueOnce({
      order: null,
      hiddenSections: ['faq'],
    })

    await save({ order: null, hiddenSections: ['rules'] })

    expect(useApiCall).toHaveBeenCalledTimes(2)
    expect(useApiCall).not.toHaveBeenCalledWith(
      '/profile/home-layout',
      expect.objectContaining({ method: 'put' }),
      expect.anything(),
    )
    expect(layout.value.hiddenSections).toEqual(['faq'])
    expect(useToast().type.value).toBe(ToastType.WARNING)
    expect(useToast().message.value).toBe('pages.home.layout.reloaded')
  })

  // The hint and its button stay while the retry runs, and a change meanwhile says that it was not saved.
  it('should keep the failure while a retry runs and refuse a change made meanwhile', async () => {
    logIn(5)
    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    const { hide, isLoadFailed, layout, retry } = await useHomeLayout()
    const answer: { resolve: (payload: unknown) => void } = {
      resolve: () => undefined,
    }
    vi.mocked(useApiCall).mockReturnValueOnce(
      new Promise((resolve) => {
        answer.resolve = resolve
      }),
    )

    const retried = retry()
    expect(isLoadFailed.value).toBe(true)
    await hide('firstSteps', 'pages.firstSteps.hide')

    expect(useApiCall).toHaveBeenCalledTimes(2)
    expect(useToast().message.value).toBe('pages.home.layout.notSaved')

    answer.resolve({ order: null, hiddenSections: ['faq'] })
    await retried

    expect(isLoadFailed.value).toBe(false)
    expect(layout.value.hiddenSections).toEqual(['faq'])
  })

  it('should forget the failed load on logout', async () => {
    logIn(5)
    vi.mocked(useApiCall).mockResolvedValue(null)
    const { isLoadFailed } = await useHomeLayout()

    await useUser().logout()

    expect(isLoadFailed.value).toBe(false)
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
