import { describe, expect, it, vi } from 'vitest'
import MarkupContentRepository from '../../db/repository/MarkupContent'
import setupFastify from '../../../tests/setup/setupFastify'
import { splitsFaq } from '@repo/shared/src/api/markup/addFaqQuestion.schema'
import addFaqQuestionRoute from './addFaqQuestion.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

async function post(payload: object) {
  const app = await setupFastify()
  app.register(addFaqQuestionRoute, { prefix: '/markup' })
  return app.inject({ method: 'POST', url: '/markup/faq/questions', payload })
}

describe('POST /markup/faq/questions', () => {
  it('should append the trimmed question and answer to the FAQ', async () => {
    const appendMock = vi
      .spyOn(MarkupContentRepository.prototype, 'append')
      .mockResolvedValue()

    const response = await post({
      language: 'de',
      question: '  Q  ',
      answer: '\nA\n',
    })

    expect(response.statusCode).toBe(200)
    expect(appendMock).toHaveBeenCalledWith(
      'faq',
      'de',
      '\n\n## Q\n\nA\n',
      '# FAQ',
    )
  })

  it('should refuse an answer with a heading that splits the FAQ', async () => {
    const appendMock = vi
      .spyOn(MarkupContentRepository.prototype, 'append')
      .mockResolvedValue()

    const response = await post({
      language: 'de',
      question: 'Q',
      answer: 'x\n## y',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().message).toBe(
      'An FAQ answer may not contain a heading of level 1 or 2 or an unclosed code block',
    )
    expect(appendMock).not.toHaveBeenCalled()
  })

  it.each(['# Q', '   ', 'a\nb', ''])(
    'should refuse the question %j',
    async (question) => {
      const appendMock = vi
        .spyOn(MarkupContentRepository.prototype, 'append')
        .mockResolvedValue()

      const response = await post({ language: 'de', question, answer: 'A' })

      expect(response.statusCode).toBe(400)
      expect(appendMock).not.toHaveBeenCalled()
    },
  )
})

// The cases were checked against the renderer of the frontend (marked): the first ones render a heading of level 1 or 2.
describe('splitsFaq', () => {
  it.each([
    '# a',
    'x\n## b',
    'text\n====',
    'text\n---',
    'x\r\n## b',
    'text\n-',
    'text\n=',
    '> ## x',
    '- ## x',
    '1. ## x',
    '> - ## x',
    '> text\n> -',
    '```\ncode',
    '~~~\ncode\n```',
    '```\ncode\n\n## q',
    '```\n# c\n```\n## d',
  ])('should find what splits or breaks the FAQ in %j', (answer) => {
    expect(splitsFaq(answer)).toBe(true)
  })

  it.each([
    '### c',
    'a\n\n---\nb',
    '#hashtag',
    'plain text',
    '-',
    '```\n# comment\n```',
    '~~~\n## c\n~~~\ntext',
    '```\ncode\n```\nafter',
    '> quote\n>\n> ---',
  ])('should let %j through', (answer) => {
    expect(splitsFaq(answer)).toBe(false)
  })
})
