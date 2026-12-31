import { describe, expect, it, vi } from 'vitest'
import useApiCall from '~/composables/utils/useApiCall'
import grantPermissions from '~~/tests/utils/grantPermissions'
import useDownloads from './useDownloads'

vi.mock('~/composables/utils/useApiCall')

describe('useDownloads', () => {
  it('should list the downloads', async () => {
    const downloads = [{ id: 1, name: 'Patch' }]
    vi.mocked(useApiCall).mockResolvedValue(downloads)

    expect(await useDownloads().apiList()).toEqual(downloads)
    expect(useApiCall).toHaveBeenCalledWith('/general/downloads', {})
  })

  it('should list only the must-have downloads without an error toast', async () => {
    vi.mocked(useApiCall).mockResolvedValue([
      { id: 1, name: 'Patch', isMustHave: true },
      { id: 2, name: 'Wallpaper', isMustHave: false },
    ])

    expect(await useDownloads().apiMustHaves()).toEqual([
      { id: 1, name: 'Patch', isMustHave: true },
    ])
    // The fourth argument says the caller shows the error itself, which leaves out the toast.
    expect(useApiCall).toHaveBeenCalledWith(
      '/general/downloads',
      {},
      undefined,
      expect.any(Function),
    )
  })

  it('should list no must-haves when the request failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useDownloads().apiMustHaves()).toEqual([])
  })

  it('should read the status of the download agent', async () => {
    const status = { online: true, roles: ['downloads'] }
    vi.mocked(useApiCall).mockResolvedValue(status)

    expect(await useDownloads().apiAgentStatus()).toEqual(status)
    expect(useApiCall).toHaveBeenCalledWith(
      '/general/downloads/agent/status',
      {},
    )
  })

  it('should send a loose file of the agent as form fields', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 4 })

    await useDownloads().apiCreate({
      name: 'Patch',
      description: '',
      image: new File(['png'], 'patch.png'),
      agentFile: { name: 'patch.zip', size: 2048 },
    })

    const options = vi.mocked(useApiCall).mock.calls.at(-1)?.[1]
    const body = options?.body
    expect(body).toBeInstanceOf(FormData)
    if (body instanceof FormData) {
      expect(body.get('agentFileName')).toBe('patch.zip')
      expect(body.get('agentFileSize')).toBe('2048')
      expect(body.has('file')).toBe(false)
    }
  })

  it('should answer null when the request failed', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)

    expect(await useDownloads().apiList()).toBeNull()
  })

  it('should upload a download as form data', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 3 })
    const file = new File(['zip'], 'patch.zip')
    const image = new File(['png'], 'patch.png')

    expect(
      await useDownloads().apiCreate({
        name: 'Patch',
        description: 'Needed for the tournament',
        file,
        image,
      }),
    ).toEqual({ id: 3 })

    const [url, options] = vi.mocked(useApiCall).mock.calls[0]
    expect(url).toBe('/general/downloads')
    expect(options.method).toBe('post')
    const formData = options.body as FormData
    expect(formData.get('name')).toBe('Patch')
    expect(formData.get('description')).toBe('Needed for the tournament')
    expect(formData.get('file')).toBe(file)
    expect(formData.get('image')).toBe(image)
  })

  it('should send the category, the game and the must-have flag', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 4 })

    await useDownloads().apiCreate({
      name: 'Patch',
      description: '',
      file: new File(['zip'], 'patch.zip'),
      image: new File(['png'], 'patch.png'),
      categoryId: 3,
      gameName: 'Quake',
      isMustHave: true,
    })

    const formData = vi.mocked(useApiCall).mock.calls[0][1].body as FormData
    expect(formData.get('categoryId')).toBe('3')
    expect(formData.get('gameName')).toBe('Quake')
    expect(formData.get('isMustHave')).toBe('true')
  })

  it('should send empty fields for no category and no game, since an edit is a full save', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 3 })

    await useDownloads().apiEdit(3, {
      name: 'Patch',
      description: '',
      image: null,
      categoryId: null,
      gameName: null,
      isMustHave: false,
    })

    const formData = vi.mocked(useApiCall).mock.calls[0][1].body as FormData
    expect(formData.get('categoryId')).toBe('')
    expect(formData.get('gameName')).toBe('')
    expect(formData.get('isMustHave')).toBe('false')
  })

  it('should send a link download without a file and skip empty fields', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 4 })

    await useDownloads().apiCreate({
      name: 'Maps',
      description: '',
      url: ' https://example.com/maps.zip ',
      size: '',
      checksum: 'a'.repeat(64),
      image: new File(['png'], 'maps.png'),
    })

    const formData = vi.mocked(useApiCall).mock.calls[0][1].body as FormData
    expect(formData.has('file')).toBe(false)
    expect(formData.get('url')).toBe('https://example.com/maps.zip')
    expect(formData.has('size')).toBe(false)
    expect(formData.get('checksum')).toBe('a'.repeat(64))
  })

  it.each(['', '  '])(
    'should upload a download without the description %j',
    async (description) => {
      vi.mocked(useApiCall).mockResolvedValue({ id: 3 })

      await useDownloads().apiCreate({
        name: 'Patch',
        description,
        file: new File(['zip'], 'patch.zip'),
        image: new File(['png'], 'patch.png'),
      })

      const [, options] = vi.mocked(useApiCall).mock.calls[0]
      expect((options.body as FormData).has('description')).toBe(false)
    },
  )

  it('should edit a download and leave out the files it keeps', async () => {
    vi.mocked(useApiCall).mockResolvedValue({ id: 3, name: 'Patch' })

    expect(
      await useDownloads().apiEdit(3, {
        name: 'Patch',
        description: '',
        file: null,
        image: null,
      }),
    ).toEqual({ id: 3, name: 'Patch' })

    const [url, options] = vi.mocked(useApiCall).mock.calls[0]
    expect(url).toBe('/general/downloads/3')
    expect(options.method).toBe('put')
    const formData = options.body as FormData
    expect([...formData.keys()]).toEqual(['name'])
  })

  it('should delete a download', async () => {
    vi.mocked(useApiCall).mockResolvedValue(true)

    expect(await useDownloads().apiDelete(3)).toBe(true)
    expect(useApiCall).toHaveBeenCalledWith('/general/downloads/3', {
      method: 'delete',
    })
  })

  it.each([
    ['isAllowedToAdd', 'downloadsCreate'],
    ['isAllowedToEdit', 'downloadsEdit'],
    ['isAllowedToDelete', 'downloadsDelete'],
  ] as const)('should grant %s with %s', (permission, routeName) => {
    const downloads = useDownloads()

    expect(downloads[permission].value).toBe(false)

    grantPermissions(routeName)

    expect(downloads[permission].value).toBe(true)
  })
})
