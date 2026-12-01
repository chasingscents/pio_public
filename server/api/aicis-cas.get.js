import inventoryJson from "raw:~~/assets/data/aicis.json"
import { buildAicisCasIndex } from "~~/utils/purchaseDashboard.js"

// Parse once per server instance. Raw loading avoids a huge JSON build module;
// only the compact CAS index is sent to the browser.
const casNumbers = Object.freeze([...buildAicisCasIndex(JSON.parse(inventoryJson))])

export default defineEventHandler(() => ({ casNumbers }))
