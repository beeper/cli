const ESCAPE_SEQUENCES = new RegExp(
  [
    '\\x1b\\][^\\x07\\x1b\\x9c]*(?:\\x07|\\x1b\\\\|\\x9c)',
    '\\x9d[^\\x07\\x1b\\x9c]*(?:\\x07|\\x1b\\\\|\\x9c)',
    '(?:\\x1b[PX^_]|[\\x90\\x98\\x9e\\x9f])[^\\x1b\\x9c]*(?:\\x1b\\\\|\\x9c)',
    '(?:\\x1b\\[|\\x9b)[0-?]*[ -/]*[@-~]',
    '\\x1b[ -/]*[0-~]',
  ].join('|'),
  'g',
)

const SINGLE_LINE_CONTROLS = /[\x00-\x1f\x7f-\x9f]/g
const MULTILINE_CONTROLS = /[\x00-\x08\x0b-\x1f\x7f-\x9f]/g

export function stripTerminalEscapes(value: string, options: { multiline?: boolean } = {}): string {
  const withoutEscapes = value.replace(ESCAPE_SEQUENCES, '')
  if (options.multiline) {
    return withoutEscapes.replace(/\r\n/g, '\n').replace(MULTILINE_CONTROLS, '')
  }
  return withoutEscapes.replace(/[\r\n\t]+/g, ' ').replace(SINGLE_LINE_CONTROLS, '')
}

export function sanitizeTerminalValue<T>(value: T, options: { multiline?: boolean } = {}, seen = new WeakMap<object, unknown>()): T {
  if (typeof value === 'string') return stripTerminalEscapes(value, options) as T
  if (!value || typeof value !== 'object') return value
  if (seen.has(value)) return seen.get(value) as T
  if (Array.isArray(value)) {
    const out: unknown[] = []
    seen.set(value, out)
    for (const item of value) out.push(sanitizeTerminalValue(item, options, seen))
    return out as T
  }
  const proto = Object.getPrototypeOf(value)
  if (proto !== Object.prototype && proto !== null) return value
  const out: Record<string, unknown> = {}
  seen.set(value, out)
  for (const [key, entry] of Object.entries(value)) {
    out[stripTerminalEscapes(key)] = sanitizeTerminalValue(entry, options, seen)
  }
  return out as T
}

export function safeHyperlinkURL(raw: string): string | undefined {
  const cleaned = stripTerminalEscapes(raw).trim()
  if (!cleaned || /\s/.test(cleaned)) return undefined
  try {
    const parsed = new URL(cleaned)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined
    return parsed.href
  } catch {
    return undefined
  }
}
