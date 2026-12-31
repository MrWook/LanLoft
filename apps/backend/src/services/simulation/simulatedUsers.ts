export type SimRole =
  'attendee' | 'orga' | 'entrance' | 'orders' | 'tournaments'

// A user of the running simulation, as the actions find and address them
export interface SimUser {
  id: number
  username: string
  permissionGroupId: number
  role: SimRole
}

export interface SimulatedUserSpec {
  username: string
  role: SimRole
  // the predefined permission group the user goes into
  groupName: string
  nickname: string
  clanTag: string | null
  steam: string | null
  discord: string | null
  battleNet: string | null
  epic: string | null
}

const NICKNAMES = [
  'Blitzkater',
  'NachtFalke',
  'PixelPanda',
  'ToastBrot',
  'Fuchsteufel',
  'LagMonster',
  'Kaffeekanne',
  'Turbo Otter',
  'SchattenWolf',
  'MausKlick',
  'Nebelhorn',
  'Dosenfisch',
  'Krümelmonster',
  'Eisbär',
  'FlinkeFee',
  'Quarkbombe',
  'Schnitzeljäger',
  'Laserhai',
  'GrillMeister',
  'Zwiebelritter',
  'Lichtbogen',
  'BitBär',
  'Funkenflug',
  'Donnerkeil',
  'Wackelpudding',
  'Sternschnuppe',
  'RaketenRalf',
  'Moorhuhn',
  'Glitzerstaub',
  'Pfannkuchen',
  'Kabelsalat',
  'Steckdose',
  'Tastenhelden',
  'Blaubeere',
  'Rauchzeichen',
  'Hufeisen',
  'Zahnrad',
  'Windhund',
  'Lötkolben',
  'Gummibär',
]

const CLAN_TAGS = ['LOFT', 'BYTE', 'PWN', 'GG', 'NOOB', 'ELITE', 'AFK', 'LAN']

const pad = (index: number) => String(index).padStart(2, '0')

const attendees: SimulatedUserSpec[] = NICKNAMES.map((nickname, index) => {
  const handle = nickname.toLowerCase().replaceAll(' ', '')
  // every third attendee has no clan and only some play on every platform, like real profiles
  return {
    username: `sim-${pad(index + 1)}`,
    role: 'attendee',
    groupName: 'user',
    nickname,
    clanTag: index % 3 === 2 ? null : CLAN_TAGS[index % CLAN_TAGS.length],
    steam: `${handle}_steam`,
    discord: `${handle}#${String(1000 + index)}`,
    battleNet:
      index % 2 === 0
        ? `${nickname.replaceAll(' ', '')}#${String(2000 + index)}`
        : null,
    epic: index % 4 === 0 ? `${handle}_epic` : null,
  }
})

const staffRoles = ['orga', 'entrance', 'orders', 'tournaments'] as const

const staff: SimulatedUserSpec[] = staffRoles.map((role) => ({
  username: `sim-${role}`,
  role,
  groupName: role,
  nickname: `Sim ${role.charAt(0).toUpperCase()}${role.slice(1)}`,
  clanTag: 'STAFF',
  steam: null,
  discord: null,
  battleNet: null,
  epic: null,
}))

export const SIMULATED_USERS: SimulatedUserSpec[] = [...attendees, ...staff]
