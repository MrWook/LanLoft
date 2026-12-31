export interface MarkdownHeading {
  // the id markdownFactory gives the heading, to link to it
  id: string
  // the content of the heading, already sanitized by markdownFactory
  html: string
}

export interface MarkdownSection extends MarkdownHeading {
  // the html between this heading and the next one of its level
  body: string
}

const findHeadings = (html: string, level: number) => {
  const headingRegex = new RegExp(
    `<h${level} id="([^"]*)">([\\s\\S]*?)</h${level}>`,
    'g',
  )
  return [...html.matchAll(headingRegex)]
}

// The headings of one level in the html of markdownFactory, e.g. the questions of the FAQ
export default function markdownHeadings(
  html: string,
  level: number,
): MarkdownHeading[] {
  return findHeadings(html, level).map(([, id, content]) => ({
    id,
    html: content,
  }))
}

// Splits the html of markdownFactory at the headings of one level, e.g. the FAQ into its questions and answers.
// The intro is everything in front of the first heading, the whole html when there is none.
export function markdownSections(
  html: string,
  level: number,
): { intro: string; sections: MarkdownSection[] } {
  const headings = findHeadings(html, level)
  const sections = headings.map((heading, index) => {
    const [match, id, content] = heading
    const start = heading.index + match.length
    const end = headings[index + 1]?.index ?? html.length
    return { id, html: content, body: html.slice(start, end).trim() }
  })
  return {
    intro: html.slice(0, headings[0]?.index ?? html.length).trim(),
    sections,
  }
}
