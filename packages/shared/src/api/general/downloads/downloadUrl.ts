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
