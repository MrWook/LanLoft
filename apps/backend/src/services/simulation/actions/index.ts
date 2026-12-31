import announcement from './announcement'
import board from './board'
import chat from './chat'
import checkIn from './checkIn'
import duty from './duty'
import dutySwap from './dutySwap'
import feedback from './feedback'
import foodRun from './foodRun'
import gameSearch from './gameSearch'
import gameServer from './gameServer'
import handleOrder from './handleOrder'
import helpDesk from './helpDesk'
import order from './order'
import playGame from './playGame'
import poll from './poll'
import takeSeat from './takeSeat'
import timetable from './timetable'
import tournament from './tournament'
import type { SimulationAction } from './types'

// checkIn and playGame weigh the most, since arriving and playing is what a LAN party mostly is
export const SIMULATION_ACTIONS: SimulationAction[] = [
  checkIn,
  takeSeat,
  playGame,
  gameServer,
  chat,
  order,
  handleOrder,
  foodRun,
  tournament,
  gameSearch,
  helpDesk,
  board,
  poll,
  announcement,
  timetable,
  duty,
  dutySwap,
  feedback,
]
