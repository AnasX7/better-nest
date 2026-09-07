/**
 * Naming and case conversion utilities for code generation
 */

export function toKebabCase(str: string): string {
  return str
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .replace(/[\s_]+/g, '-')
    .toLowerCase()
}

export function toCamelCase(str: string): string {
  const kebab = toKebabCase(str)
  return kebab.replace(/-([a-z0-9])/g, (_, char) => char.toUpperCase())
}

export function toPascalCase(str: string): string {
  const camel = toCamelCase(str)
  return camel.charAt(0).toUpperCase() + camel.slice(1)
}

export function pluralize(str: string): string {
  if (
    str.endsWith('s') ||
    str.endsWith('sh') ||
    str.endsWith('ch') ||
    str.endsWith('x') ||
    str.endsWith('z')
  ) {
    return `${str}es`
  }
  if (str.endsWith('y') && !/[aeiou]y$/i.test(str)) {
    return `${str.slice(0, -1)}ies`
  }
  return `${str}s`
}

export function singularize(str: string): string {
  if (str.endsWith('ies')) {
    return `${str.slice(0, -3)}y`
  }
  if (
    str.endsWith('es') &&
    (str.endsWith('ses') ||
      str.endsWith('shes') ||
      str.endsWith('ches') ||
      str.endsWith('xes') ||
      str.endsWith('zes'))
  ) {
    return str.slice(0, -2)
  }
  if (str.endsWith('s') && !str.endsWith('ss')) {
    return str.slice(0, -1)
  }
  return str
}

export interface ResourceNames {
  singularKebab: string
  pluralKebab: string
  singularPascal: string
  pluralPascal: string
  singularCamel: string
  pluralCamel: string
}

export function normalizeResourceNames(rawInput: string): ResourceNames {
  const cleanInput = toKebabCase(rawInput.trim())
  const singular = singularize(cleanInput)
  const plural = pluralize(singular)

  return {
    singularKebab: singular,
    pluralKebab: plural,
    singularPascal: toPascalCase(singular),
    pluralPascal: toPascalCase(plural),
    singularCamel: toCamelCase(singular),
    pluralCamel: toCamelCase(plural),
  }
}
