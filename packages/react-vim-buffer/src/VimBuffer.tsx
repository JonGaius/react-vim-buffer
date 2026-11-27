import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { createState, step, textOf, type Effect, type VimState } from './engine'

export type VimCommand = (args: string, api: { text: string; setText: (t: string) => void }) => string | void

export type VimBufferProps = {
  /** initial text — change `key` to load another file */
  defaultValue?: string
  /** shown in the status line */
  fileName?: string
  /** called on every change */
  onChange?: (text: string) => void
  /** `:w` — return a promise to show "written" only once the save is done */
  onSave?: (text: string) => void | Promise<void>
  /** `:q` */
  onQuit?: () => void
  /** extra `:commands`, e.g. { e: (args) => openFile(args) } — return a string to show it as a message */
  commands?: Record<string, VimCommand>
  /** Dracula (dark) or Alucard (light) */
  theme?: 'dark' | 'light'
  /** `:set bg=…` */
  onThemeChange?: (theme: 'dark' | 'light') => void
  autoFocus?: boolean
  className?: string
}

const MODE_LABEL = { normal: 'NORMAL', insert: 'INSERT', command: 'COMMAND' } as const

/** a focusable vim buffer: normal / insert / command modes, counts, dd yy p u, :w :q :set */
export function VimBuffer({
  defaultValue = '',
  fileName = '[No Name]',
  onChange,
  onSave,
  onQuit,
  commands = {},
  theme = 'dark',
  onThemeChange,
  autoFocus,
  className,
}: VimBufferProps) {
  const [s, setS] = useState<VimState>(() => createState(defaultValue))
  const root = useRef<HTMLDivElement>(null)
  const cursor = useRef<HTMLSpanElement>(null)
  const names = useMemo(() => new Set(Object.keys(commands)), [commands])
  const props = useRef({ onChange, onSave, onQuit, commands, onThemeChange })
  props.current = { onChange, onSave, onQuit, commands, onThemeChange }

  useEffect(() => {
    if (autoFocus) root.current?.focus()
  }, [autoFocus])

  // keep the cursor visible
  useLayoutEffect(() => {
    cursor.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [s.row, s.col])

  const perform = async (effect: Effect, next: VimState) => {
    const p = props.current
    const say = (message: string) => setS((cur) => ({ ...cur, message }))
    if (effect.type === 'save') {
      try {
        await p.onSave?.(effect.text)
        say(`"${fileName}" ${next.lines.length}L, ${effect.text.length}B written`)
        if (effect.quit) p.onQuit?.()
      } catch (e) {
        setS((cur) => ({ ...cur, modified: true, message: `E212: Can't open file for writing: ${(e as Error).message}` }))
      }
    } else if (effect.type === 'quit') p.onQuit?.()
    else if (effect.type === 'background') p.onThemeChange?.(effect.value)
    else if (effect.type === 'command') {
      const out = p.commands[effect.name]?.(effect.args, {
        text: textOf(next),
        setText: (t) => setS((cur) => ({ ...createState(t), number: cur.number })),
      })
      if (out) say(out)
    }
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.metaKey || e.altKey) return // leave browser / OS shortcuts alone
    if (e.key === 'Shift' || e.key === 'Control' || e.key === 'CapsLock') return
    e.preventDefault()
    const { state: next, effect } = step(s, { key: e.key, ctrl: e.ctrlKey }, names)
    setS(next)
    if (next.lines !== s.lines) props.current.onChange?.(textOf(next))
    if (effect) void perform(effect, next)
  }

  const total = s.lines.length
  const pct = total <= 1 ? 'All' : s.row === 0 ? 'Top' : s.row === total - 1 ? 'Bot' : `${Math.round((s.row / (total - 1)) * 100)}%`

  return (
    <div
      ref={root}
      className={`rvb ${className ?? ''}`}
      data-theme={theme}
      data-mode={s.mode}
      tabIndex={0}
      role="textbox"
      aria-multiline="true"
      aria-label={`vim buffer ${fileName}, ${MODE_LABEL[s.mode]} mode`}
      onKeyDown={onKeyDown}
    >
      <div className="rvb-lines">
        {s.lines.map((line, i) => (
          <div key={i} className="rvb-line" data-current={i === s.row || undefined}>
            {s.number && <span className="rvb-nr">{i + 1}</span>}
            <span className="rvb-text">
              {i === s.row ? (
                <>
                  {line.slice(0, s.col)}
                  <span ref={cursor} className="rvb-cursor">
                    {line[s.col] ?? ' '}
                  </span>
                  {line.slice(s.col + 1)}
                </>
              ) : (
                line || ' '
              )}
            </span>
          </div>
        ))}
        <div className="rvb-tildes" aria-hidden />
      </div>

      <div className="rvb-status">
        <span className="rvb-mode">{MODE_LABEL[s.mode]}</span>
        <span className="rvb-file">
          {fileName}
          {s.modified && ' [+]'}
        </span>
        <span className="rvb-pos">
          {s.row + 1}:{s.col + 1}
        </span>
        <span className="rvb-pct">{pct}</span>
      </div>
      <div className="rvb-cmdline">
        {s.mode === 'command' ? (
          <>
            :{s.cmd}
            <span className="rvb-cursor"> </span>
          </>
        ) : s.mode === 'insert' ? (
          '-- INSERT --'
        ) : (
          s.message || (s.count || s.pending ? `${s.count}${s.pending}` : '')
        )}
      </div>
    </div>
  )
}
