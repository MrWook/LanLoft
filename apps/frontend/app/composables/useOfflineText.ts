import useOnlineState from '~/composables/useOnlineState'

// What the banner says and the locked buttons answer on hover: the page is a copy from the cache, and since when.
const useOfflineText = () => {
  const { $i18n } = useNuxtApp()
  const { renderedAt } = useOnlineState()

  return computed(() => {
    return renderedAt.value === null
      ? $i18n.t('layout.offlineBannerNoTime')
      : $i18n.t('layout.offlineBanner', {
          time: $i18n.d(renderedAt.value, 'time'),
        })
  })
}

export default useOfflineText
