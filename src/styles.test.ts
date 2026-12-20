import { describe, expect, it } from 'vitest'
import css from './styles.css?raw'

const compactCss = css.replace(/\s+/g, '')

function blockFor(source: string, marker: string) {
  const markerIndex = source.indexOf(marker)
  if (markerIndex === -1) return ''

  const openBrace = source.indexOf('{', markerIndex + marker.length)
  if (openBrace === -1) return ''

  let depth = 1
  for (let index = openBrace + 1; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1
    if (source[index] === '}') depth -= 1
    if (depth === 0) return source.slice(openBrace + 1, index)
  }

  return ''
}

function compact(block: string) {
  return block.replace(/\s+/g, '')
}

function customProperty(block: string, property: string) {
  return (block.match(new RegExp(`${property}:([^;]+);`))?.[1] ?? '').trim()
}

function relativeLuminance(hex: string) {
  const channels = hex
    .slice(1)
    .match(/.{2}/g)
    ?.map((channel) => Number.parseInt(channel, 16) / 255)
    .map((channel) => (
      channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4
    ))

  if (!channels || channels.length !== 3 || channels.some(Number.isNaN)) return Number.NaN
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
}

function contrastRatio(foreground: string, background: string) {
  const lighter = Math.max(relativeLuminance(foreground), relativeLuminance(background))
  const darker = Math.min(relativeLuminance(foreground), relativeLuminance(background))
  return (lighter + 0.05) / (darker + 0.05)
}

describe('A′ graphite-green instrument visual contract', () => {
  it('defines the locked graphite-green tokens and typography', () => {
    const root = blockFor(css, ':root')

    expect(customProperty(root, '--bg')).toBe('#101113')
    expect(customProperty(root, '--card')).toBe('#17181b')
    expect(customProperty(root, '--fg')).toBe('#f2f3f5')
    expect(customProperty(root, '--muted')).toBe('#9ba1ab')
    expect(customProperty(root, '--dim')).toBe('#6b717b')
    expect(customProperty(root, '--accent')).toBe('#3ddc84')
    expect(customProperty(root, '--on-accent')).toBe('#0b0f0c')
    expect(customProperty(root, '--focus')).toBe('#5b9dff')
    expect(customProperty(root, '--line')).toBe('#22252a')
    expect(customProperty(root, '--input')).toBe('#34373d')
    expect(customProperty(root, '--ui')).toContain('"Inter"')
    expect(customProperty(root, '--ui')).toContain('"PingFang SC"')
    expect(customProperty(root, '--mono')).toContain('"JetBrains Mono"')
    expect(css).toContain('@font-face')
    expect(css).toContain('inter-latin-600-normal.woff2')
    expect(css).toContain('jetbrains-mono-latin-500-normal.woff2')
    expect(compactCss).not.toMatch(/--paper|--violet|--cyan|#7047e8|#f7f5ef|#1d1825/i)
  })

  it('keeps text tokens readable on graphite surfaces', () => {
    const root = blockFor(css, ':root')
    const bg = customProperty(root, '--bg')
    const card = customProperty(root, '--card')
    const fg = customProperty(root, '--fg')
    const muted = customProperty(root, '--muted')
    const accent = customProperty(root, '--accent')
    const onAccent = customProperty(root, '--on-accent')

    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(7)
    expect(contrastRatio(fg, card)).toBeGreaterThanOrEqual(7)
    expect(contrastRatio(muted, card)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(muted, bg)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(onAccent, accent)).toBeGreaterThanOrEqual(7)
  })

  it('uses one continuous graphite surface without legacy paper effects', () => {
    expect(compactCss).not.toContain('backdrop-filter')
    expect(compactCss).not.toContain('radial-gradient')
    expect(compactCss).not.toContain('linear-gradient')
    expect(compactCss).not.toContain('--pointer-x')
    expect(compactCss).not.toContain('.hero-light-field')
    expect(compact(blockFor(css, 'body'))).toContain('background:var(--bg);')
    expect(compact(blockFor(css, 'html'))).toContain('background:var(--bg);')
  })

  it('models the page as an instrument window with a 44px top bar', () => {
    const header = compact(blockFor(css, '.site-header'))
    expect(header).toContain('height:44px;')
    expect(header).toContain('background:var(--card);')
    expect(header).toContain('border-bottom:1pxsolidvar(--line);')

    const activeNav = compact(blockFor(css, '.nav-links a[aria-current="true"]'))
    expect(activeNav).toContain('color:var(--fg);')
    expect(activeNav).toContain('box-shadow:inset0-2px0var(--accent);')

    const hero = compact(blockFor(css, '.hero'))
    expect(hero).toContain('gap:56px;')
    expect(hero).toContain('padding:108px80px0;')
  })

  it('keeps download buttons crisp with signal green reserved for primary actions', () => {
    const button = compact(blockFor(css, '.button'))
    expect(button).toContain('display:inline-flex;')
    expect(button).toContain('align-items:center;')
    expect(button).toContain('justify-content:center;')
    expect(button).toContain('border-radius:var(--radius);')
    expect(compactCss).toContain('.button-label{display:inline-block;line-height:1;')
    expect(compact(blockFor(css, '.button--primary'))).toContain('background:var(--accent);')
    expect(compact(blockFor(css, '.button--primary'))).toContain('color:var(--on-accent);')
    expect(compact(blockFor(compactCss, '.button--primary:hover,.button--small:hover'))).toContain('background:var(--accent-hover);')
  })

  it('frames the editor window with hairline borders, one shadow and accent current states', () => {
    const window = compact(blockFor(css, '.editor-window'))
    expect(window).toContain('border:1pxsolidvar(--line);')
    expect(window).toContain('border-radius:var(--radius-sheet);')
    expect(window).toContain('background:var(--card);')
    expect(window).toContain('box-shadow:var(--floating-shadow);')

    const activeTab = compact(blockFor(css, '.tab-row span[data-demo-active="true"]'))
    expect(activeTab).toContain('box-shadow:inset02px0var(--accent);')

    const activeTreeRow = compact(blockFor(css, '.tree span[data-demo-active="true"]'))
    expect(activeTreeRow).toContain('box-shadow:inset2px00var(--accent);')

    const activeLine = compact(blockFor(css, '.code-line[data-demo-active="true"]'))
    expect(activeLine).toContain('background:var(--card);')
    expect(activeLine).toContain('box-shadow:inset2px00var(--accent);')

    const caret = compact(blockFor(css, '.code-caret'))
    expect(caret).toContain('background:var(--accent);')
    expect(caret).toContain('box-shadow:var(--glow);')
  })

  it('assigns syntax colors only to edited code', () => {
    expect(compact(blockFor(css, '.code-keyword'))).toContain('color:var(--kw);')
    expect(compact(blockFor(css, '.code-function'))).toContain('color:var(--fn);')
    expect(compact(blockFor(css, '.code-boolean'))).toContain('color:var(--num);')
    expect(compact(blockFor(css, '.code-string'))).toContain('color:var(--str);')
    expect(compact(blockFor(css, '.code-comment'))).toContain('color:var(--com);')
    expect(compactCss).toContain('--kw:#b79cff;')
    expect(compactCss).toContain('--str:#8fd9a8;')
    expect(compactCss).toContain('--num:#e9b27a;')
  })

  it('uses flat hairline wells for product capability panels', () => {
    const visual = compact(blockFor(css, '.capability-visual'))
    expect(visual).toContain('border:1pxsolidvar(--line);')
    expect(visual).toContain('border-radius:var(--radius-sheet);')
    expect(visual).toContain('background:var(--card);')
    expect(compact(blockFor(css, '.capability-tags'))).not.toContain('border-radius:999px')
    expect(compact(blockFor(css, '.json-tools span'))).toContain('border-bottom:1pxsolidvar(--line);')
  })

  it('declares motion tokens with reduced-motion and coarse-pointer fallbacks', () => {
    const root = blockFor(css, ':root')
    expect(customProperty(root, '--motion-fast')).toBe('80ms')
    expect(customProperty(root, '--motion-base')).toBe('120ms')
    expect(customProperty(root, '--motion-panel')).toBe('160ms')
    expect(compactCss).toContain('.reveal[data-visible="true"]')
    expect(compactCss).toContain('outline:2pxsolidvar(--focus);')

    const coarsePointer = blockFor(compactCss, '@media(hover:none),(pointer:coarse),(any-pointer:coarse)')
    expect(compact(coarsePointer)).toContain('.editor-window{animation:none!important;}')
    expect(compact(coarsePointer)).toContain('.magnetic-button{transform:none!important;}')
    expect(compact(coarsePointer)).toContain('.reveal{opacity:1!important;transform:none!important;transition:none!important;}')

    const reducedMotion = blockFor(compactCss, '@media(prefers-reduced-motion:reduce)')
    expect(compact(reducedMotion)).toContain('html{scroll-behavior:auto;}')
    expect(compact(reducedMotion)).toContain('.editor-window,.magnetic-button,.reveal{')
  })

  it('maintains a restrained hierarchy from the hero down to the footer', () => {
    const heroTitle = compact(blockFor(css, '.hero-copy h1'))
    const sectionTitles = compact(blockFor(css, '.section h2,'))
    const capabilityTitle = compact(blockFor(css, '.capability-copy h3'))
    const releaseTitle = compact(blockFor(css, '.release-panel h2'))

    expect(heroTitle).toContain('font-size:60px;')
    expect(heroTitle).toContain('letter-spacing:-2.2px;')
    expect(sectionTitles).toContain('font-size:clamp(28px,2.6vw,36px);')
    expect(sectionTitles).toContain('letter-spacing:-0.9px;')
    expect(capabilityTitle).toContain('font-size:23px;')
    expect(releaseTitle).toContain('font-size:clamp(28px,3.2vw,42px);')
  })

  it('keeps the mobile story readable without losing the editor window', () => {
    const phone = blockFor(compactCss, '@media(max-width:760px)')

    expect(phone).toContain('.brand{min-height:44px;}')
    expect(blockFor(phone, '.hero-copyh1')).toContain('font-size:clamp(40px,10.5vw,52px);')
    expect(phone).toContain('.product-stage[data-demo-step="preview"].editor-main{display:none;}')
    expect(phone).toContain('.product-stage[data-demo-step="preview"].preview-pane{display:block;grid-column:2;')
    expect(blockFor(phone, '.workflow-list')).toContain('grid-template-columns:1fr;')
    expect(blockFor(phone, '.mac-section')).toContain('grid-template-columns:1fr;')
  })
})
