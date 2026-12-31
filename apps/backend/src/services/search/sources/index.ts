import type { SearchSource } from '../types'
import attendeeSource from './attendees'
import seatSource from './seats'
import gameSource from './games'
import tournamentSource from './tournaments'
import faqSource from './faq'
import ruleSource from './rules'
import downloadSource from './downloads'
import timetableSource from './timetable'
import boardPostSource from './boardPosts'

// In the order of the groups in the answer, like SEARCH_KINDS.
const SEARCH_SOURCES: SearchSource[] = [
  attendeeSource,
  seatSource,
  gameSource,
  tournamentSource,
  faqSource,
  ruleSource,
  downloadSource,
  timetableSource,
  boardPostSource,
]

export default SEARCH_SOURCES
