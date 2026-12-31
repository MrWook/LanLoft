// The text of a markdown snippet without its markup, in one line.
export const toPlainText = (markdown: string): string =>
  markdown
    // images and links keep their text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+])\s+/gm, '')
    .replace(/(\*\*|__|~~|\*|`)/g, '')
    .replace(/\s+/g, ' ')
    .trim()

// About `length` characters of the text around the first match, with an ellipsis where it is cut; null when the match
// is not in the text (a hit found by its title has none).
const toExcerpt = (
  text: string,
  match: string,
  length: number,
): string | null => {
  const plain = toPlainText(text)
  const index = plain.toLowerCase().indexOf(match.toLowerCase())
  if (index < 0) {
    return null
  }
  if (plain.length <= length) {
    return plain
  }

  const lead = Math.max(0, Math.floor((length - match.length) / 2))
  const start = Math.min(Math.max(0, index - lead), plain.length - length)
  const end = Math.min(plain.length, start + length)
  return `${start > 0 ? '…' : ''}${plain.slice(start, end)}${end < plain.length ? '…' : ''}`
}

export default toExcerpt
