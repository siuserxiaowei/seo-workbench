import { parseStrictIsoDateTime } from "./strict-time.mjs";

const SUPPORTED_KEYWORDS = new Set([
  "$schema", "$id", "$defs", "$ref", "title", "description", "type",
  "required", "properties", "additionalProperties", "const", "enum",
  "pattern", "minLength", "minItems", "minProperties", "uniqueItems",
  "minimum", "maximum", "items", "propertyNames", "format", "allOf",
  "if", "then", "else", "not"
]);

function sameJson(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function typeMatches(value, type) {
  if (type === "null") return value === null;
  if (type === "array") return Array.isArray(value);
  if (type === "object") return Boolean(value && typeof value === "object" && !Array.isArray(value));
  if (type === "integer") return Number.isInteger(value);
  if (type === "number") return typeof value === "number" && Number.isFinite(value);
  return typeof value === type;
}

function strictDate(value) {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

function validFormat(value, format) {
  if (format === "date") return strictDate(value);
  if (format === "date-time") return parseStrictIsoDateTime(value) !== null;
  if (format === "uri") {
    try {
      const url = new URL(value);
      return Boolean(url.protocol && url.hostname);
    } catch {
      return false;
    }
  }
  return true;
}

function resolveRef(rootSchema, ref) {
  if (!String(ref || "").startsWith("#/")) throw new Error(`unsupported schema reference ${ref}`);
  return String(ref).slice(2).split("/").reduce((node, part) => node?.[part.replace(/~1/g, "/").replace(/~0/g, "~")], rootSchema);
}

export function assertSupportedSchema(schema, path = "schema") {
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) return;
  for (const keyword of Object.keys(schema)) {
    if (!SUPPORTED_KEYWORDS.has(keyword)) throw new Error(`${path} uses unsupported JSON Schema keyword ${keyword}`);
  }
  for (const [name, child] of Object.entries(schema.properties || {})) assertSupportedSchema(child, `${path}.properties.${name}`);
  for (const [name, child] of Object.entries(schema.$defs || {})) assertSupportedSchema(child, `${path}.$defs.${name}`);
  if (schema.items && typeof schema.items === "object") assertSupportedSchema(schema.items, `${path}.items`);
  if (schema.propertyNames && typeof schema.propertyNames === "object") assertSupportedSchema(schema.propertyNames, `${path}.propertyNames`);
  if (schema.additionalProperties && typeof schema.additionalProperties === "object") assertSupportedSchema(schema.additionalProperties, `${path}.additionalProperties`);
  (schema.allOf || []).forEach((child, index) => assertSupportedSchema(child, `${path}.allOf[${index}]`));
  for (const keyword of ["if", "then", "else", "not"]) if (schema[keyword] && typeof schema[keyword] === "object") assertSupportedSchema(schema[keyword], `${path}.${keyword}`);
}

function validateValue(value, schema, rootSchema, path, errors) {
  if (!schema || typeof schema !== "object") return;
  if (schema.$ref) {
    const target = resolveRef(rootSchema, schema.$ref);
    if (!target) {
      errors.push(`${path}: unresolved schema reference ${schema.$ref}`);
      return;
    }
    validateValue(value, target, rootSchema, path, errors);
    return;
  }
  for (const child of schema.allOf || []) validateValue(value, child, rootSchema, path, errors);
  if (schema.if) {
    const conditionErrors = [];
    validateValue(value, schema.if, rootSchema, path, conditionErrors);
    if (conditionErrors.length === 0 && schema.then) validateValue(value, schema.then, rootSchema, path, errors);
    if (conditionErrors.length > 0 && schema.else) validateValue(value, schema.else, rootSchema, path, errors);
  }
  if (schema.not) {
    const forbiddenErrors = [];
    validateValue(value, schema.not, rootSchema, path, forbiddenErrors);
    if (forbiddenErrors.length === 0) errors.push(`${path}: must not match the forbidden schema`);
  }
  if (Object.prototype.hasOwnProperty.call(schema, "const") && !sameJson(value, schema.const)) errors.push(`${path}: must equal ${JSON.stringify(schema.const)}`);
  if (Array.isArray(schema.enum) && !schema.enum.some((item) => sameJson(value, item))) errors.push(`${path}: must be one of ${schema.enum.map(JSON.stringify).join(", ")}`);
  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((type) => typeMatches(value, type))) {
      errors.push(`${path}: must have type ${types.join("|")}`);
      return;
    }
  }
  if (typeof value === "string") {
    if (Number.isInteger(schema.minLength) && value.length < schema.minLength) errors.push(`${path}: must have minLength ${schema.minLength}`);
    if (typeof schema.pattern === "string" && !new RegExp(schema.pattern).test(value)) errors.push(`${path}: must match ${schema.pattern}`);
    if (schema.format && !validFormat(value, schema.format)) errors.push(`${path}: must be a valid ${schema.format}`);
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    if (Number.isFinite(schema.minimum) && value < schema.minimum) errors.push(`${path}: must be >= ${schema.minimum}`);
    if (Number.isFinite(schema.maximum) && value > schema.maximum) errors.push(`${path}: must be <= ${schema.maximum}`);
  }
  if (Array.isArray(value)) {
    if (Number.isInteger(schema.minItems) && value.length < schema.minItems) errors.push(`${path}: must contain at least ${schema.minItems} item(s)`);
    if (schema.uniqueItems === true && new Set(value.map((item) => JSON.stringify(item))).size !== value.length) errors.push(`${path}: items must be unique`);
    if (schema.items) value.forEach((item, index) => validateValue(item, schema.items, rootSchema, `${path}[${index}]`, errors));
  }
  if (value && typeof value === "object" && !Array.isArray(value)) {
    if (Number.isInteger(schema.minProperties) && Object.keys(value).length < schema.minProperties) errors.push(`${path}: must contain at least ${schema.minProperties} properties`);
    for (const field of schema.required || []) if (!Object.prototype.hasOwnProperty.call(value, field)) errors.push(`${path}: missing required field ${field}`);
    const properties = schema.properties || {};
    for (const [field, child] of Object.entries(properties)) if (Object.prototype.hasOwnProperty.call(value, field)) validateValue(value[field], child, rootSchema, `${path}.${field}`, errors);
    const unknown = Object.keys(value).filter((field) => !Object.prototype.hasOwnProperty.call(properties, field));
    if (schema.additionalProperties === false && unknown.length) errors.push(`${path}: unsupported fields ${unknown.join(", ")}`);
    if (schema.additionalProperties && typeof schema.additionalProperties === "object") unknown.forEach((field) => validateValue(value[field], schema.additionalProperties, rootSchema, `${path}.${field}`, errors));
    if (schema.propertyNames) Object.keys(value).forEach((field) => validateValue(field, schema.propertyNames, rootSchema, `${path}{property:${field}}`, errors));
  }
}

export function validateSchemaInstance(value, schema, path = "document") {
  assertSupportedSchema(schema);
  const errors = [];
  validateValue(value, schema, schema, path, errors);
  return errors;
}
