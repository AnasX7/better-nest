import fs from 'fs-extra'

export interface PackageJson {
  name: string
  version: string
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  scripts?: Record<string, string>
  [key: string]: any
}

/**
 * Read, update, and write back a package.json file safely.
 */
export async function updatePackageJson(
  pkgPath: string,
  updater: (pkg: PackageJson) => void | Promise<void>,
): Promise<void> {
  if (!(await fs.pathExists(pkgPath))) return

  const pkg: PackageJson = await fs.readJson(pkgPath)
  await updater(pkg)
  await fs.writeJson(pkgPath, pkg, { spaces: 2 })
}

/**
 * Add or update dependencies in package.json.
 */
export async function addDependencies(
  pkgPath: string,
  dependencies: Record<string, string>,
  isDev = false,
): Promise<void> {
  await updatePackageJson(pkgPath, (pkg) => {
    const field = isDev ? 'devDependencies' : 'dependencies'
    pkg[field] = pkg[field] || {}
    Object.assign(pkg[field], dependencies)
  })
}

/**
 * Remove dependencies from package.json.
 */
export async function removeDependencies(
  pkgPath: string,
  dependencies: string[],
): Promise<void> {
  await updatePackageJson(pkgPath, (pkg) => {
    for (const dep of dependencies) {
      if (pkg.dependencies) delete pkg.dependencies[dep]
      if (pkg.devDependencies) delete pkg.devDependencies[dep]
    }
  })
}
