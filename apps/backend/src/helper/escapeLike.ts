// Escapes the wildcards of LIKE, as a name or a search term may hold a percent sign or an underscore
const escapeLike = (value: string): string => value.replace(/[\\%_]/g, '\\$&')

export default escapeLike
