import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'bun:test'

const cliRoot = fileURLToPath(new URL('..', import.meta.url))

const chat = (id: string, extra: Record<string, unknown> = {}) => ({ id, accountID: 'acct', title: id, type: 'single', unreadCount: 0, ...extra })

// Two pages, so a filter has to keep paging to find its matches.
const pages = [
  [chat('!plain1:beeper.local'), chat('!member:beeper.local', { mergedIntoChatID: '!merged:beeper.com' })],
  [chat('!merged:beeper.com', { merge: { chatIDs: ['!member:beeper.local', '!other:beeper.local'] } }), chat('!plain2:beeper.local', { isPinned: true })],
]

async function ids(command: 'list' | 'search', ...args: string[]): Promise<{ ids: string[]; cursors: Array<string | null> }> {
  const cursors: Array<string | null> = []
  const server = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    fetch(request) {
      const url = new URL(request.url)
      if (url.pathname !== (command === 'list' ? '/v1/chats' : '/v1/chats/search')) return Response.json({ message: 'not found' }, { status: 404 })
      const cursor = url.searchParams.get('cursor')
      cursors.push(cursor)
      return Response.json(cursor ? { items: pages[1], hasMore: false } : { items: pages[0], hasMore: true, oldestCursor: 'page-2' })
    },
  })
  try {
    const child = Bun.spawn([process.execPath, './bin/dev.js', 'chats', command, ...(command === 'search' ? ['chat'] : []), ...args, '--base-url', server.url.origin, '--json'], {
      cwd: cliRoot,
      env: { ...process.env, BEEPER_ACCESS_TOKEN: 'test-token', BEEPER_CLI_CONFIG_DIR: '/tmp/beeper-cli-bun-test', BEEPER_NO_LOGO: '1' },
      stdout: 'pipe',
      stderr: 'pipe',
    })
    const [code, stdout, stderr] = await Promise.all([child.exited, new Response(child.stdout).text(), new Response(child.stderr).text()])
    if (code !== 0) throw new Error(stderr)
    return { ids: (JSON.parse(stdout).data as Array<{ id: string }>).map(item => item.id), cursors }
  } finally {
    server.stop(true)
  }
}

describe.each(['list', 'search'] as const)('chats %s merged filter', command => {
  it('returns every chat without the flag', async () => {
    expect((await ids(command)).ids).toEqual(['!plain1:beeper.local', '!member:beeper.local', '!merged:beeper.com', '!plain2:beeper.local'])
  }, 20_000)

  it('--merged keeps only merged chats, paging until it finds them', async () => {
    const result = await ids(command, '--merged')
    expect(result.ids).toEqual(['!merged:beeper.com'])
    expect(result.cursors).toEqual([null, 'page-2'])
  }, 20_000)

  it('--no-merged drops merged chats and their members', async () => {
    expect((await ids(command, '--no-merged')).ids).toEqual(['!plain1:beeper.local', '!plain2:beeper.local'])
  }, 20_000)

  it('applies --limit after the filter', async () => {
    const result = await ids(command, '--no-merged', '--limit', '1')
    expect(result.ids).toEqual(['!plain1:beeper.local'])
    expect(result.cursors).toEqual([null])
  }, 20_000)
})

describe('chats list merged filter', () => {
  it('composes with the other state filters', async () => {
    expect((await ids('list', '--no-merged', '--pinned')).ids).toEqual(['!plain2:beeper.local'])
  }, 20_000)
})
