import {
  DOWNLOAD_CHECKSUM_PATTERN,
  isAllowedDownloadUrl,
} from '@repo/shared/src/api/general/downloads/downloadUrl'

interface SourceFields {
  url?: { value: string }
  size?: { value: string }
  checksum?: { value: string }
}

export interface DownloadSource {
  // null when the form names no link
  url: string | null
  size: number | null
  checksum: string | null
}

// Reads the link fields of the create and the edit form, where an empty field counts as not given. Null when they
// don't fit: a file and a url at once, a typed size or checksum without a url (a file gets both computed and must not
// have them dropped silently), a url the page would not show, or a size or checksum that is none.
const readDownloadSource = (
  body: SourceFields,
  hasFile: boolean,
): DownloadSource | null => {
  const url = body.url?.value.trim() ?? ''
  const typedSize = body.size?.value.trim() ?? ''
  const typedChecksum = body.checksum?.value.trim() ?? ''
  if (hasFile && url !== '') {
    return null
  }
  if (url === '') {
    return typedSize === '' && typedChecksum === ''
      ? { url: null, size: null, checksum: null }
      : null
  }
  if (!isAllowedDownloadUrl(url)) {
    return null
  }
  if (typedSize !== '' && !/^\d+$/.test(typedSize)) {
    return null
  }
  if (typedChecksum !== '' && !DOWNLOAD_CHECKSUM_PATTERN.test(typedChecksum)) {
    return null
  }
  const size = typedSize === '' ? null : Number(typedSize)
  if (size !== null && !Number.isSafeInteger(size)) {
    return null
  }
  return {
    url,
    size,
    checksum: typedChecksum === '' ? null : typedChecksum.toLowerCase(),
  }
}

export default readDownloadSource
