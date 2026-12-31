import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FetchError, type FetchContext } from 'ofetch'
import { appendResponseHeader, type H3Event } from 'h3'
import type { NitroFetchOptions } from 'nitropack'
import useToast, { ToastType } from './useToast'
import useApiCall from './useApiCall'

vi.mock('h3', () => ({ appendResponseHeader: vi.fn() }))

// The route types of $fetch are too deep to mock it directly
const fetchMock = () =>
  vi.mocked(
    $fetch as unknown as (
      url: string,
      options: NitroFetchOptions<string>,
    ) => Promise<unknown>,
  )

// Runs the response hook the way ofetch does, with the headers of a response the backend sent
const respond = async (
  options: NitroFetchOptions<string>,
  headers: Headers,
) => {
  const hook = options.onResponse
  if (typeof hook !== 'function') {
    throw new Error('no response hook')
  }
  // the hook reads the headers only, a whole fetch context would need a request and its options
  await hook({ response: { headers } } as unknown as FetchContext & {
    response: Response
  })
}

const fetchError = (data?: unknown) => {
  const error = new FetchError('Request failed')
  error.data = data
  return error
}

describe('useApiCall', () => {
  beforeEach(() => {
    useToast().dismiss()
  })

  it('should call the api with the cookies included', async () => {
    fetchMock().mockResolvedValue({ id: 1 })

    await useApiCall('/general/rules', {
      method: 'post',
      body: { text: 'Be nice' },
      headers: { 'x-custom': 'yes' },
    })

    expect($fetch).toHaveBeenCalledWith(
      'http://localhost:3000/api/general/rules',
      {
        credentials: 'include',
        method: 'post',
        body: { text: 'Be nice' },
        headers: { 'x-custom': 'yes' },
      },
    )
  })

  it('should merge the request cookie into the headers of the caller', async () => {
    fetchMock().mockResolvedValue({ id: 1 })
    vi.mocked(useRequestHeaders).mockReturnValue({ cookie: 'session=abc' })

    await useApiCall('/general/rules', { headers: { 'x-custom': 'yes' } })

    expect($fetch).toHaveBeenCalledWith(
      'http://localhost:3000/api/general/rules',
      {
        credentials: 'include',
        headers: { 'cookie': 'session=abc', 'x-custom': 'yes' },
      },
    )
  })

  it('should pass the cookies of the backend on to the response of the page on the server', async () => {
    // the composable only hands the event on to h3
    const event = { path: '/' } as unknown as H3Event
    vi.mocked(useRequestEvent).mockReturnValue(event)
    fetchMock().mockResolvedValue(true)

    await useApiCall('/authenticate/logout', { method: 'post' })

    const headers = new Headers()
    headers.append('set-cookie', 'session=; Max-Age=1; Path=/')
    headers.append('set-cookie', 'other=1; Path=/')
    await respond(fetchMock().mock.calls[0][1], headers)

    expect(appendResponseHeader).toHaveBeenCalledWith(
      event,
      'set-cookie',
      'session=; Max-Age=1; Path=/',
    )
    expect(appendResponseHeader).toHaveBeenCalledWith(
      event,
      'set-cookie',
      'other=1; Path=/',
    )
  })

  it('should leave the cookies to the browser on the client', async () => {
    fetchMock().mockResolvedValue({ id: 1 })

    await useApiCall('/general/rules', {})

    expect(fetchMock().mock.calls[0][1]).not.toHaveProperty('onResponse')
  })

  it('should return the response', async () => {
    fetchMock().mockResolvedValue([{ id: 1 }])

    expect(await useApiCall('/general/rules', {})).toEqual([{ id: 1 }])
  })

  it.each([undefined, null, ''])(
    'should return true for an empty response (%o)',
    async (response) => {
      fetchMock().mockResolvedValue(response)

      expect(await useApiCall('/general/rules/1', { method: 'delete' })).toBe(
        true,
      )
    },
  )

  it.each([undefined, 'get', 'GET'] as const)(
    'should not show a toast for a successful %s request',
    async (method) => {
      fetchMock().mockResolvedValue([])

      await useApiCall('/general/rules', { method })

      expect(useToast().active.value).toBe(false)
    },
  )

  it.each([
    ['post', 'server.API_POST_SUCCEED'],
    ['put', 'server.API_PUT_SUCCEED'],
    ['delete', 'server.API_DELETE_SUCCEED'],
  ] as const)(
    'should show the generic success toast for a %s request',
    async (method, message) => {
      fetchMock().mockResolvedValue({ id: 1 })

      await useApiCall('/general/rules', { method })

      expect(useToast().type.value).toBe(ToastType.SUCCESS)
      expect(useToast().message.value).toBe(message)
    },
  )

  it('should show the success toast of the message path', async () => {
    vi.spyOn(useNuxtApp().$i18n, 'te').mockImplementation(
      (key) => key === 'login.success',
    )
    fetchMock().mockResolvedValue({ id: 1 })

    await useApiCall('/authenticate/login', { method: 'post' }, 'login')

    expect(useToast().message.value).toBe('login.success')
  })

  it('should leave out the toast when the message path has no success text', async () => {
    fetchMock().mockResolvedValue({ id: 3 })

    expect(
      await useApiCall(
        '/admin/attendance/3',
        { method: 'put' },
        'pages.checkIn',
      ),
    ).toEqual({ id: 3 })
    expect(useToast().active.value).toBe(false)
  })

  it('should return null and show the error toast of the message path', async () => {
    vi.spyOn(useNuxtApp().$i18n, 'te').mockImplementation(
      (key) => key === 'login.error',
    )
    fetchMock().mockRejectedValue(fetchError({ code: 'markupNotFound' }))

    const result = await useApiCall(
      '/authenticate/login',
      { method: 'post' },
      'login',
    )

    expect(result).toBeNull()
    expect(useToast().type.value).toBe(ToastType.ERROR)
    expect(useToast().message.value).toBe('login.error')
  })

  it('should show the translated error code when the message path has no error text', async () => {
    vi.spyOn(useNuxtApp().$i18n, 'te').mockImplementation(
      (key) => key === 'fetch.errors.pollExpired',
    )
    fetchMock().mockRejectedValue(fetchError({ code: 'pollExpired' }))

    await useApiCall(
      '/general/poll/1/vote',
      { method: 'post' },
      'pages.poll.voteMessage',
    )

    expect(useToast().message.value).toBe('fetch.errors.pollExpired')
  })

  it('should show the translated error code of the backend', async () => {
    vi.spyOn(useNuxtApp().$i18n, 'te').mockImplementation(
      (key) => key === 'fetch.errors.markupAlreadyExists',
    )
    fetchMock().mockRejectedValue(fetchError({ code: 'markupAlreadyExists' }))

    await useApiCall('/markup', { method: 'post' })

    expect(useToast().message.value).toBe('fetch.errors.markupAlreadyExists')
  })

  // the upload dialogs call through useApiCall, so a refused upload shows the text of its code
  it('should show the storage full text for a refused upload', async () => {
    const { $i18n } = useNuxtApp()
    vi.spyOn($i18n, 'te').mockImplementation(
      (key) => key === 'fetch.errors.storageFull',
    )
    fetchMock().mockRejectedValue(fetchError({ code: 'storageFull' }))

    await useApiCall('/general/downloads', { method: 'post' })

    expect(useToast().message.value).toBe('fetch.errors.storageFull')
  })

  it('should hand the error code to the caller', async () => {
    fetchMock().mockRejectedValue(fetchError({ code: 'nicknameTaken' }))
    const onError = vi.fn()

    await useApiCall('/profile', { method: 'put' }, undefined, onError)

    expect(onError).toHaveBeenCalledWith('nicknameTaken')
  })

  it('should leave out the toast when the caller shows the error itself', async () => {
    fetchMock().mockRejectedValue(fetchError({ code: 'nicknameTaken' }))

    const result = await useApiCall(
      '/profile',
      { method: 'put' },
      undefined,
      () => true,
    )

    expect(result).toBeNull()
    expect(useToast().active.value).toBe(false)
  })

  it('should keep the toast when the caller does not show the error', async () => {
    fetchMock().mockRejectedValue(fetchError({ code: 'markupAlreadyExists' }))

    await useApiCall('/markup', { method: 'post' }, undefined, () => false)

    expect(useToast().active.value).toBe(true)
    expect(useToast().message.value).toBe('server.API_FAILED')
  })

  it.each([
    ['an untranslated code', { code: 'FST_ERR_VALIDATION' }],
    ['a code that is no string', { code: 400 }],
    ['no code', undefined],
  ])('should show the generic error for %s', async (_, data) => {
    fetchMock().mockRejectedValue(fetchError(data))

    await useApiCall('/markup', { method: 'post' })

    expect(useToast().message.value).toBe('server.API_FAILED')
  })

  describe('while offline', () => {
    beforeEach(() => {
      useState('online-state-browser').value = false
    })

    it('should show no error for a read that fails', async () => {
      fetchMock().mockRejectedValue(fetchError({ code: 'markupNotFound' }))

      expect(await useApiCall('/markup', { method: 'get' })).toBeNull()
      expect(await useApiCall('/markup', {})).toBeNull()

      expect(useToast().active.value).toBe(false)
    })

    it('should still show the error of a read the server answered', async () => {
      const error = fetchError({ code: 'markupNotFound' })
      error.response = new Response(null, { status: 500 })
      fetchMock().mockRejectedValue(error)

      await useApiCall('/markup', { method: 'get' })

      expect(useToast().type.value).toBe(ToastType.ERROR)
    })

    it('should still show the error of a write that fails', async () => {
      fetchMock().mockRejectedValue(fetchError({ code: 'markupNotFound' }))

      await useApiCall('/markup', { method: 'post' })

      expect(useToast().type.value).toBe(ToastType.ERROR)
    })
  })

  it('should return null without a toast for errors that are no fetch errors', async () => {
    fetchMock().mockRejectedValue(new Error('Something else'))

    expect(await useApiCall('/markup', { method: 'post' })).toBeNull()
    expect(useToast().active.value).toBe(false)
  })
})
