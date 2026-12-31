import type { NitroFetchOptions } from 'nitropack'
import useToast from '~/composables/utils/useToast'
import useOnlineState from '~/composables/useOnlineState'
import { FetchError } from 'ofetch'
import { appendResponseHeader } from 'h3'

const useApiCall = async <Response>(
  url: string,
  options: NitroFetchOptions<string>,
  messagePath?: string,
  // Lets a form show the error code under its field. It returns true when the field shows the error, so a second
  // message in a toast would only repeat it.
  onError?: (code: unknown) => boolean,
) => {
  const $config = useRuntimeConfig()

  const { $i18n } = useNuxtApp()
  const toast = useToast()
  const { isOffline } = useOnlineState()

  // A message path without a success text (e.g. the check-in switches, which show the saved state themselves) leaves
  // out the toast, so a desk that toggles all evening is not covered by one.
  const getSuccessMessage = () => {
    if (messagePath) {
      const successPath = `${messagePath}.success`
      return $i18n.te(successPath) ? $i18n.t(successPath) : null
    }
    return $i18n.t(
      `server.API_${(options.method ?? 'get').toUpperCase()}_SUCCEED`,
    )
  }

  // The backend sends its error code (e.g. "markupAlreadyExists"), codes
  // without a translation (e.g. validation errors) get the generic message.
  // A message path without an error text (e.g. only "Your vote was counted")
  // keeps the message of the code.
  const getErrorMessage = (code: unknown) => {
    if (messagePath && $i18n.te(`${messagePath}.error`)) {
      return $i18n.t(`${messagePath}.error`)
    }
    const codeMessagePath = `fetch.errors.${String(code)}`
    if (typeof code === 'string' && $i18n.te(codeMessagePath)) {
      return $i18n.t(codeMessagePath)
    }
    return $i18n.t('server.API_FAILED')
  }

  // The browser sends its cookies on its own; on the server the request's cookie header is forwarded, and a header the
  // caller passes stays, with the caller's value winning for the same name. useRequestHeaders is empty in the browser.
  const headers = {
    ...useRequestHeaders(['cookie']),
    // eslint-disable-next-line @typescript-eslint/no-misused-spread
    ...(options.headers && { ...options.headers }),
  }

  // On the server the backend answers Nuxt, not the browser, so a cookie it sets or clears (e.g. the logout of an
  // invalid session) is passed on to the page's response; otherwise the browser keeps sending the old one. In the
  // browser there is no request event, and the cookie lands on its own.
  const event = useRequestEvent()
  const forwardCookies: NitroFetchOptions<string>['onResponse'] = ({
    response,
  }) => {
    if (!event) {
      return
    }
    for (const cookie of response.headers.getSetCookie()) {
      appendResponseHeader(event, 'set-cookie', cookie)
    }
  }

  let { apiUrl } = $config.public
  if (import.meta.server) {
    // eslint-disable-next-line prefer-destructuring
    apiUrl = $config.apiUrl
  }
  const result = await $fetch(`${apiUrl}/api${url}`, {
    credentials: 'include',
    ...options,
    headers,
    ...(event && { onResponse: forwardCookies }),
  })
    .then((response) => {
      const successMessage =
        options.method && options.method.toLocaleLowerCase() !== 'get'
          ? getSuccessMessage()
          : null
      if (successMessage) {
        toast.success(successMessage)
      }
      // want the || explicit: a route without a body (204) resolves to true, so such a call is typed useApiCall<true>
      // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
      return response || true
    })
    .catch((error: unknown) => {
      // A page that opened from the cache while offline loads its data again on hydration, and a toast per failed read
      // would only repeat what the banner says. A write that fails still tells, and so does a read the server
      // answered with an error, which the banner does not explain.
      const isReadWhileOffline =
        isOffline.value &&
        (options.method ?? 'get').toLowerCase() === 'get' &&
        error instanceof FetchError &&
        error.response === undefined
      if (error instanceof FetchError && !isReadWhileOffline) {
        const { code } = (error.data ?? {}) as { code?: unknown }
        if (!onError?.(code)) {
          toast.error(getErrorMessage(code))
        }
      }
      return null
    })

  return result as Response | null
}

export default useApiCall
