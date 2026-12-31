import gamedigData from '~~/config/gamedig/data.json'

export default function getGameName(gameName: string) {
  const foundGame = gamedigData.find((gameData) => gameData.value === gameName)
  if (!foundGame) {
    return gameName
  }
  return foundGame.text
}
