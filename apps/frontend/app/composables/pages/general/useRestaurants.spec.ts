import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Restaurant } from '@repo/shared/src/api/general/restaurants/restaurant.schema'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import de from '~~/i18n/locales/de.json'
import en from '~~/i18n/locales/en.json'
import useRestaurants from './useRestaurants'

vi.mock('~/composables/utils/useApiCall')

const messages = 'pages.restaurants.messages'

const restaurant: Restaurant = {
  id: 2,
  name: 'Luigi',
  phone: '0123',
  updatedAt: '2026-11-24T19:00:00.000Z',
  menu: [{ id: 1, name: 'Margherita', price: 950 }],
}

const translate = (messagesOfLanguage: object, key: string) =>
  key
    .split('.')
    .reduce<unknown>(
      (message, part) =>
        (message as Record<string, unknown> | undefined)?.[part],
      messagesOfLanguage,
    )

describe('useRestaurants', () => {
  beforeEach(() => {
    vi.mocked(useApiCall).mockReset()
  })

  it('lists the restaurants and answers an empty list when loading failed', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce([restaurant])

    expect(await useRestaurants().list()).toEqual([restaurant])
    expect(useApiCall).toHaveBeenCalledWith(
      '/general/food-runs/restaurants',
      {},
    )

    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    expect(await useRestaurants().list()).toEqual([])
  })

  // the admin page tells a failed load from no restaurants
  it('answers null for a failed load when asked for it', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce([restaurant])
    expect(await useRestaurants().listOrNull()).toEqual([restaurant])

    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    expect(await useRestaurants().listOrNull()).toBeNull()
  })

  it('saves a run as a restaurant and back', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 2 })
    const $restaurants = useRestaurants()
    const body = { name: 'Luigi', phone: null }

    expect(await $restaurants.saveFromRun(5, body)).toBe(true)
    expect(useApiCall).toHaveBeenCalledWith(
      '/general/food-runs/5/restaurant',
      { method: 'post', body },
      `${messages}.save`,
      undefined,
    )
    expect(await $restaurants.saveBack(5, '2026-11-30T10:00:00.000Z')).toBe(
      true,
    )
    expect(useApiCall).toHaveBeenCalledWith(
      '/general/food-runs/5/restaurant',
      { method: 'put', body: { loadedUpdatedAt: '2026-11-30T10:00:00.000Z' } },
      `${messages}.saveBack`,
    )
  })

  it('passes the error handler on to the save', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    const onError = vi.fn()

    expect(
      await useRestaurants().saveFromRun(
        5,
        { name: 'Luigi', phone: null },
        onError,
      ),
    ).toBe(false)
    expect(vi.mocked(useApiCall).mock.calls[0][3]).toBe(onError)
  })

  it('edits and removes a restaurant', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)
    const $restaurants = useRestaurants()
    const body = {
      name: 'Luigi',
      phone: null,
      menu: [],
      loadedUpdatedAt: '2026-11-30T10:00:00.000Z',
    }
    const onError = vi.fn()

    expect(await $restaurants.edit(2, body, onError)).toBe(true)
    expect(useApiCall).toHaveBeenCalledWith(
      '/admin/restaurants/2',
      { method: 'put', body },
      `${messages}.edit`,
      onError,
    )
    expect(await $restaurants.remove(2)).toBe(true)
    expect(useApiCall).toHaveBeenCalledWith(
      '/admin/restaurants/2',
      { method: 'delete' },
      `${messages}.remove`,
    )

    vi.mocked(useApiCall).mockResolvedValue(null)
    expect(await $restaurants.remove(2)).toBe(false)
  })

  it('follows the permissions', () => {
    grantPermissions('foodRunsRestaurantSave')
    expect(useRestaurants().isAllowedToSave.value).toBe(true)
    expect(useRestaurants().isAllowedToManage.value).toBe(false)

    grantPermissions('restaurantsManage')
    expect(useRestaurants().isAllowedToSave.value).toBe(false)
    expect(useRestaurants().isAllowedToManage.value).toBe(true)
  })

  it.each(['save', 'saveBack', 'edit', 'remove'])(
    'has the success text of %s in both languages',
    (message) => {
      for (const language of [de, en]) {
        expect(
          translate(language, `${messages}.${message}.success`),
        ).toBeTypeOf('string')
      }
    },
  )
})
