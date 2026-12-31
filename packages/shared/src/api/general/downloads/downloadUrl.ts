// the length of the url column of the downloads table
export const DOWNLOAD_URL_MAX_LENGTH = 2048

const ALLOWED_SCHEMES = /^(https?|ftp|smb|steam):\/\/\S+$/i
// A UNC path names a host and a share: \\host\share
const UNC_PATH = /^\\\\[^\\\s]+\\\S+$/

// A download link is shown as a link or offered for copying, so only schemes that a person opens on purpose pass.
// Anything that runs code or embeds data (javascript:, data:) must never reach a card.
export function isAllowedDownloadUrl(url: string): boolean {
  return ALLOWED_SCHEMES.test(url) || UNC_PATH.test(url)
}

export const DOWNLOAD_CHECKSUM_PATTERN = /^[0-9a-fA-F]{64}$/

// Browsers open these schemes (steam:// through the Steam client); they dropped FTP, and smb:// and UNC paths never worked.
export function isOpenableDownloadUrl(url: string): boolean {
  return isAllowedDownloadUrl(url) && /^(https?|steam):\/\//i.test(url)
}

interface DownloadHrefSource {
  id: number
  filePath: string | null
  url: string | null
}

// Where a card's button leads: an upload and an openable link go through the backend, which counts the fetch; any
// other link (ftp, smb, a UNC path) is only offered for copying and so is not counted.
export function downloadHref(download: DownloadHrefSource): {
  href: string
  isCopied: boolean
} {
  if (download.url === null) {
    return {
      href: `/api/general/downloads/${download.id}/file`,
      isCopied: false,
    }
  }
  if (isOpenableDownloadUrl(download.url)) {
    return { href: `/api/general/downloads/${download.id}/go`, isCopied: false }
  }
  return { href: download.url, isCopied: true }
}
