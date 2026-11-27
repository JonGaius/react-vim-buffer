/**
 * The vim engine: a pure function (state, key) → (state, effect).
 * No React, no DOM — easy to test and to reuse.
 */

export type Mode = 'normal' | 'insert' | 'command'

export type VimState = {
  lines: string[]
  row: number
  col: number
  mode: Mode
  /** text typed after ":" */
  cmd: string
  /** count typed before a motion (e.g. "5" in 5j) */
  count: string
  /** first key of a two-key command (g, d, y) */
  pending: string
  /** last yanked / deleted text */
  register: { text: string[]; linewise: boolean }
  undo: { lines: string[]; row: number; col: number }[]
  modified: boolean
  number: boolean
  message: string
}

/** what the host application must do after a key (save a file, close, run a custom command…) */
export type Effect =
  | { type: 'save'; text: string; quit?: boolean }
  | { type: 'quit' }
  | { type: 'background'; value: 'dark' | 'light' }
  | { type: 'command'; name: string; args: string }

export type Key = { key: string; ctrl?: boolean }

export function createState(text = ''): VimState {
  return {
    lines: text.split('\n'),
    row: 0,
    col: 0,
    mode: 'normal',
    cmd: '',
    count: '',
    pending: '',
    register: { text: [], linewise: false },
    undo: [],
    modified: false,
    number: true,
    message: '',
  }
}

export const textOf = (s: VimState) => s.lines.join('\n')

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

/** keep the cursor inside the text; in normal mode it sits ON a character, in insert mode it may sit after the last one */
function fix(s: VimState): VimState {
  const row = clamp(s.row, 0, s.lines.length - 1)
  const len = s.lines[row].length
  const max = s.mode === 'insert' ? len : Math.max(0, len - 1)
  return { ...s, row, col: clamp(s.col, 0, max) }
}

function snapshot(s: VimState): VimState {
  return { ...s, undo: [...s.undo.slice(-99), { lines: s.lines, row: s.row, col: s.col }] }
}

function edit(s: VimState, lines: string[]): VimState {
  return { ...s, lines: lines.length ? lines : [''], modified: true }
}

const WORD = /\w+|[^\w\s]+/g

function nextWord(line: string, col: number): number | null {
  for (const m of line.matchAll(WORD)) if (m.index! > col) return m.index!
  return null
}

function prevWord(line: string, col: number): number | null {
  let found: number | null = null
  for (const m of line.matchAll(WORD)) if (m.index! < col) found = m.index!
  return found
}

/**
 * Apply one key.
 * `commands` lists the names of custom ":" commands the host provides.
 */
export function step(state: VimState, k: Key, commands: ReadonlySet<string> = new Set()): { state: VimState; effect?: Effect } {
  const s = { ...state, message: state.mode === 'command' ? state.message : '' }
  if (s.mode === 'insert') return { state: insert(s, k) }
  if (s.mode === 'command') return command(s, k, commands)
  return { state: normal(s, k) }
}

// ───────── normal mode
function normal(s: VimState, { key, ctrl }: Key): VimState {
  // counts: 5j, 3dd, 10G
  if (/^[1-9]$/.test(key) || (key === '0' && s.count)) return { ...s, count: s.count + key }
  const n = Math.max(1, Number(s.count) || 1)
  const hadCount = s.count !== ''
  const base = { ...s, count: '', pending: '' }
  const line = s.lines[s.row]

  // two-key commands
  if (s.pending === 'g') return key === 'g' ? fix({ ...base, row: hadCount ? n - 1 : 0, col: 0 }) : base
  if (s.pending === 'd' || s.pending === 'y') {
    if (key !== s.pending) return base
    const taken = s.lines.slice(s.row, s.row + n)
    const register = { text: taken, linewise: true }
    if (key === 'y') return { ...base, register, message: `${taken.length} line${taken.length > 1 ? 's' : ''} yanked` }
    const next = snapshot(base)
    return fix({ ...edit(next, [...s.lines.slice(0, s.row), ...s.lines.slice(s.row + n)]), register })
  }

  if (ctrl) {
    if (key === 'd') return fix({ ...base, row: s.row + 15 })
    if (key === 'u') return fix({ ...base, row: s.row - 15 })
    if (key === 'r') return { ...base, message: 'redo is not implemented yet' }
    return base
  }

  switch (key) {
    case 'h':
    case 'ArrowLeft':
      return fix({ ...base, col: s.col - n })
    case 'l':
    case 'ArrowRight':
      return fix({ ...base, col: s.col + n })
    case 'j':
    case 'ArrowDown':
      return fix({ ...base, row: s.row + n })
    case 'k':
    case 'ArrowUp':
      return fix({ ...base, row: s.row - n })
    case '0':
    case 'Home':
      return fix({ ...base, col: 0 })
    case '^':
      return fix({ ...base, col: line.search(/\S|$/) })
    case '$':
    case 'End':
      return fix({ ...base, col: line.length })
    case 'w': {
      let { row, col } = s
      for (let i = 0; i < n; i++) {
        const c = nextWord(s.lines[row], col)
        if (c !== null) col = c
        else if (row < s.lines.length - 1) {
          row++
          col = s.lines[row].search(/\S|$/)
        }
      }
      return fix({ ...base, row, col })
    }
    case 'b': {
      let { row, col } = s
      for (let i = 0; i < n; i++) {
        const c = prevWord(s.lines[row], col)
        if (c !== null) col = c
        else if (row > 0) {
          row--
          col = s.lines[row].length
          col = prevWord(s.lines[row], col) ?? 0
        }
      }
      return fix({ ...base, row, col })
    }
    case 'G':
      return fix({ ...base, row: hadCount ? n - 1 : s.lines.length - 1, col: 0 })
    case 'g':
    case 'd':
    case 'y':
      return { ...base, count: s.count, pending: key }
    case 'x': {
      if (!line.length) return base
      const next = snapshot(base)
      const lines = [...s.lines]
      lines[s.row] = line.slice(0, s.col) + line.slice(s.col + n)
      return fix({ ...edit(next, lines), register: { text: [line.slice(s.col, s.col + n)], linewise: false } })
    }
    case 'p': {
      if (!s.register.text.length) return base
      const next = snapshot(base)
      if (s.register.linewise) {
        const lines = [...s.lines.slice(0, s.row + 1), ...s.register.text, ...s.lines.slice(s.row + 1)]
        return fix({ ...edit(next, lines), row: s.row + 1, col: 0 })
      }
      const lines = [...s.lines]
      const t = s.register.text.join('')
      lines[s.row] = line.slice(0, s.col + 1) + t + line.slice(s.col + 1)
      return fix({ ...edit(next, lines), col: s.col + t.length })
    }
    case 'u': {
      const last = s.undo[s.undo.length - 1]
      if (!last) return { ...base, message: 'Already at oldest change' }
      return fix({ ...base, lines: last.lines, row: last.row, col: last.col, undo: s.undo.slice(0, -1), modified: true })
    }
    case 'i':
      return fix({ ...snapshot(base), mode: 'insert' })
    case 'a':
      return fix({ ...snapshot(base), mode: 'insert', col: s.col + 1 })
    case 'I':
      return fix({ ...snapshot(base), mode: 'insert', col: line.search(/\S|$/) })
    case 'A':
      return fix({ ...snapshot(base), mode: 'insert', col: line.length })
    case 'o':
    case 'O': {
      const next = snapshot(base)
      const at = key === 'o' ? s.row + 1 : s.row
      const indent = line.match(/^\s*/)![0]
      const lines = [...s.lines.slice(0, at), indent, ...s.lines.slice(at)]
      return fix({ ...edit(next, lines), mode: 'insert', row: at, col: indent.length })
    }
    case ':':
      return { ...base, mode: 'command', cmd: '', message: '' }
    default:
      return base
  }
}

// ───────── insert mode
function insert(s: VimState, { key, ctrl }: Key): VimState {
  const line = s.lines[s.row]
  const lines = [...s.lines]
  if (key === 'Escape' || (ctrl && key === '[')) return fix({ ...s, mode: 'normal', col: s.col - 1 })
  if (ctrl) return s
  switch (key) {
    case 'ArrowLeft':
      return fix({ ...s, col: s.col - 1 })
    case 'ArrowRight':
      return fix({ ...s, col: s.col + 1 })
    case 'ArrowUp':
      return fix({ ...s, row: s.row - 1 })
    case 'ArrowDown':
      return fix({ ...s, row: s.row + 1 })
    case 'Backspace':
      if (s.col > 0) {
        lines[s.row] = line.slice(0, s.col - 1) + line.slice(s.col)
        return { ...edit(s, lines), col: s.col - 1 }
      }
      if (s.row === 0) return s
      {
        const prev = lines[s.row - 1]
        lines.splice(s.row - 1, 2, prev + line)
        return { ...edit(s, lines), row: s.row - 1, col: prev.length }
      }
    case 'Enter': {
      const indent = line.match(/^\s*/)![0]
      lines.splice(s.row, 1, line.slice(0, s.col), indent + line.slice(s.col))
      return { ...edit(s, lines), row: s.row + 1, col: indent.length }
    }
    case 'Tab':
      lines[s.row] = line.slice(0, s.col) + '  ' + line.slice(s.col)
      return { ...edit(s, lines), col: s.col + 2 }
    default:
      if (key.length !== 1) return s
      lines[s.row] = line.slice(0, s.col) + key + line.slice(s.col)
      return { ...edit(s, lines), col: s.col + 1 }
  }
}

// ───────── command-line mode
function command(s: VimState, { key }: Key, commands: ReadonlySet<string>): { state: VimState; effect?: Effect } {
  if (key === 'Escape') return { state: { ...s, mode: 'normal', cmd: '' } }
  if (key === 'Backspace') return { state: s.cmd ? { ...s, cmd: s.cmd.slice(0, -1) } : { ...s, mode: 'normal' } }
  if (key !== 'Enter') return { state: key.length === 1 ? { ...s, cmd: s.cmd + key } : s }
  return run({ ...s, mode: 'normal', cmd: '' }, s.cmd.trim(), commands)
}

function run(s: VimState, c: string, commands: ReadonlySet<string>): { state: VimState; effect?: Effect } {
  const [name, ...rest] = c.split(/\s+/)
  const args = rest.join(' ')
  if (/^\d+$/.test(c)) return { state: fix({ ...s, row: Number(c) - 1, col: 0 }) }
  switch (name) {
    case 'w':
    case 'write':
      return { state: { ...s, modified: false }, effect: { type: 'save', text: textOf(s) } }
    case 'wq':
    case 'x':
      return { state: { ...s, modified: false }, effect: { type: 'save', text: textOf(s), quit: true } }
    case 'q':
    case 'quit':
      if (s.modified) return { state: { ...s, message: 'E37: No write since last change (add ! to override)' } }
      return { state: s, effect: { type: 'quit' } }
    case 'q!':
      return { state: s, effect: { type: 'quit' } }
    case 'set': {
      if (/^(nu|number)$/.test(args)) return { state: { ...s, number: true } }
      if (/^(nonu|nonumber)$/.test(args)) return { state: { ...s, number: false } }
      const bg = args.match(/^(?:bg|background)\s*=\s*(dark|light)$/)
      if (bg) return { state: { ...s, message: `background=${bg[1]}` }, effect: { type: 'background', value: bg[1] as 'dark' | 'light' } }
      return { state: { ...s, message: `E518: Unknown option: ${args}` } }
    }
  }
  if (name && commands.has(name)) return { state: s, effect: { type: 'command', name, args } }
  return { state: { ...s, message: name ? `E492: Not an editor command: ${c}` : '' } }
}
