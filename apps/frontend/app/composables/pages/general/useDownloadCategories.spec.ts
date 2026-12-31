import { describe, expect, it, vi } from 'vitest'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useDownloadCategories from './useDownloadCategories'

vi.mock('~/composables/utils/useApiCall')

describe('useDownloadCategories', () => {
  it('should list the categories', async () => {
    const categories = [{ id: 1, name: 'Game', position: 0 }]
    vi.mocked(useApiCall).mockResolvedValue(categories)

    expect(await useDownloadCategories().apiList()).toEqual(categories)
    expect(useApiCall).toHaveBeenCalledWith('/admin/download-categories', {})
  })

  it('should create a category', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 6 })

    await useDownloadCategories().apiCreate('Demo')

    expect(useApiCall).toHaveBeenCalledWith('/admin/download-categories', {
      method: 'post',
      body: { name: 'Demo' },
    })
  })

  it('should rename a category', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)

    await useDownloadCategories().apiEdit(4, 'Tools')

    expect(useApiCall).toHaveBeenCalledWith('/admin/download-categories/4', {
      method: 'put',
      body: { name: 'Tools' },
    })
  })

  it('should remove a category', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)

    await useDownloadCategories().apiRemove(4)

    expect(useApiCall).toHaveBeenCalledWith('/admin/download-categories/4', {
      method: 'delete',
    })
  })

  it('should send every id in the new order', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)

    await useDownloadCategories().apiOrder([2, 1, 3])

    expect(useApiCall).toHaveBeenCalledWith(
      '/admin/download-categories/order',
      { method: 'put', body: { ids: [2, 1, 3] } },
    )
  })

  it('should follow the permission to edit downloads', () => {
    grantPermissions('downloadsEdit')

    expect(useDownloadCategories().isAllowedToEdit.value).toBe(true)
  })
})
