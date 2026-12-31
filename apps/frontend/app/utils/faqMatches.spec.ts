import { describe, expect, it } from 'vitest'
import type { MarkdownSection } from '~/utils/markdownHeadings'
import matchFaqQuestions from './faqMatches'

const section = (id: string, html: string, body: string): MarkdownSection => ({
  id,
  html,
  body,
})

const sections = [
  section('Parken', 'Parken', '<p>Parkplätze gibt es hinter der Halle.</p>'),
  section(
    'Netz',
    'Netzwerk',
    '<p>Bei Problemen mit dem WLAN fragt die Orga.</p>',
  ),
  section('Essen', 'Essen', '<p>Pizza kommt um acht.</p>'),
]

describe('matchFaqQuestions', () => {
  it('finds the section whose body holds a typed word', () => {
    expect(matchFaqQuestions(sections, 'Mein WLAN geht nicht')).toEqual([
      sections[1],
    ])
  })

  it('ignores words under four letters', () => {
    expect(matchFaqQuestions(sections, 'der die das')).toEqual([])
  })

  it('returns three sections at most', () => {
    const many = ['a', 'b', 'c', 'd', 'e'].map((id) =>
      section(id, 'Frage', '<p>wlan</p>'),
    )

    expect(matchFaqQuestions(many, 'wlan')).toEqual(many.slice(0, 3))
  })

  it('ignores punctuation and case', () => {
    expect(matchFaqQuestions(sections, 'WLAN!')).toEqual([sections[1]])
  })

  it('does not match on the tags', () => {
    expect(matchFaqQuestions(sections, 'strong')).toEqual([])
  })

  it('puts the section with more matching words first, ties in page order', () => {
    const list = [
      section('a', 'A', '<p>wlan</p>'),
      section('b', 'B', '<p>wlan passwort</p>'),
      section('c', 'C', '<p>wlan</p>'),
    ]

    expect(matchFaqQuestions(list, 'wlan passwort')).toEqual([
      list[1],
      list[0],
      list[2],
    ])
  })

  it('counts a repeated typed word once', () => {
    const list = [
      section('a', 'A', '<p>wlan</p>'),
      section('b', 'B', '<p>wlan passwort</p>'),
    ]

    expect(matchFaqQuestions(list, 'wlan wlan wlan')).toEqual(list)
  })
})
