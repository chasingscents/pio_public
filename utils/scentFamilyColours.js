/** Shared palette for the count and time charts. */
const familyColours = Object.freeze({
  aldehydic: "#A7BAC9", amber: "#D79B36", animalic: "#9C7461",
  aquatic: "#54B7CE", balsamic: "#A46F4B", camphorous: "#77AAA4",
  citrus: "#E7C34A", floral: "#EDB0C7", fresh: "#8EC3CF",
  fruity: "#E38862", gourmand: "#C59A74", green: "#73A657",
  herbal: "#8A9F65", leather: "#725146", minty: "#83CABB",
  musk: "#B9A6D0", ozonic: "#A1C7D1", powdery: "#CBB9CB",
  resinous: "#B48858", smoky: "#747883", spicy: "#C57046",
  tea: "#2E6344", woody: "#91633F", uncategorised: "#9A9A9A", other: "#8B9097"
})

export const earthyColours = Object.freeze(["#806A54", "#8C8C84"])
const keyOf = family => String(family ?? "").trim().toLowerCase()

function solidFill(key) {
  if (Object.hasOwn(familyColours, key)) return familyColours[key]
  let hash = 0
  for (const character of key) hash = (Math.imul(hash, 31) + character.charCodeAt(0)) | 0
  return `hsl(${((hash % 360) + 360) % 360}, 38%, 60%)`
}

export function scentFamilyFill(family, earthyGradientId) {
  const key = keyOf(family)
  if (key === "modifier") return "none"
  if (key === "earthy") return `url(#${earthyGradientId})`
  return solidFill(key)
}

export function scentFamilyCssFill(family) {
  const key = keyOf(family)
  if (key === "modifier") return "transparent"
  if (key === "earthy") return `linear-gradient(90deg, ${earthyColours.join(', ')})`
  return solidFill(key)
}
