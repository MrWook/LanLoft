import {
  DOWNLOAD_CHECKSUM_PATTERN,
  isAllowedDownloadUrl,
} from '@repo/shared/src/api/general/downloads/downloadUrl'

interface SourceFields {
  url?: { value: string }
  size?: { value: string }
  checksum?: { value: string }
  agentFileName?: { value: string }
  agentFileSize?: { value: string }
}

export interface DownloadSource {
  // null when the form names no link
  url: string | null
  size: number | null
  checksum: string | null
  // the loose file of the download agent, null for a file or a link
  agentFile: { name: string; size: number } | null
}

// Reads the link fields of the create and the edit form, where an empty field counts as not given. Null when they
// don't fit: a file and a url at once, a typed size or checksum without a url (a file gets both computed and must not
// have them dropped silently), a url the page would not show, or a size or checksum that is none. A loose file of the
// agent stands alone: it comes with a size, and with no file, link or checksum.
const readDownloadSource = (
  body: SourceFields,
  hasFile: boolean,
): DownloadSource | null => {
  const url = body.url?.value.trim() ?? ''
  const typedSize = body.size?.value.trim() ?? ''
  const typedChecksum = body.checksum?.value.trim() ?? ''
  const agentFileName = body.agentFileName?.value.trim() ?? ''
  const agentFileSize = body.agentFileSize?.value.trim() ?? ''
  if (agentFileName !== '' || agentFileSize !== '') {
    const size = Number(agentFileSize)
    const isSingle = !hasFile && url === '' && typedSize === ''
    if (
      !isSingle ||
      typedChecksum !== '' ||
      agentFileName === '' ||
      !/^\d+$/.test(agentFileSize) ||
      !Number.isSafeInteger(size)
    ) {
      return null
    }
    return {
      url: null,
      size,
      checksum: null,
      agentFile: { name: agentFileName, size },
    }
  }
  if (hasFile && url !== '') {
    return null
  }
  if (url === '') {
    return typedSize === '' && typedChecksum === ''
      ? { url: null, size: null, checksum: null, agentFile: null }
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
    agentFile: null,
  }
}

export default readDownloadSource
