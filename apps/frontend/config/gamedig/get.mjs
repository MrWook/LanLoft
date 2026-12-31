import fs from 'node:fs'
import https from 'node:https'

const download = (url, dest, cb) => {
  const file = fs.createWriteStream(dest)
  https
    .get(url, (response) => {
      response.pipe(file)
      file.on('finish', () => {
        file.close(cb) // close() is async, call cb after close completes.
      })
    })
    .on('error', (err) => {
      // Handle errors
      fs.unlink(dest) // Delete the file async. (But we don't check the result)
      if (cb) cb(err.message)
    })
}

download(
  'https://raw.githubusercontent.com/sonicsnes/node-gamedig/master/games.txt',
  'config/gamedig/tempData.txt',
  () => {
    const games = fs.readFileSync('config/gamedig/tempData.txt', 'utf8')
    const gamesParsed = []
    games.split('\n').forEach((game) => {
      const gameData = game.split('|')
      if (gameData[0] && gameData[0] !== '# id ') {
        gamesParsed.push({
          value: gameData[0],
          text: gameData[1],
        })
      }
    })
    fs.writeFileSync(
      'config/gamedig/data.json',
      JSON.stringify(gamesParsed, null, 2),
    )
  },
)
