import type { MarkdownSection } from '~/utils/markdownHeadings'

// Shorter words ("der", "ich", "ist") say nothing about the topic.
const MIN_WORD_LENGTH = 4

const words = (text: string) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= MIN_WORD_LENGTH)

// The questions of the FAQ that share words with a text, the ones sharing the most first and equal ones in page order.
export default function matchFaqQuestions(
  sections: MarkdownSection[],
  text: string,
  limit = 3,
): MarkdownSection[] {
  const typedWords = new Set(words(text))
  if (typedWords.size === 0) {
    return []
  }
  return sections
    .map((section, index) => {
      // The tags are no words of the answer.
      const sectionWords = new Set(
        words(`${section.html} ${section.body}`.replace(/<[^>]*>/g, ' ')),
      )
      const score = [...typedWords].filter((word) =>
        sectionWords.has(word),
      ).length
      return { section, index, score }
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map(({ section }) => section)
}
