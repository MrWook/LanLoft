import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import routeFeedbackCreate from './feedbackCreate'
import routeAuthenticate from './authenticate'
import routeTypeList from './typeList'
import routeSettingsList from './settingsList'
import routeGaming from './gaming'
import routeAdmin from './admin'

// Register plugins
const routesRegister: FastifyPluginAsync = async (fastify) => {
  await fastify.register(routeFeedbackCreate)
  await fastify.register(routeAuthenticate)
  await fastify.register(routeTypeList)
  await fastify.register(routeSettingsList)
  await fastify.register(routeGaming)
  await fastify.register(routeAdmin)

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  fastify.get('/.well-known/server-health', async () => {})
}

export default fastifyPlugin(routesRegister)
