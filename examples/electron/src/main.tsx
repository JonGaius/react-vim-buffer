import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { VimBuffer } from 'react-vim-buffer'
import 'react-vim-buffer/style.css'
import type { VimFs } from '../electron/preload'
import './app.scss'

declare global {
  interface Window {
    vimfs: VimFs
  }
}

const WELCOME = `# jvim

A tiny desktop vim, built with react-vim-buffer + Electron.

  :e            open a file (dialog)
  :e <path>     open a file by path
  :w            save   ·   :wq  save and quit   ·   :q!  quit without saving
  :set bg=light / :set bg=dark
  :set nonu     hide line numbers

  i a o O       insert      esc   back to normal
  h j k l w b   move        gg G  top / bottom   (5j, 10G…)
  x dd yy p u   edit
`

type Doc = { path: string | null; name: string; text: string; rev: number }

function App() {
  const [doc, setDoc] = useState<Doc>({ path: null, name: 'welcome.md', text: WELCOME, rev: 0 })
  const [theme, setTheme] = useState<'dark' | 'light'>('dark')

  const load = (f: { path: string; name: string; text: string }) => setDoc((d) => ({ ...f, rev: d.rev + 1 }))

  return (
    <div className="app" data-theme={theme}>
      <div className="titlebar">{doc.name} — jvim</div>
      <VimBuffer
        key={doc.rev}
        defaultValue={doc.text}
        fileName={doc.name}
        theme={theme}
        onThemeChange={setTheme}
        autoFocus
        onSave={async (text) => {
          const saved = await window.vimfs.save(doc.path, text)
          setDoc((d) => ({ ...d, ...saved, text }))
        }}
        onQuit={() => window.vimfs.close()}
        commands={{
          e: (args) => {
            const p = args ? window.vimfs.read(args) : window.vimfs.open()
            p.then((f) => f && load(f)).catch((err: Error) => alert(err.message))
          },
        }}
      />
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
