// server/api/accords.delete.js
import { readFile, writeFile, mkdir } from "node:fs/promises"
import { dirname, join } from "node:path"

const ACCORDS_PATH = join(process.cwd(), "assets", "data", "accords.json")

function norm(v) {
  return String(v ?? "").trim()
}

function accordIdentity(a) {
  return norm(a?.id || a?.key || a?.name)
}

function matchesAccord(existing, key, body) {
  const k = norm(key || body?.id || body?.key)
  if (k) {
    if (norm(existing?.id) === k) return true
    if (norm(existing?.key) === k) return true
    if (norm(existing?.name) === k) return true
  }

  const incomingId = accordIdentity(body?.accord || body)
  if (incomingId) {
    if (norm(existing?.id) === incomingId) return true
    if (norm(existing?.key) === incomingId) return true
    if (norm(existing?.name) === incomingId) return true
  }

  return false
}

async function readAccords() {
  try {
    const raw = await readFile(ACCORDS_PATH, "utf8")
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

async function writeAccords(accords) {
  await mkdir(dirname(ACCORDS_PATH), { recursive: true })
  await writeFile(ACCORDS_PATH, JSON.stringify(accords, null, 2) + "\n", "utf8")
}

export default defineEventHandler(async (event) => {
  const body = await readBody(event).catch(() => ({}))
  const key = body?.key || body?.id || body?.name

  if (!norm(key) && !body?.accord) {
    throw createError({ statusCode: 400, statusMessage: "Accord key is required" })
  }

  const accords = await readAccords()
  const before = accords.length
  const next = accords.filter((a) => !matchesAccord(a, key, body))

  if (next.length !== before) {
    await writeAccords(next)
  }

  return {
    ok: true,
    deleted: before - next.length,
    count: next.length
  }
})
