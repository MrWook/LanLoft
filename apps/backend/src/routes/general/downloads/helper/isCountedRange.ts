// A download manager opens several ranges of one file at once, so only the request that starts at the beginning counts:
// the others would count the same download again. A request without Range is the whole file.
const FROM_START = /^bytes\s*=\s*0+\s*-/i

const isCountedRange = (header: string | undefined): boolean =>
  header === undefined || FROM_START.test(header.trim())

export default isCountedRange
