import type { FastifyPluginAsync } from 'fastify'
import routeRulesCreate from './rules/create'
import routeRulesEdit from './rules/edit'
import routeRulesList from './rules/list'
import routeRulesRemove from './rules/remove'

// Register plugins
const routesRegister: FastifyPluginAsync = async (fastify) => {
  await fastify.register(routeRulesCreate)
  await fastify.register(routeRulesEdit)
  await fastify.register(routeRulesList)
  await fastify.register(routeRulesRemove)
  await fastify.register(routeRulesCreate)
  await fastify.register(routeRulesEdit)
  await fastify.register(routeRulesList)
  await fastify.register(routeRulesRemove)
}

export default routesRegister
