const path = require('path')
const fs = require('fs')
const nodeExternals = require('webpack-node-externals')

module.exports = function (options) {
  const builtinHandler = options.externals?.[1]
  const alias = { ...options.resolve?.alias }
  const packagesDir = path.resolve(__dirname, '../../packages')

  // Automatically discover and alias all workspace packages from packages/*
  if (fs.existsSync(packagesDir)) {
    for (const entry of fs.readdirSync(packagesDir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        const pkgJsonPath = path.join(packagesDir, entry.name, 'package.json')
        if (fs.existsSync(pkgJsonPath)) {
          const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'))
          if (pkg.name && pkg.exports) {
            for (const [sub, target] of Object.entries(pkg.exports)) {
              if (typeof target === 'string' && !target.includes('*')) {
                const key = sub === '.' ? pkg.name : `${pkg.name}/${sub.replace(/^\.\//, '')}`
                const fullTargetPath = path.resolve(packagesDir, entry.name, target)
                if (fs.existsSync(fullTargetPath)) {
                  alias[key] = fullTargetPath
                }
              }
            }
          } else if (pkg.name && pkg.main) {
            const fullMain = path.resolve(packagesDir, entry.name, pkg.main)
            if (fs.existsSync(fullMain)) {
              alias[pkg.name] = fullMain
            }
          }
        }
      }
    }
  }

  return {
    ...options,
    resolve: {
      ...options.resolve,
      alias,
    },
    externals: [
      nodeExternals({
        importType: 'module',
        allowlist: [/^@repo/],
      }),
      ...(builtinHandler ? [builtinHandler] : []),
    ],
  }
}
