#!/usr/bin/env bun
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
const outDir = join(root, 'dist', 'bin')
const entrypoint = join(root, 'bin', 'binary-bootstrap.js')
const payloadArchive = join(root, 'dist', 'binary-payload.tar.gz')
const targets = (process.env.BEEPER_BINARY_TARGETS || [
  'bun-darwin-arm64',
  'bun-darwin-x64',
  'bun-linux-arm64',
  'bun-linux-x64',
].join(',')).split(',').map(target => target.trim()).filter(Boolean)

await mkdir(outDir, { recursive: true })
await buildPayload()

const artifacts = []
for (const target of targets) {
  const platform = target.replace(/^bun-/, '')
  const outfile = join(outDir, platform.startsWith('windows-') ? `beeper-${platform}.exe` : `beeper-${platform}`)
  const result = await Bun.build({
    entrypoints: [entrypoint],
    compile: {
      outfile,
      target,
      autoloadDotenv: false,
      autoloadBunfig: false,
      autoloadTsconfig: false,
      autoloadPackageJson: false,
    },
    minify: true,
    sourcemap: 'linked',
    bytecode: true,
  })

  if (!result.success) {
    for (const log of result.logs) console.error(log)
    throw new Error(`Failed to build ${target}`)
  }

  const sha256 = await hashFile(outfile)
  artifacts.push({ file: basename(outfile), path: outfile, platform, sha256, target })
  console.log(`${outfile}`)
  console.log(`sha256 ${sha256}`)
}

await writeFile(
  join(outDir, 'binaries.json'),
  `${JSON.stringify({ command: 'beeper', package: pkg.name, version: pkg.version, artifacts }, null, 2)}\n`,
)

async function hashFile(path) {
  const hash = createHash('sha256')
  hash.update(await readFile(path))
  return hash.digest('hex')
}

async function buildPayload() {
  const repoRoot = join(root, '..', '..')
  const workDir = await mkdtemp(join(tmpdir(), 'beeper-cli-payload-'))
  try {
    const installDir = join(workDir, 'workspace')
    const payloadDir = join(workDir, 'payload')
    await mkdir(installDir, { recursive: true })
    await cp(join(repoRoot, 'package.json'), join(installDir, 'package.json'))
    await cp(join(repoRoot, 'bun.lock'), join(installDir, 'bun.lock'))
    const workspacePackages = new Set()
    const packagesDir = join(repoRoot, 'packages')
    for (const entry of await readdir(packagesDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const pkgPath = join(packagesDir, entry.name, 'package.json')
      if (!existsSync(pkgPath)) continue
      const workspacePkg = JSON.parse(await readFile(pkgPath, 'utf8'))
      if (workspacePkg.name) workspacePackages.add(join(installDir, 'node_modules', workspacePkg.name))
      await mkdir(join(installDir, 'packages', entry.name), { recursive: true })
      await cp(pkgPath, join(installDir, 'packages', entry.name, 'package.json'))
    }
    await run('bun', ['install', '--production', '--frozen-lockfile', '--linker=hoisted'], { cwd: installDir })

    await mkdir(payloadDir, { recursive: true })
    await cp(join(root, 'package.json'), join(payloadDir, 'package.json'))
    await cp(join(root, 'bin'), join(payloadDir, 'bin'), { recursive: true })
    await cp(join(root, 'dist'), join(payloadDir, 'dist'), {
      recursive: true,
      filter: source => !source.includes('/dist/bin/') && source !== payloadArchive,
    })
    await cp(join(installDir, 'node_modules'), join(payloadDir, 'node_modules'), {
      recursive: true,
      verbatimSymlinks: true,
      filter: source => !workspacePackages.has(source),
    })
    await writeFile(join(payloadDir, 'bunfig.toml'), 'env = false\n\n[install]\nauto = "disable"\n')
    await writeFile(join(payloadDir, 'tsconfig.json'), '{}\n')
    await rm(payloadArchive, { force: true })
    await run('tar', ['-czf', payloadArchive, '-C', payloadDir, '.'], { cwd: root })
  } finally {
    await rm(workDir, { recursive: true, force: true })
  }
}

async function run(command, args, options = {}) {
  const child = Bun.spawn([command, ...args], {
    cwd: options.cwd || root,
    env: process.env,
    stdin: 'inherit',
    stdout: 'inherit',
    stderr: 'inherit',
  })
  const code = await child.exited
  if (code !== 0) throw new Error(`${command} ${args.join(' ')} exited with ${code}`)
}
