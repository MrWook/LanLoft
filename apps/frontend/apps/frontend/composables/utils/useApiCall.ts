import type { NitroFetchOptions } from 'nitropack'
import useToast from '~/composables/utils/useToast'
import { FetchError } from 'ofetch'

const useApiCall = async <Response>(
  url: string,
  options: NitroFetchOptions<any>,
  messagePath?: string,
) => {
  const $config = useRuntimeConfig()

  const { $i18n } = useNuxtApp()
  const toast = useToast()

  const getSuccessMessage = () => {
    if (messagePath) {
      return $i18n.t(`${messagePath}.success`)
    }
    return $i18n.t(`server.API_${options.method!.toUpperCase()}_SUCCEED`)
  }

  const getErrorMessage = () => {
    if (messagePath) {
      return $i18n.t(`${messagePath}.error`)
    }
    return $i18n.t('server.API_FAILED')
  }

  let headers = {
    // eslint-disable-next-line @typescript-eslint/no-misused-spread
    ...(options.headers && { ...options.headers }),
  }

  let { apiUrl } = $config.public
  if (import.meta.server) {
    headers = useRequestHeaders(['cookie']) as string
    // eslint-disable-next-line prefer-destructuring
    apiUrl = $config.apiUrl
  }
  const result = await $fetch(`${apiUrl}/api${url}`, {
    credentials: 'include',
    ...options,
    headers,
  })
    .then((response) => {
      if (options.method && options.method.toLocaleLowerCase() !== 'get') {
        toast.success(getSuccessMessage())
      }
      // want the || explicit
      // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
      return response || true
    })
    .catch((error: unknown) => {
      if (error instanceof FetchError) {
        if (error.status && error.data.meaning) {
          toast.error($i18n.t(`fetch.errors.${error.data.meaning as string}`))
        } else {
          toast.error(getErrorMessage())
        }
        return null
      }
      return null
    })

  return result as Response | null
}

export default useApiCall
