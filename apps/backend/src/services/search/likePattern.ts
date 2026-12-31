// The text as a LIKE pattern that finds it anywhere: `%`, `_` and the escape character itself stand for themselves.
const toLikePattern = (text: string): string =>
  `%${text.replace(/[\\%_]/g, '\\$&')}%`

export default toLikePattern
