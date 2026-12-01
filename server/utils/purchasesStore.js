import { readFile, writeFile, mkdir, rename, unlink, stat } from "node:fs/promises"
import { dirname, join } from "node:path"
import { randomUUID } from "node:crypto"
import seedSuppliers from "~~/assets/data/suppliers.json"

const queues = new Map()
const retryable = new Set(["EBUSY", "EPERM", "EACCES", "ETXTBSY"])
const filePath = name => join(process.cwd(), "assets", "data", `${name}.json`)

export function purchaseApiError(statusCode, message, code = "PURCHASES_ERROR") {
  return createError({ statusCode, statusMessage: "Purchase data could not be saved", data: { code, message } })
}
async function retry(operation) {
  for (let attempt = 0; ; attempt++) {
    try { return await operation() }
    catch (error) {
      if (!retryable.has(error.code) || attempt >= 4) throw error
      await new Promise(resolve => setTimeout(resolve, 40 * 2 ** attempt))
    }
  }
}
export async function readPurchaseData(name) {
  if (!["suppliers", "purchases"].includes(name)) throw purchaseApiError(400, "Unsupported data file.")
  try {
    const value = JSON.parse((await retry(() => readFile(filePath(name), "utf8"))).replace(/^\uFEFF/, ""))
    if (!Array.isArray(value) || value.some(record => !record || typeof record !== "object" || Array.isArray(record))) throw new Error("Expected a JSON array of records")
    return value
  } catch (error) {
    if (error.code === "ENOENT") return name === "suppliers" ? JSON.parse(JSON.stringify(seedSuppliers)) : []
    throw purchaseApiError(500, `Could not read assets/data/${name}.json. Check that it is a readable JSON array.`, error.code || "INVALID_JSON")
  }
}
async function writePurchaseData(name, data) {
  const path = filePath(name)
  const temp = join(dirname(path), `.${name}-${randomUUID()}.tmp`)
  try {
    await retry(() => mkdir(dirname(path), { recursive: true }))
    const previous = await stat(path).catch(error => {
      if (error.code === "ENOENT") return null
      throw error
    })
    await retry(() => writeFile(temp, JSON.stringify(data, null, 2) + "\n", { encoding: "utf8", mode: previous ? previous.mode & 0o777 : 0o600 }))
    await retry(() => rename(temp, path))
  } catch (error) {
    throw purchaseApiError(500, `Could not write assets/data/${name}.json (${error.code || "FILE_ERROR"}). Your existing file has been retained.`, error.code || "FILE_ERROR")
  } finally {
    await unlink(temp).catch(() => {})
  }
}
export function updatePurchaseData(name, update) {
  const queued = (queues.get(name) || Promise.resolve()).then(async () => {
    const current = await readPurchaseData(name)
    const result = await update(current)
    await writePurchaseData(name, current)
    return result
  })
  queues.set(name, queued.then(() => undefined, () => undefined))
  return queued
}
