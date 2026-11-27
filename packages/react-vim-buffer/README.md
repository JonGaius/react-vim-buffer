# react-vim-buffer

**A real vim buffer for React.** Normal, insert and command modes, counts, `dd` `yy` `p` `u`, `:w` `:q` `:set` — not a skin over a textarea.

![jvim, the Electron demo: a vim buffer in normal mode, Dracula theme](https://raw.githubusercontent.com/JonGaius/react-vim-buffer/main/docs/jvim-dark.png)

```tsx
import { VimBuffer } from 'react-vim-buffer'
import 'react-vim-buffer/style.css'

<VimBuffer
  defaultValue={text}
  fileName="notes.md"
  onSave={(text) => save(text)}          // :w
  onQuit={() => close()}                 // :q
  commands={{ e: (path) => open(path) }} // your own :commands
  theme="dark"                           // Dracula · "light" = Alucard
/>
```

## What it does

| | keys |
|---|---|
| move | `h j k l` · `w b` · `0 ^ $` · `gg G` · `Ctrl-d Ctrl-u` · counts: `5j`, `10G` |
| insert | `i a I A o O`, `Esc` back to normal |
| edit | `x` · `dd` · `yy` · `p` · `u` |
| commands | `:w` `:q` `:wq` `:x` `:q!` · `:set nu` / `:set nonu` · `:set bg=dark` / `light` · `:42` · anything you register |

`:q` with unsaved changes answers `E37: No write since last change`, like vim.

## A pure engine

The editor logic is a pure function, with no React and no DOM:

```ts
import { createState, step, textOf } from 'react-vim-buffer'

let s = createState('hello\nworld')
for (const key of ['d', 'd']) s = step(s, { key }).state
textOf(s) // "world"

const { effect } = step(step(s, { key: ':' }).state, { key: 'w' })
// …then Enter → effect: { type: 'save', text: 'world' }
```

Side effects (save, quit, theme, custom commands) come back as `effect` values for the host to perform. That makes the editor easy to test, and easy to drive from anything — a terminal, a game, a portfolio.

## The demo: jvim, a tiny desktop vim

[`examples/electron`](examples/electron) is a desktop editor built on the component: `:e` opens a file (dialog, or `:e path`), `:w` writes it to disk, `:q` closes the window. File access goes through four narrow IPC calls, with a sandboxed preload.

![jvim after :set bg=light and a refused :q — "E37: No write since last change"](https://raw.githubusercontent.com/JonGaius/react-vim-buffer/main/docs/jvim-light.png)

```bash
pnpm install
pnpm dev        # launches jvim
pnpm build      # builds the library into packages/react-vim-buffer/dist
```

## Theming

Every color is a CSS variable on `.rvb` (`--rvb-bg`, `--rvb-fg`, `--rvb-insert`…). Override them, or switch with `theme="light"`.

## Roadmap

- [ ] visual mode (`v`, `V`) and text objects (`diw`, `ci"`)
- [ ] search (`/`, `n`, `N`)
- [ ] redo (`Ctrl-r`) and `.` repeat
- [ ] syntax highlighting hook

## License

[MIT](LICENSE) © 2026 Jonathan Gaius Kambire
