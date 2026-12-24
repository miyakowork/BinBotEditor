import { describe, expect, it } from 'vitest'
import indexHtml from '../index.html?raw'

describe('index.html metadata', () => {
  it('describes the local editor on both supported platforms', () => {
    expect(indexHtml).toContain(
      '<title>BinBotEditor — 本地优先的 macOS 和 Windows 编辑器</title>',
    )
    expect(indexHtml).toContain(
      '<meta name="description" content="BinBotEditor 是适用于 macOS 和 Windows 的本地文件编辑器，支持 30+ 种语言语法高亮、跨文件搜索、Markdown 大纲和预览、分屏终端与 8 项本地工具。" />',
    )
  })

  it('declares the bundled icon so browsers do not request a missing favicon', () => {
    expect(indexHtml).toContain('rel="icon"')
    expect(indexHtml).toContain('href="./binbot-editor.svg"')
  })
})
