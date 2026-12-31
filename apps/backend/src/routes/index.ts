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
  await fastify.register(routeFeedbackCreate, { prefix: 'api/' })
  await fastify.register(routeAuthenticate, { prefix: 'api/auth/' })
  await fastify.register(routeTypeList, { prefix: 'api/' })
  await fastify.register(routeSettingsList, { prefix: 'api/admin/' })
  await fastify.register(routeGaming, { prefix: 'api/' })
  await fastify.register(routeAdmin, { prefix: 'api/admin/' })
}

export default fastifyPlugin(routesRegister)
