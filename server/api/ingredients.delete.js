// server/api/ingredients.delete.js
import { readFile, writeFile, mkdir } from "node:fs/promises"
import { dirname, join } from "node:path"

const INGREDIENTS_PATH = join(process.cwd(), "assets", "data", "ingredients.json")

function norm(v) {
  return String(v ?? "").trim()
}

function casArray(v) {
  if (Array.isArray(v)) return v.map(norm).filter(Boolean)
  const s = norm(v)
  return s ? [s] : []
}

function keysFromIngredient(x) {
  const out = []
  for (const v of [x?.key, x?.id, x?.name]) {
    const s = norm(v)
    if (s && !out.includes(s)) out.push(s)
  }
  for (const cas of casArray(x?.cas)) {
    if (cas && !out.includes(cas)) out.push(cas)
  }
  return out
}

function matchesIngredient(existing, keys) {
  if (!keys.length) return false
  const existingKeys = keysFromIngredient(existing)
  return existingKeys.some(k => keys.includes(k))
}

async function readIngredients() {
  try {
    const raw = await readFile(INGREDIENTS_PATH, "utf8")
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

async function writeIngredients(ingredients) {
  await mkdir(dirname(INGREDIENTS_PATH), { recursive: true })
  await writeFile(INGREDIENTS_PATH, JSON.stringify(ingredients, null, 2) + "\n", "utf8")
}

export default defineEventHandler(async (event) => {
  const body = await readBody(event).catch(() => ({}))
  const query = getQuery(event)

  const keys = [
    query?.key, query?.id, query?.cas, query?.name,
    body?.key, body?.id, body?.cas, body?.name,
    ...(body?.ingredient ? keysFromIngredient(body.ingredient) : [])
  ]
    .flatMap(v => casArray(v))
    .map(norm)
    .filter(Boolean)

  if (!keys.length) {
    throw createError({ statusCode: 400, statusMessage: "Ingredient key is required" })
  }

  const ingredients = await readIngredients()
  const before = ingredients.length
  const next = ingredients.filter(item => !matchesIngredient(item, keys))

  await writeIngredients(next)

  return { ok: true, deleted: before - next.length, count: next.length }
})
