import { describe, expect, it, vi } from 'vitest'
import MarkupContentRepository from '../../db/repository/MarkupContent'
import setupFastify from '../../../tests/setup/setupFastify'
import addFaqQuestionRoute from './addFaqQuestion.route'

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
    expect(response.json().message).toBe(
      'An FAQ answer may not contain a heading of level 1 or 2',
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
