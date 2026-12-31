import useToast from '~/composables/utils/useToast'

// The LAN is usually served over plain http, where browsers have no clipboard api,
// so the copy falls back to a hidden textarea and execCommand there. execCommand is deprecated,
// but it is the only way to copy without the clipboard api.
/* eslint-disable @typescript-eslint/no-deprecated */
const copyLegacy = (text: string) => {
  if (typeof document.execCommand !== 'function') {
    return false
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    document.body.removeChild(textarea)
  }
}
/* eslint-enable @typescript-eslint/no-deprecated */

// The DOM types declare the clipboard api always present, but it is missing outside a secure context
export const findClipboard = (): Clipboard | undefined => navigator.clipboard

// resolves false when the browser has no clipboard api
const copyWithApi = async (text: string) => {
  const clipboard = findClipboard()
  if (!clipboard) {
    return copyLegacy(text)
  }
  await clipboard.writeText(text)
  return true
}

export default function useCopy() {
  const toast = useToast()
  const $i18n = useI18n()

  const copy = async (text: string) => {
    const copied = await copyWithApi(text).catch(() => copyLegacy(text))

    if (copied) {
      toast.success($i18n.t('copiedToClipboard'))
    } else {
      // the text stays on screen, so the hint tells the person to copy it by hand
      toast.info($i18n.t('copyFailed'))
    }
    return copied
  }

  return { copy }
}
