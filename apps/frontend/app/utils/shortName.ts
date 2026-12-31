// Long names such as the text of a rule or an announcement are cut, since the name only has to make the entry
// recognisable, in a question as well as in the label a screen reader reads for a button.
const MAX_NAME_LENGTH = 80

export default function shortName(name: string): string {
  return name.length > MAX_NAME_LENGTH
    ? `${name.slice(0, MAX_NAME_LENGTH - 1).trimEnd()}…`
    : name
}
