// The token holds the time in seconds, like its iat and exp, and the column stores no fractions, so a time is stored
// without milliseconds and the one of the token equals the one read back
export const passwordChangedNow = () => {
  const now = new Date()
  now.setMilliseconds(0)
  return now
}

export const toTokenTime = (passwordChangedAt: Date | null) =>
  passwordChangedAt ? Math.floor(passwordChangedAt.getTime() / 1000) : null
