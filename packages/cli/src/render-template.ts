import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import Handlebars from 'handlebars'

export async function render(
  source: string,
  dest: string,
  context: Record<string, string | boolean>,
) {
  await mkdir(dest, { recursive: true })
  for (const entry of await readdir(source, { withFileTypes: true })) {
    const input = path.join(source, entry.name)
    const output = path.join(
      dest,
      entry.name
        .replace(/\.hbs$/, '')
        .replace(/^env\.example$/, '.env.example')
        .replace(/^dockerignore$/, '.dockerignore'),
    )
    if (entry.isDirectory()) await render(input, output, context)
    else if (entry.name.endsWith('.hbs')) {
      const template = Handlebars.compile(await readFile(input, 'utf8'), {
        noEscape: true,
        strict: true,
      })
      await writeFile(output, template(context))
    } else await copyFile(input, output)
  }
}
