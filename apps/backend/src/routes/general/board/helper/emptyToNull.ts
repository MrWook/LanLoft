// The form sends an empty body for a post without one
const emptyToNull = (text: string): string | null => {
  const trimmed = text.trim()
  return trimmed === '' ? null : trimmed
}

export default emptyToNull
