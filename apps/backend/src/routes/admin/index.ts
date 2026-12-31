import type { FastifyPluginAsync } from 'fastify'
import routeSettingsEdit from './settings/edit'
import routeSettingsExportDatabase from './settings/exportDatabase'
import routeUsersCreate from './users/create'
import routeUsersEdit from './users/edit'
import routeUsersList from './users/list'
import routeFeedbackList from './feedback/list'
import routeFeedbackCreate from './feedback/create'
import routeSettingsList from './settings/list'

// Register plugins
const routesRegister: FastifyPluginAsync = async (fastify) => {
  await fastify.register(routeSettingsEdit)
  await fastify.register(routeSettingsExportDatabase)
  await fastify.register(routeSettingsList)
  await fastify.register(routeUsersCreate)
  await fastify.register(routeUsersEdit)
  await fastify.register(routeUsersList)
  await fastify.register(routeFeedbackList)
  await fastify.register(routeFeedbackCreate)
}

export default routesRegister
