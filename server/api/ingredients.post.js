// server/api/ingredients.post.js
import { readFile, writeFile, mkdir, rename, stat, unlink } from "node:fs/promises"
import { dirname, join } from "node:path"
import { randomUUID } from "node:crypto"

const INGREDIENTS_PATH = join(process.cwd(), "assets", "data", "ingredients.json")
const RETRYABLE_FILE_ERRORS = new Set(["EBUSY", "EPERM", "EACCES", "ETXTBSY"])
let pendingSave = Promise.resolve()

function saveError(statusCode, code, message) {
  return createError({ statusCode, statusMessage: "Ingredient save failed", data: { code, message } })
}

async function retryFileOperation(operation) {
  for (let attempt = 0; ; attempt++) {
    try { return await operation() }
    catch (error) {
      if (!RETRYABLE_FILE_ERRORS.has(error.code) || attempt >= 5) throw error
      await new Promise(resolve => setTimeout(resolve, 50 * 2 ** attempt))
    }
  }
}

function fileError(error, operation) {
  const code = String(error?.code || "FILE_ERROR")
  const file = "assets/data/ingredients.json"
  if (code === "ENOSPC" || code === "EDQUOT") return saveError(507, code, `There is not enough disk space to save ${file}.`)
  if (["EACCES", "EPERM", "EROFS"].includes(code)) return saveError(500, code,
    `The server cannot ${operation} ${file} (${code}). Check that the file and its folder are writable and that another program is not locking them.`)
  if (["EBUSY", "ETXTBSY"].includes(code)) return saveError(503, code,
    `${file} is still locked by another program (${code}). Close the program using it, then try again.`)
  if (code === "EISDIR") return saveError(500, code, `${file} is a folder; the ingredient data must be a JSON file.`)
  return saveError(500, code, `The server could not ${operation} ${file} (${code}). Check the Nuxt terminal for details.`)
}

function norm(v) {
  return String(v ?? "").trim()
}

function matchesIngredient(existing, key, incoming) {
  // Safety data belongs to a particular stock. A shared CAS must never
  // override an explicit record ID or key during an edit or append.
  const id = norm(incoming?.id)
  if (id) return norm(existing?.id) === id

  const reference = norm(incoming?.key) || norm(key)
  if (reference && reference !== norm(incoming?.cas)) {
    return norm(existing?.key) === reference || norm(existing?.id) === reference
  }

  // Legacy records without a specific identity need both CAS and name.
  return !!norm(incoming?.cas) && norm(existing?.cas) === norm(incoming.cas) &&
    norm(existing?.name) === norm(incoming?.name)
}

async function readIngredients(mode) {
  let raw
  try {
    raw = await retryFileOperation(() => readFile(INGREDIENTS_PATH, "utf8"))
  } catch (error) {
    if (error.code === "ENOENT") {
      if (mode === "append") return []
      throw saveError(404, "INGREDIENTS_FILE_MISSING", "assets/data/ingredients.json was not found. Start Nuxt from the project folder and check that the ingredient file exists.")
    }
    console.error("[ingredients] Could not read the ingredient file.", error)
    throw fileError(error, "read")
  }
  try {
    const parsed = JSON.parse(raw.replace(/^\uFEFF/, ""))
    if (!Array.isArray(parsed)) throw new Error("Expected an ingredient array")
    return parsed
  } catch (error) {
    console.error("[ingredients] Invalid ingredient JSON.", error)
    throw saveError(500, "INVALID_INGREDIENTS_JSON", "assets/data/ingredients.json is not a valid JSON array. The save was cancelled to protect the existing data. Correct the file, then try again.")
  }
}

async function writeIngredients(ingredients) {
  const folder = dirname(INGREDIENTS_PATH)
  const temporaryPath = join(folder, `.ingredients-${randomUUID()}.tmp`)
  try {
    await retryFileOperation(() => mkdir(folder, { recursive: true }))
    const previous = await retryFileOperation(() => stat(INGREDIENTS_PATH)).catch(error => {
      if (error.code === "ENOENT") return null
      throw error
    })
    const raw = JSON.stringify(ingredients, null, 2) + "\n"
    // Write the complete new file before replacing the live catalogue. A failed
    // write or locked-file replacement must leave the current data untouched.
    await retryFileOperation(() => writeFile(temporaryPath, raw, { encoding: "utf8", mode: previous ? previous.mode & 0o777 : 0o600 }))
    await retryFileOperation(() => rename(temporaryPath, INGREDIENTS_PATH))
  } catch (error) {
    console.error("[ingredients] Could not write the ingredient file.", error)
    throw fileError(error, "save")
  } finally {
    await unlink(temporaryPath).catch(() => {})
  }
}

async function saveIngredient(body) {
  const mode = body?.mode || "append"
  const key = body?.key
  const ingredient = body?.ingredient

  if (!["append", "update"].includes(mode)) throw saveError(400, "INVALID_MODE", "The ingredient save mode must be append or update.")
  if (!ingredient || typeof ingredient !== "object" || Array.isArray(ingredient)) {
    throw createError({
      statusCode: 400,
      statusMessage: "Missing ingredient object"
    })
  }

  const ingredients = await readIngredients(mode)
  const matches = ingredients.map((existing, index) => matchesIngredient(existing, key, ingredient) ? index : -1)
    .filter(index => index >= 0)
  if (matches.length > 1) {
    throw createError({ statusCode: 409, statusMessage: "More than one ingredient matches. Use the ingredient's unique ID or key." })
  }
  const idx = matches[0] ?? -1

  const saved = idx === -1 ? ingredient : { ...ingredients[idx], ...ingredient }
  if (idx === -1) ingredients.push(saved)
  else ingredients[idx] = saved

  await writeIngredients(ingredients)

  return {
    ok: true,
    count: ingredients.length,
    mode,
    key: saved.key ?? saved.id ?? saved.cas ?? key ?? null,
    ingredient: saved
  }
}

export default defineEventHandler(async event => {
  const body = await readBody(event)
  // Each save must read the result of the preceding save before applying its
  // change. Concurrent requests must not replace one another's edits.
  const result = pendingSave.then(() => saveIngredient(body))
  pendingSave = result.then(() => undefined, () => undefined)
  return result
})
