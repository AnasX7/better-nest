import fs from 'fs-extra'

export interface DotEnvLine {
  type: 'entry' | 'comment' | 'empty'
  key?: string
  value?: string
  raw: string
}

/**
 * Parse .env file lines preserving order and comments.
 */
export function parseDotEnv(content: string): DotEnvLine[] {
  const lines = content.split('\n')
  return lines.map((line) => {
    const trimmed = line.trim()
    if (!trimmed) {
      return { type: 'empty', raw: line }
    }
    if (trimmed.startsWith('#')) {
      return { type: 'comment', raw: line }
    }

    const equalIndex = line.indexOf('=')
    if (equalIndex === -1) {
      return { type: 'comment', raw: line }
    }

    const key = line.slice(0, equalIndex).trim()
    const value = line.slice(equalIndex + 1)
    return { type: 'entry', key, value, raw: line }
  })
}

/**
 * Serialize lines back into a .env string.
 */
export function serializeDotEnv(lines: DotEnvLine[]): string {
  return lines.map((l) => l.raw).join('\n')
}

/**
 * Modify a .env file safely by setting or removing specified keys.
 */
export async function modifyDotEnvFile(
  filePath: string,
  options: {
    set?: Record<string, string>
    remove?: string[]
  },
): Promise<void> {
  if (!(await fs.pathExists(filePath))) return

  const content = await fs.readFile(filePath, 'utf8')
  const lines = parseDotEnv(content)

  const toRemove = new Set(options.remove || [])
  const toSet = { ...options.set }

  const updatedLines: DotEnvLine[] = []

  for (const line of lines) {
    if (line.type === 'entry' && line.key) {
      if (toRemove.has(line.key)) {
        // Skip this entry to remove it
        continue
      }
      if (Object.prototype.hasOwnProperty.call(toSet, line.key)) {
        // Update this entry
        const newValue = toSet[line.key]
        delete toSet[line.key]
        updatedLines.push({
          type: 'entry',
          key: line.key,
          value: newValue,
          raw: `${line.key}=${newValue}`,
        })
        continue
      }
    }
    updatedLines.push(line)
  }

  // Append any new keys that weren't found in the existing file
  for (const [key, value] of Object.entries(toSet)) {
    updatedLines.push({
      type: 'entry',
      key,
      value,
      raw: `${key}=${value}`,
    })
  }

  await fs.writeFile(filePath, serializeDotEnv(updatedLines), 'utf8')
}
