// Format displayed ingredient names without changing stored records or IDs.
export function formatIngredientName(value) {
  const name = String(value ?? "").trim().toLowerCase()
  return name.replace(/\p{L}[\p{L}\p{M}\p{N}'’]*/gu,
    word => word.replace(/^\p{L}/u, letter => letter.toUpperCase()))
}
