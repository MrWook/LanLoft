import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  addFaqQuestionBodySchema,
  addFaqQuestionPayloadSchema,
  splitsFaq,
} from '@repo/shared/src/api/markup/addFaqQuestion.schema'
import MarkupContentRepository from '../../db/repository/MarkupContent'

const FAQ_NAME = 'faq'
const FAQ_INITIAL_CONTENT = '# FAQ'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Append a question with its answer to the FAQ',
    tags: ['markup'],
    body: addFaqQuestionBodySchema,
    response: {
      200: addFaqQuestionPayloadSchema,
      400: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/faq/questions',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'faqQuestionAdd',
        liveUpdateTopics: [LiveUpdateTopic.MARKUP],
      },
    },
    async (request) => {
      const question = request.body.question.trim()
      const answer = request.body.answer.trim()

      // The answer must stay inside its question, the FAQ lists its questions by the level 2 headings.
      if (!answer || splitsFaq(answer)) {
        throw fastify.customErrors.faqAnswerInvalid({
          origin: 'faqQuestionAdd',
        })
      }

      const markupContentRepository = new MarkupContentRepository(fastify.db)
      await markupContentRepository.append(
        FAQ_NAME,
        request.body.language,
        `\n\n## ${question}\n\n${answer}\n`,
        FAQ_INITIAL_CONTENT,
      )
    },
  )
}

export default routes
