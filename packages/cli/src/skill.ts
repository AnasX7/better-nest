import { constants } from 'node:fs'
import { copyFile, mkdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { Command } from 'commander'

export async function skill(args: string[], homeDirectory = homedir()) {
  const cli = new Command('bn skill')
  cli
    .command('install')
    .argument('<client>', 'codex')
    .description('Install Better Nest in the Codex skill picker')
    .option('--force', 'Replace an existing Better Nest skill')
    .action(async (client: string, options: { force?: boolean }) => {
      if (client !== 'codex') throw new Error('Use bn skill install codex.')
      const source = path.resolve(__dirname, '../agent/SKILL.md')
      const directory = path.join(
        homeDirectory,
        '.agents',
        'skills',
        'better-nest',
      )
      const target = path.join(directory, 'SKILL.md')
      await mkdir(directory, { recursive: true })
      try {
        await copyFile(
          source,
          target,
          options.force ? 0 : constants.COPYFILE_EXCL,
        )
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
        if (!(await readFile(target)).equals(await readFile(source)))
          throw new Error(
            'A different skill exists at ' +
              target +
              '. Use --force to replace it.',
          )
      }
      console.log(
        'Installed ' + target + '\nOpen a Codex chat and select /better-nest.',
      )
    })
  await cli.parseAsync(args, { from: 'user' })
}
