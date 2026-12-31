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
    return $i18n.t(`server.API_${options.method?.toUpperCase()}_SUCCEED`)
  }

  const getErrorMessage = () => {
    if (messagePath) {
      return $i18n.t(`${messagePath}.error`)
    }
    return $i18n.t('server.API_FAILED')
  }

  let headers = {
    ...(options.headers && { ...options.headers }),
  }
  if (import.meta.server) {
    headers = useRequestHeaders(['cookie']) as string
  }
  const result = await $fetch(`${$config.public.apiUrl}/api${url}`, {
    credentials: 'include',
    ...options,
    headers,
  })
    .then((response) => {
      if (options.method && options.method.toLocaleLowerCase() !== 'get') {
        toast.success(getSuccessMessage())
      }
      // want the || explicit
      return response || true
    })
    .catch((error: unknown) => {
      console.log('error', error)
      if (error instanceof FetchError) {
        if (error.status && error.data.meaning) {
          toast.error($i18n.t(`fetch.errors.${error.data.meaning}`))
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
