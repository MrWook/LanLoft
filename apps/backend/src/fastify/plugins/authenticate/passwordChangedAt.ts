// The token holds the time in seconds, like its iat and exp, and the column stores no fractions, so a time is stored
// without milliseconds and the one of the token equals the one read back. A change in the same second as the one
// before takes the next second, since a token is checked by its time being equal to the stored one and the token
// issued between the two would otherwise stay valid.
export const passwordChangedNow = (previous: Date | null) => {
  const now = new Date()
  now.setMilliseconds(0)
  if (previous && now.getTime() <= previous.getTime()) {
    return new Date(Math.floor(previous.getTime() / 1000) * 1000 + 1000)
  }
  return now
}

export const toTokenTime = (passwordChangedAt: Date | null) =>
  passwordChangedAt ? Math.floor(passwordChangedAt.getTime() / 1000) : null
