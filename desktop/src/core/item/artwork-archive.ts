import { zipSync } from "fflate"
import { encodeIndices, parsePalette, readArchive, readIndices, writePalette } from "../rom/artwork-archive.js"
import { itemIconSize, packArtwork, unpackArtwork } from "./icon.js"

export function importArtworkArchive(bytes: Uint8Array): string {
  const files = readArchive(bytes, ["icon.png", "icon.pal"])
  return packArtwork(readIndices(files["icon.png"], itemIconSize), parsePalette(files["icon.pal"]))
}

export function exportArtworkArchive(artwork: string): Uint8Array {
  const image = unpackArtwork(artwork)
  return zipSync({ "icon.png": encodeIndices(itemIconSize, image), "icon.pal": writePalette(image.palette) })
}
