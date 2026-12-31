export type RepeatCheck =
  | { status: 'none' }
  | { status: 'ok'; repeatEveryHours: number; repeatUntil: Date | null }
  // an end before the time of the first send, or an end without a repeat
  | { status: 'invalid' }
  // a repeat with neither an end nor a party end to take it from
  | { status: 'noEnd' }

// Reads the repeat of a scheduled announcement as the dialog sent it. The rhythm itself is bounded by the schema.
const checkRepeat = (
  input: {
    readonly sendAt: Date
    readonly repeatEveryHours?: number
    readonly repeatUntil?: string
  },
  partyEnd: Date | null,
): RepeatCheck => {
  const { sendAt, repeatEveryHours } = input
  const repeatUntil =
    input.repeatUntil === undefined ? null : new Date(input.repeatUntil)
  if (repeatEveryHours === undefined) {
    return repeatUntil === null ? { status: 'none' } : { status: 'invalid' }
  }
  if (repeatUntil !== null && repeatUntil < sendAt) {
    return { status: 'invalid' }
  }
  if (repeatUntil === null && partyEnd === null) {
    return { status: 'noEnd' }
  }
  return { status: 'ok', repeatEveryHours, repeatUntil }
}

export default checkRepeat
