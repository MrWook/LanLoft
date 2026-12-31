import type { FastifyPluginAsync } from 'fastify'
import routeFeedbackCreate from './feedbackCreate'
import routeAuthenticate from './authenticate'
import routeTypeList from './typeList'
import routeSettingsList from './settingsList'
import routeGaming from './gaming'
import routeAdmin from './admin'

// Register plugins
const routesRegister: FastifyPluginAsync = async (fastify) => {
  await fastify.register(routeFeedbackCreate)
  await fastify.register(routeAuthenticate, { prefix: 'auth/' })
  await fastify.register(routeTypeList)
  await fastify.register(routeSettingsList, { prefix: 'admin/' })
  await fastify.register(routeGaming)
  await fastify.register(routeAdmin, { prefix: 'admin/' })
}

export default routesRegister
