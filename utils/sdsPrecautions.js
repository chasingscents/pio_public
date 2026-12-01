// GHS 7 Annex 3 and Safe Work Australia SDS Code (June 2023), Appendix C.
// https://unece.org/DAM/trans/danger/publi/ghs/ghs_rev07/English/06e_annex3.pdf
// Suggestions cover the liquid-mixture hazards evaluated by this app.
// Conditional precautions and supplier-specific treatment still need review.
const assignments = {
  H224: "P210 P233 P240 P241 P243 P280 P303+P361+P353 P370+P378 P403+P235 P501",
  H225: "P210 P233 P240 P241 P243 P280 P303+P361+P353 P370+P378 P403+P235 P501",
  H226: "P210 P233 P240 P241 P243 P280 P303+P361+P353 P370+P378 P403+P235 P501",
  H227: "P210 P280 P370+P378 P403+P235 P501",
  H228: "P210 P240 P241 P280 P370+P378",
  H290: "P234 P390 P406",
  H300: "P264 P270 P301+P310 P330 P405 P501",
  H301: "P264 P270 P301+P310 P330 P405 P501",
  H302: "P264 P270 P301+P312 P330 P501",
  H303: "P312",
  H304: "P301+P310 P331 P405 P501",
  H305: "P301+P310 P331 P405 P501",
  H310: "P262 P264 P270 P280 P302+P352 P310 P361+P364 P405 P501",
  H311: "P280 P302+P352 P312 P361+P364 P405 P501",
  H312: "P280 P302+P352 P312 P362+P364 P501",
  H313: "P312",
  H314: "P260 P264 P280 P301+P330+P331 P303+P361+P353 P363 P304+P340 P310 P305+P351+P338 P405 P501",
  H315: "P264 P280 P302+P352 P332+P313 P362+P364",
  H316: "P332+P313",
  H317: "P261 P272 P280 P302+P352 P333+P313 P362+P364 P501",
  H318: "P280 P305+P351+P338 P310",
  H319: "P264 P280 P305+P351+P338 P337+P313",
  H320: "P264 P305+P351+P338 P337+P313",
  H330: "P260 P271 P284 P304+P340 P310 P403+P233 P405 P501",
  H331: "P261 P271 P304+P340 P311 P403+P233 P405 P501",
  H332: "P261 P271 P304+P340 P312",
  H333: "P304+P340 P312",
  H334: "P261 P284 P304+P340 P342+P311 P501",
  H335: "P261 P271 P304+P340 P312 P403+P233 P405 P501",
  H336: "P261 P271 P304+P340 P312 P403+P233 P405 P501",
  H340: "P201 P202 P280 P308+P313 P405 P501",
  H341: "P201 P202 P280 P308+P313 P405 P501",
  H350: "P201 P202 P280 P308+P313 P405 P501",
  H351: "P201 P202 P280 P308+P313 P405 P501",
  H360: "P201 P202 P280 P308+P313 P405 P501",
  H361: "P201 P202 P280 P308+P313 P405 P501",
  H362: "P201 P202 P260 P263 P264 P270 P308+P313",
  H370: "P260 P264 P270 P308+P311 P405 P501",
  H371: "P260 P264 P270 P308+P311 P405 P501",
  H372: "P260 P264 P270 P314 P501",
  H373: "P260 P314 P501",
  H400: "P273 P391 P501", H401: "P273 P501", H402: "P273 P501",
  H410: "P273 P391 P501", H411: "P273 P391 P501", H412: "P273 P501", H413: "P273 P501",
  H420: "P502"
}

const phrases = {
  P201: "Obtain special instructions before use.",
  P202: "Do not handle until all safety precautions have been read and understood.",
  P210: "Keep away from heat, hot surfaces, sparks, open flames and other ignition sources. No smoking.",
  P233: "Keep container tightly closed.", P234: "Keep only in original packaging.",
  P240: "Ground and bond container and receiving equipment.",
  P241: "Use explosion-proof electrical, ventilating and lighting equipment.",
  P243: "Take action to prevent static discharges.",
  P262: "Do not get in eyes, on skin, or on clothing.",
  P263: "Avoid contact during pregnancy and while nursing.",
  P264: "Wash hands thoroughly after handling.",
  P270: "Do not eat, drink or smoke when using this product.",
  P271: "Use only outdoors or in a well-ventilated area.",
  P272: "Contaminated work clothing should not be allowed out of the workplace.",
  P273: "Avoid release to the environment.",
  P280: "Wear protective gloves/protective clothing/eye protection/face protection.",
  P284: "In case of inadequate ventilation wear respiratory protection.",
  "P301+P310": "IF SWALLOWED: Immediately call a POISON CENTRE/doctor.",
  "P301+P312": "IF SWALLOWED: Call a POISON CENTRE/doctor if you feel unwell.",
  "P301+P330+P331": "IF SWALLOWED: Rinse mouth. Do NOT induce vomiting.",
  "P302+P352": "IF ON SKIN: Wash with plenty of water.",
  "P303+P361+P353": "IF ON SKIN (or hair): Take off immediately all contaminated clothing. Rinse skin with water or shower.",
  "P304+P340": "IF INHALED: Remove person to fresh air and keep comfortable for breathing.",
  "P305+P351+P338": "IF IN EYES: Rinse cautiously with water for several minutes. Remove contact lenses, if present and easy to do. Continue rinsing.",
  "P308+P311": "IF exposed or concerned: Call a POISON CENTRE/doctor.",
  "P308+P313": "IF exposed or concerned: Get medical advice/attention.",
  P310: "Immediately call a POISON CENTRE/doctor.",
  P311: "Call a POISON CENTRE/doctor.", P312: "Call a POISON CENTRE/doctor if you feel unwell.",
  P314: "Get medical advice/attention if you feel unwell.",
  P330: "Rinse mouth.", P331: "Do NOT induce vomiting.",
  "P332+P313": "If skin irritation occurs: Get medical advice/attention.",
  "P333+P313": "If skin irritation or rash occurs: Get medical advice/attention.",
  "P337+P313": "If eye irritation persists: Get medical advice/attention.",
  "P342+P311": "If experiencing respiratory symptoms: Call a POISON CENTRE/doctor.",
  "P361+P364": "Take off immediately all contaminated clothing and wash it before reuse.",
  "P362+P364": "Take off contaminated clothing and wash it before reuse.",
  P363: "Wash contaminated clothing before reuse.",
  "P370+P378": "In case of fire: Use alcohol-resistant foam, dry chemical, carbon dioxide or water spray to extinguish.",
  P390: "Absorb spillage to prevent material damage.", P391: "Collect spillage.",
  "P403+P233": "Store in a well-ventilated place. Keep container tightly closed.",
  "P403+P235": "Store in a well-ventilated place. Keep cool.",
  "P403+P233+P235": "Store in a well-ventilated place. Keep container tightly closed. Keep cool.",
  P405: "Store locked up.",
  P406: "Store in a corrosion-resistant container with a resistant inner liner.",
  P501: "Dispose of contents/container through an authorised waste disposal facility in accordance with local regulations.",
  P502: "Refer to manufacturer or supplier for information on recovery or recycling."
}

export function deriveSdsPrecautions(rows = [], { form = "Liquid" } = {}) {
  const codes = [...new Set(rows.flatMap(row => String(typeof row === "string" ? row : row?.code || "")
    .split("+").map(value => value.trim()).filter(Boolean).map(value => /^\d/.test(value) ? "H" + value : value)))]
  const wanted = new Set(), reviewNotes = []
  for (const code of codes) {
    const base = /^H\d{3}[A-Za-z]*$/.test(code) ? code.slice(0, 4) : code
    const mapped = assignments[base]
    if (mapped) for (const precaution of mapped.split(" ")) wanted.add(precaution)
    else reviewNotes.push(`${code}: automatic GHS 7 precautionary statements are unavailable; enter supplier-supported statements before issue.`)
  }
  if (wanted.has("P260")) wanted.delete("P261")
  if (wanted.has("P301+P310")) wanted.delete("P301+P312")
  if (wanted.has("P310")) { wanted.delete("P311"); wanted.delete("P312") }
  else if (wanted.has("P311")) wanted.delete("P312")
  if (codes.some(code => ["H314", "H318"].includes(code))) wanted.delete("P337+P313")
  if (wanted.has("P333+P313")) wanted.delete("P332+P313")
  if (wanted.has("P301+P330+P331")) { wanted.delete("P330"); wanted.delete("P331") }
  if (wanted.has("P361+P364")) wanted.delete("P362+P364")
  if (wanted.has("P361+P364") || wanted.has("P362+P364")) wanted.delete("P363")
  if (wanted.has("P403+P233") && wanted.has("P403+P235")) {
    wanted.delete("P403+P233"); wanted.delete("P403+P235"); wanted.add("P403+P233+P235")
  }
  if (wanted.has("P403+P233") || wanted.has("P403+P233+P235")) wanted.delete("P233")
  if (codes.some(code => /^H(20|21|23|24|25|26|27|28)/.test(code)) && wanted.delete("P370+P378")) {
    reviewNotes.push("Specify compatible extinguishing media for the selected reactive/physical hazards; standard flammable-liquid media were not inferred.")
  }
  if (codes.some(code => /^H22[4-6]$/.test(code))) {
    reviewNotes.push("Confirm the conditional transfer/static/equipment precautions and extinguishing media for this product. H-codes alone do not establish whether P242 or supplier-specific treatment statements apply.")
  }
  if (codes.some(code => /^H(30[01]|31[0-47]|33[01]|370)$/.test(code))) {
    reviewNotes.push("Check the supplier SDS for any specific cleansing agent, antidote or treatment instructions (P320/P321); these cannot be inferred from H-codes alone.")
  }
  const inhalation = /liquid|solution|perfume|fragrance/i.test(String(form)) ? "vapours/mist/spray" : "dust/fume/gas/mist/vapours/spray"
  const wording = { ...phrases, P260: `Do not breathe ${inhalation}.`, P261: `Avoid breathing ${inhalation}.` }
  const statements = [...wanted].sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
    .map(code => ({ code, statement: wording[code] }))
  return { statements, text: statements.map(row => `${row.code.replaceAll("+", " + ")} - ${row.statement}`).join("\n"), reviewNotes }
}
