/**
 * Safe utility to remove an entire import statement from a module.
 * Matches: import ... from 'moduleSpecifier';?
 */
export function removeImport(source: string, moduleSpecifier: string): string {
  const escaped = moduleSpecifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const regex = new RegExp(
    `import\\s+(?:type\\s+)?(?:[\\w*\\s{},]+)\\s+from\\s+['"]${escaped}['"];?\\n?`,
    'g',
  )
  return source.replace(regex, '')
}

/**
 * Remove specific named imports from an import statement.
 * If all named imports from that module are removed, the entire import statement is removed.
 */
export function removeNamedImports(
  source: string,
  moduleSpecifier: string,
  namesToRemove: string[],
): string {
  const escaped = moduleSpecifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const regex = new RegExp(
    `import\\s*\\{([\\s\\S]*?)\\}\\s*from\\s*['"]${escaped}['"];?\\n?`,
    'g',
  )

  return source.replace(regex, (match, importsBody: string) => {
    const toRemoveSet = new Set(namesToRemove)
    const existing = importsBody
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)

    const remaining = existing.filter((item) => {
      // Handle 'type Foo' or 'Foo as Bar' or simple 'Foo'
      const baseName = item
        .replace(/^type\s+/, '')
        .split(/\s+as\s+/)[0]
        .trim()
      return !toRemoveSet.has(baseName)
    })

    if (remaining.length === 0) {
      return ''
    }

    return `import { ${remaining.join(', ')} } from '${moduleSpecifier}'\n`
  })
}

/**
 * Add named imports to an existing import from moduleSpecifier, or prepend a new import.
 */
export function addNamedImports(
  source: string,
  moduleSpecifier: string,
  namesToAdd: string[],
): string {
  const escaped = moduleSpecifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const regex = new RegExp(
    `import\\s*\\{([\\s\\S]*?)\\}\\s*from\\s*['"]${escaped}['"];?`,
  )

  if (regex.test(source)) {
    return source.replace(regex, (_match, importsBody: string) => {
      const existing = importsBody
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
      const existingNames = new Set(
        existing.map((item) =>
          item
            .replace(/^type\s+/, '')
            .split(/\s+as\s+/)[0]
            .trim(),
        ),
      )

      for (const name of namesToAdd) {
        if (!existingNames.has(name)) {
          existing.push(name)
        }
      }

      return `import { ${existing.join(', ')} } from '${moduleSpecifier}';`
    })
  }

  // Prepend new import if none exists
  return `import { ${namesToAdd.join(', ')} } from '${moduleSpecifier}'\n${source}`
}
