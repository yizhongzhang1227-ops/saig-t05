// Apply before first paint. Rebuilt views and dialogs read the same in-memory choice.
(() => {
  const key = 'saig.t05.appearance'
  const labels = new Map([
    ['system', '跟随系统'], ['light', '浅色（白）'], ['dark', '深色（黑）'], ['native', '原生风格']
  ])
  const root = document.documentElement
  const system = matchMedia('(prefers-color-scheme: dark)')
  const tint = document.querySelector('meta[name="theme-color"]')
  const originalTint = tint?.content
  let choice = 'native'

  function apply(value) {
    choice = labels.has(value) ? value : 'native'
    const skin = choice === 'system' ? (system.matches ? 'dark' : 'light') : choice
    // Text switches instantly, so button backgrounds must switch in the same frame.
    if (document.body) {
      root.dataset.switching = ''
      requestAnimationFrame(() => requestAnimationFrame(() => { delete root.dataset.switching }))
    }
    if (skin === 'native') delete root.dataset.skin
    else root.dataset.skin = skin
    if (tint) tint.content = skin === 'native' ? originalTint : skin === 'dark' ? '#101216' : '#ffffff'
    document.querySelectorAll('t05-appearance').forEach(control => control.sync())
  }

  class Appearance extends HTMLElement {
    connectedCallback() {
      if (!this.select) {
        this.innerHTML = '<span aria-hidden="true">外观</span><small aria-hidden="true"></small><select aria-label="外观"></select>'
        this.select = this.querySelector('select')
        for (const [value, label] of labels) this.select.add(new Option(label, value))
        this.select.addEventListener('change', () => {
          apply(this.select.value)
          try { localStorage.setItem(key, choice) } catch { /* Session-only choice. */ }
        })
      }
      this.sync()
    }
    sync() {
      this.select.value = choice
      this.querySelector('small').textContent = labels.get(choice)
      this.title = '外观 · ' + labels.get(choice)
      this.dataset.mode = choice
    }
  }

  customElements.define('t05-appearance', Appearance)
  try { choice = localStorage.getItem(key) } catch { /* Storage may be disabled. */ }
  apply(choice)
  const follow = () => { if (choice === 'system') apply(choice) }
  if (system.addEventListener) system.addEventListener('change', follow)
  else system.addListener(follow)
  addEventListener('storage', e => {
    if (e.key === key || e.key === null) apply(e.newValue)
  })
})()
