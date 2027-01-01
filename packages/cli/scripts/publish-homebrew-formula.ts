#!/usr/bin/env bun
import {existsSync} from 'node:fs';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const metadata = JSON.parse(await readFile(new URL('../dist/release/homebrew.json', import.meta.url), 'utf8'));

const token = process.env.HOMEBREW_TAP_GITHUB_TOKEN || process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
const tapRepository = process.env.HOMEBREW_TAP_REPOSITORY || 'beeper/homebrew-tap';
const sourceRepository = process.env.GITHUB_REPOSITORY || 'beeper/cli';
const version = process.env.PACKAGE_VERSION || metadata.version || packageJson.version;
const formulaName = process.env.HOMEBREW_FORMULA_NAME || 'cli';
const commandName = process.env.HOMEBREW_COMMAND_NAME || metadata.command || 'beeper';
const formulaClass = formulaName
  .split(/[-_]/)
  .map(part => `${part[0].toUpperCase()}${part.slice(1)}`)
  .join('');
const tag = process.env.GITHUB_REF_NAME || `v${version}`;

if (!token) {
  throw new Error('HOMEBREW_TAP_GITHUB_TOKEN, GH_TOKEN, or GITHUB_TOKEN is required to publish the Homebrew formula.');
}

const formulaContents = formula({formulaClass, sourceRepository, tag, version, metadata, commandName});
const cloneRoot = await mkdtemp(join(tmpdir(), 'beeper-cli-homebrew-'));
const tapPath = join(cloneRoot, 'tap');
const remote = `https://x-access-token:${token}@github.com/${tapRepository}.git`;

try {
  await run('git', ['clone', '--depth', '1', remote, tapPath], {cwd: cloneRoot, scrub: token});
  await run('git', ['config', 'user.name', process.env.GIT_AUTHOR_NAME || 'beeper-release-bot'], {cwd: tapPath});
  await run('git', ['config', 'user.email', process.env.GIT_AUTHOR_EMAIL || 'help@beeper.com'], {cwd: tapPath});

  const formulaDir = join(tapPath, 'Formula');
  const formulaPath = join(formulaDir, `${formulaName}.rb`);
  if (!existsSync(formulaDir)) {
    await mkdir(formulaDir, {recursive: true});
  }

  await writeFile(formulaPath, formulaContents);
  await run('git', ['add', formulaPath], {cwd: tapPath});

  const changed = await output('git', ['diff', '--cached', '--quiet'], {cwd: tapPath, allowFailure: true});
  if (changed.code === 0) {
    console.log('Homebrew formula is already current.');
  } else {
    await run('git', ['commit', '-m', `${formulaName} ${version}`], {cwd: tapPath});
    await run('git', ['push', 'origin', 'HEAD'], {cwd: tapPath, scrub: token});
  }
} finally {
  await rm(cloneRoot, {recursive: true, force: true});
}

function formula({formulaClass, sourceRepository, tag, version, metadata, commandName}) {
  function archiveFor(platform: string) {
    const archive = metadata.archives?.find(archive => archive.platform === platform);
    if (!archive?.archive || !archive.sha256) {
      throw new Error(`Missing release archive or checksum for ${platform}.`);
    }
    return archive;
  }

  const macArm64 = archiveFor('darwin-arm64');
  const macX64 = archiveFor('darwin-x64');
  const linuxArm64 = archiveFor('linux-arm64');
  const linuxX64 = archiveFor('linux-x64');

  return `class ${formulaClass} < Formula
  desc "Beeper CLI"
  homepage "https://developers.beeper.com/desktop-api/"
  license "MIT"
  version "${version}"

  on_macos do
    on_arm do
      url "https://github.com/${sourceRepository}/releases/download/${tag}/${macArm64.archive}"
      sha256 "${macArm64.sha256}"
    end

    on_intel do
      url "https://github.com/${sourceRepository}/releases/download/${tag}/${macX64.archive}"
      sha256 "${macX64.sha256}"
    end
  end

  on_linux do
    on_arm do
      url "https://github.com/${sourceRepository}/releases/download/${tag}/${linuxArm64.archive}"
      sha256 "${linuxArm64.sha256}"
    end

    on_intel do
      url "https://github.com/${sourceRepository}/releases/download/${tag}/${linuxX64.archive}"
      sha256 "${linuxX64.sha256}"
    end
  end

  def install
    bin.install "${commandName}"
  end

  test do
    assert_match version.to_s, shell_output("#{bin}/${commandName} --version")
  end
end
`;
}

async function run(command, args, options = {}) {
  const result = await output(command, args, options);
  if (result.code !== 0) {
    throw new Error(`${command} ${args.join(' ')} exited with ${result.code}`);
  }
}

async function output(command, args, options = {}) {
  const child = Bun.spawn([command, ...args], {
    cwd: options.cwd || root,
    env: process.env,
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'pipe',
  });

  const [stdout, stderr, code] = await Promise.all([
    collect(child.stdout, process.stdout, options.scrub),
    collect(child.stderr, process.stderr, options.scrub),
    child.exited,
  ]);

  return {code, stdout, stderr};
}

async function collect(stream, sink, scrub) {
  let output = '';
  const decoder = new TextDecoder();
  for await (const chunk of stream) {
    const text = typeof chunk === 'string' ? chunk : decoder.decode(chunk, {stream: true});
    output += text;
    sink.write(scrub ? text.replaceAll(scrub, '[token]') : text);
  }
  output += decoder.decode();
  return output;
}
