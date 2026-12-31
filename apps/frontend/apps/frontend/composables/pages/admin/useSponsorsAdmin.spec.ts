import { describe, expect, it, vi } from 'vitest'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useSponsorsAdmin from './useSponsorsAdmin'

vi.mock('~/composables/utils/useApiCall')

const base = '/admin/sponsors'
const body = { name: 'ACME', link: 'https://acme.example' }

describe('useSponsorsAdmin', () => {
  it('should list the sponsors', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ sponsors: [{ id: 1 }] })

    expect(await useSponsorsAdmin().apiList()).toEqual([{ id: 1 }])
    expect(useApiCall).toHaveBeenCalledWith(base, {})
  })

  it('should list no sponsors when the request failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useSponsorsAdmin().apiList()).toEqual([])
  })

  it('should create a sponsor and return the new one', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 7, ...body, logoUrl: null })

    expect(await useSponsorsAdmin().apiSave(body)).toMatchObject({ id: 7 })
    expect(useApiCall).toHaveBeenCalledWith(base, { method: 'post', body })
  })

  it('should change a sponsor and return its id', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)

    expect(await useSponsorsAdmin().apiSave(body, 3)).toEqual({ id: 3 })
    expect(useApiCall).toHaveBeenCalledWith(`${base}/3`, {
      method: 'put',
      body,
    })
  })

  it('should return null when a change failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useSponsorsAdmin().apiSave(body, 3)).toBeNull()
  })

  it('should send every id in the new order', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)

    await useSponsorsAdmin().apiOrder([2, 1, 3])

    expect(useApiCall).toHaveBeenCalledWith(`${base}/order`, {
      method: 'put',
      body: { ids: [2, 1, 3] },
    })
  })

  it('should delete a sponsor', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)

    await useSponsorsAdmin().apiDelete(3)

    expect(useApiCall).toHaveBeenCalledWith(`${base}/3`, { method: 'delete' })
  })

  it('should upload the logo as a form field of its own', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ logoUrl: '/files/a.png' })
    const file = new File(['x'], 'a.png', { type: 'image/png' })

    await useSponsorsAdmin().apiSetLogo(3, file)

    const [url, options] = vi.mocked(useApiCall).mock.calls[0]
    expect(url).toBe(`${base}/3/logo`)
    expect(options.method).toBe('put')
    expect((options.body as FormData).get('logo')).toBe(file)
  })

  it('should remove the logo', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ logoUrl: null })

    await useSponsorsAdmin().apiRemoveLogo(3)

    expect(useApiCall).toHaveBeenCalledWith(`${base}/3/logo`, {
      method: 'delete',
    })
  })

  it.each([
    ['isAllowedToList', 'sponsorsAdminList'],
    ['isAllowedToAdd', 'sponsorsCreate'],
    ['isAllowedToEdit', 'sponsorsEdit'],
    ['isAllowedToDelete', 'sponsorsDelete'],
  ] as const)('should grant %s with %s', (permission, routeName) => {
    const sponsors = useSponsorsAdmin()

    expect(sponsors[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(sponsors[permission].value).toBe(true)
  })
})
