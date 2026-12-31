import type { ListDownloadsEntry } from '@repo/shared/src/api/general/downloads/listDownloads.schema'

// Decomposing a letter and dropping its combining marks makes "café" and "CAFE" the same text.
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .toLowerCase()
    .trim()

// A blank term matches everything. The title, the description, the game and the category are searched.
export default function downloadMatches(
  download: ListDownloadsEntry,
  term: string,
): boolean {
  const needle = normalize(term)
  if (needle === '') {
    return true
  }
  return [
    download.name,
    download.description,
    download.gameName,
    download.categoryName,
  ].some((field) => field !== null && normalize(field).includes(needle))
}
