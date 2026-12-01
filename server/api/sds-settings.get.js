import { readFile } from "node:fs/promises"
import { join } from "node:path"
import rawSds from "~~/assets/data/sds.json"
import { normaliseSdsSettings, parseSdsSettingsData } from "~~/utils/sdsSettings.js"

export default defineEventHandler(async () => {
  try {
    const data = await readFile(join(process.cwd(), "assets", "data", "sds.json"), "utf8")
    return parseSdsSettingsData(JSON.parse(data))
  } catch (error) {
    if (error.code === "ENOENT") return normaliseSdsSettings(rawSds)
    throw createError({ statusCode: 500, statusMessage: "SDS settings could not be read from assets/data/sds.json" })
  }
})
