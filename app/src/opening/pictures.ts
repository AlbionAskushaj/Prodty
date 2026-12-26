const cache = new Map<string, Promise<HTMLImageElement>>()

/** Lets go of every picture, once the opening is over. */
export const forget = () => cache.clear()

export const url = (name: string) => `art/opening/${name}.webp`

export function picture(name: string): Promise<HTMLImageElement> {
  let found = cache.get(name)
  if (!found) {
    found = new Promise((ok, no) => {
      const image = new Image()
      image.decoding = 'async'
      image.onload = () => ok(image)
      image.onerror = () => {
        cache.delete(name)
        no(new Error(`no picture: ${name}`))
      }
      image.src = url(name)
    })
    cache.set(name, found)
  }
  return found
}
