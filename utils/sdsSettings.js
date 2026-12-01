const field = (key, label, multiline = false) => ({ key, label, multiline })

export const SDS_FIELD_GROUPS = [
  { key: "supplier", title: "Supplier and emergency contact", description: "Details of the Australian manufacturer/importer or responsible supplier. List only emergency services you are authorised to name.", fields: [
    field("supplierName", "Supplier name"), field("supplierAddress", "Full street address", true),
    field("supplierCountry", "Country"), field("supplierContact", "Contact / department"),
    field("supplierTelephone", "Business telephone"), field("supplierEmail", "Email"),
    field("supplierWebsite", "Website"), field("emergencyNumbers", "Emergency telephone number(s)", true),
    field("emergencyHours", "Emergency service hours / availability")
  ] },
  { key: "document", title: "Document and use defaults", fields: [
    field("productForm", "Default product form"), field("identifiedUses", "Identified uses", true),
    field("usesAdvisedAgainst", "Uses advised against", true), field("sdsVersion", "SDS version"),
    field("preparedBy", "Prepared / reviewed by")
  ] },
  { key: "transport", title: "Common transport defaults", description: "These values are copied to each transport mode unless a mode-specific override is entered. Transport classification is not inferred from GHS codes.", fields: [
    field("unNumber", "Default UN number"), field("properShippingName", "Proper shipping name"),
    field("transportClass", "Transport hazard class"), field("subsidiaryRisk", "Subsidiary risk"),
    field("packingGroup", "Packing group"), field("environmentalHazards", "Environmental hazards"),
    field("transportPrecautions", "Special transport precautions", true)
  ] },
  ...[ ["road", "Road / rail (ADG)"], ["sea", "Sea (IMDG)"], ["air", "Air (ICAO / IATA)"] ].map(([key, title]) => ({
    key, title: key === "road" ? "Road / rail (ADR / RID)" : title,
    description: key === "sea" ? "Automatic marine pollutant status uses the complete formula, not just the ingredients disclosed in Section 3." : "",
    fields: [field(key + "UnNumber", "UN number override"), field(key + "ProperShippingName", "Proper shipping name override"),
      field(key + "Class", "Class override"), field(key + "PackingGroup", "Packing group override"),
      ...(key === "road" ? [field("roadRegime", "Road / rail regulations"), field("roadClassificationCode", "Classification code"), field("roadTunnelRestriction", "Tunnel restriction code"), field("roadLimitedQuantity", "Limited quantity (LQ)"), field("roadExceptedQuantity", "Excepted quantity (EQ)")] : []),
      ...(key === "sea" ? [{ ...field("marinePollutant", "Marine pollutant status"), options: ["Automatic", "Yes", "No", "Not determined"] }, field("emsSchedule", "EmS schedule"), field("bulkTransport", "Bulk transport information", true)] : []),
      ...(key === "air" ? [field("airPassengerInstructions", "Passenger aircraft packing instruction / limit"), field("airCargoInstructions", "Cargo aircraft packing instruction / limit")] : []),
      field(key + "Notes", "Mode-specific notes", true)]
  })),
  { key: "physical", title: "Physical and chemical property defaults", description: "Enter measured or supplier-supported values with units. Check these again for each product; ingredient values cannot establish mixture properties.", fields: [
    field("appearance", "Appearance / colour"), field("odour", "Odour"), field("odourThreshold", "Odour threshold"),
    field("meltingPoint", "Melting / freezing point"), field("boilingPoint", "Boiling point / range"),
    field("flashPoint", "Flash point and test method"), field("flammability", "Flammability"),
    field("explosiveLimits", "Lower / upper explosion limits"), field("autoIgnition", "Auto-ignition temperature"),
    field("decompositionTemperature", "Decomposition temperature"), field("ph", "pH"),
    field("viscosity", "Kinematic viscosity"), field("solubility", "Solubility"),
    field("partitionCoefficient", "Partition coefficient (n-octanol / water)"), field("vapourPressure", "Vapour pressure"),
    field("density", "Density / relative density"), field("vapourDensity", "Relative vapour density"),
    field("particleCharacteristics", "Particle characteristics / applicability")
  ] },
  { key: "overrides", title: "Section 4 - 16 (optional)", description: "Optional product-supported text replaces the generated narrative. Sections 9 and 14 keep their tables; Section 16 appends your additional information.", fields: [
    ...[[4, "First aid measures"], [5, "Firefighting measures"], [6, "Accidental release measures"], [7, "Handling and storage"],
      [8, "Exposure controls / personal protection"], [9, "Additional physical property information"], [10, "Stability and reactivity"],
      [11, "Toxicological information"], [12, "Ecological information"], [13, "Disposal considerations"],
      [14, "Additional transport information"], [15, "Regulatory information"], [16, "Additional information"]]
      .map(([number, title]) => field("section" + number, "Section " + number + " - " + title, true))
  ] }
]

export function normaliseSdsSettings(input = {}) {
  const defaults = {
    identifiedUses: "Fine fragrance for personal use.",
    usesAdvisedAgainst: "Any use other than personal perfuming. Not for ingestion. Not for use in food or beverages.",
    productForm: "Liquid", sdsVersion: "1.0", unNumber: "UN 1266",
    properShippingName: "PERFUMERY PRODUCTS (with flammable solvents)", transportClass: "3", packingGroup: "III",
    roadProperShippingName: "PERFUMERY PRODUCTS", seaProperShippingName: "PERFUMERY PRODUCTS", airProperShippingName: "PERFUMERY PRODUCTS",
    roadRegime: "ADR/RID", roadClassificationCode: "F1", roadTunnelRestriction: "(E)", roadLimitedQuantity: "5 L", roadExceptedQuantity: "E1",
    marinePollutant: "Automatic"
  }
  const data = input && typeof input === "object" && !Array.isArray(input) ? input : {}
  return Object.fromEntries(SDS_FIELD_GROUPS.flatMap(group => group.fields).map(({ key }) => [key,
    data[key] == null || data[key] === "" ? defaults[key] || "" : typeof data[key] === "string" || typeof data[key] === "number" ? String(data[key]) : ""
  ]))
}

export function parseSdsSettingsData(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("SDS JSON must contain a settings object.")
  const fields = SDS_FIELD_GROUPS.flatMap(group => group.fields)
  if (!fields.some(({ key }) => Object.hasOwn(input, key))) throw new Error("No recognised SDS settings fields were found.")
  for (const { key, label, options } of fields) {
    if (!Object.hasOwn(input, key) || input[key] == null || input[key] === "") continue
    if (!["string", "number"].includes(typeof input[key])) throw new Error(label + " must be text or a number.")
    if (options && !options.includes(String(input[key]))) throw new Error(label + " has an invalid option.")
  }
  return normaliseSdsSettings(input)
}
