// The box art of a game known to eti, as shown on the playing and game information pages
export default function getGameImage(imageUrl: string, etiId: string) {
  return `${imageUrl}/eti/${etiId}.webp`
}
