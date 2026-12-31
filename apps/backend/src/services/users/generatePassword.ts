import { randomInt } from 'node:crypto'

export const PASSWORD_LENGTH = 12

// Letters and digits without the ones that look alike (0 and O, 1, l and I), as the duty reads the password out loud or
// the attendee types it off a screen.
export const PASSWORD_ALPHABET =
  'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'

const generatePassword = (): string =>
  Array.from(
    { length: PASSWORD_LENGTH },
    () => PASSWORD_ALPHABET[randomInt(PASSWORD_ALPHABET.length)],
  ).join('')

export default generatePassword
