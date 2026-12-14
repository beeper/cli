#!/usr/bin/env bun
const isBinaryBootstrap = process.env.BEEPER_CLI_BINARY_BOOTSTRAP === '1'
const userCwd = isBinaryBootstrap ? process.env.BEEPER_CLI_USER_CWD : undefined

if (isBinaryBootstrap) {
  delete process.env.BUN_BE_BUN
  delete process.env.BEEPER_CLI_BINARY_BOOTSTRAP
  delete process.env.BEEPER_CLI_USER_CWD
  process.env.BEEPER_CLI_INTERNAL_HELPERS = '1'
  globalThis.__BEEPER_CLI_COMPILED__ = true
  if (userCwd) process.chdir(userCwd)
}

void (async () => {
  const [{ execute }, { renderStartupLogo }] = await Promise.all([
    import('@oclif/core'),
    import('./logo.js'),
  ])

  if (process.argv.slice(2).length === 0 && process.env.BEEPER_NO_LOGO !== '1') {
    process.stdout.write(`${renderStartupLogo()}\n\n`)
  }

  await execute({ dir: import.meta.url })
})()
