import explodingBomb from "@/assets/img/GHS-pictogram-explos.svg?raw"
import flame from "@/assets/img/GHS-pictogram-flamme.svg?raw"
import oxidiser from "@/assets/img/GHS-pictogram-rondflam.svg?raw"
import gasCylinder from "@/assets/img/GHS-pictogram-bottle.svg?raw"
import corrosion from "@/assets/img/GHS-pictogram-acid.svg?raw"
import skull from "@/assets/img/GHS-pictogram-skull.svg?raw"
import exclamation from "@/assets/img/GHS-pictogram-exclam.svg?raw"
import healthHazard from "@/assets/img/GHS-pictogram-silhouette.svg?raw"
import environment from "@/assets/img/GHS-pictogram-pollu.svg?raw"

const pictograms = { GHS01: explodingBomb, GHS02: flame, GHS03: oxidiser, GHS04: gasCylinder,
  GHS05: corrosion, GHS06: skull, GHS07: exclamation, GHS08: healthHazard, GHS09: environment }
const dataUris = new Map()

/** Embed the supplied SVG so downloaded SDS drafts need no external image files. */
export function ghsPictogramDataUri(value) {
  const code = String(value ?? "").match(/\bGHS0[1-9]\b/i)?.[0].toUpperCase()
  if (!code || !pictograms[code]) return ""
  if (!dataUris.has(code)) dataUris.set(code, "data:image/svg+xml;charset=utf-8," + encodeURIComponent(pictograms[code]))
  return dataUris.get(code)
}
