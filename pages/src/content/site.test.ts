import { describe, expect, it } from 'vitest'
import {
  capabilityChapters,
  navigationItems,
  releaseHistory,
  releaseStatus,
  supportedLanguages,
  workflowItems,
} from './site'

describe('site content contract', () => {
  it('publishes verified syntax language counts without formatter claims', () => {
    expect(supportedLanguages).toHaveLength(31)
    expect(supportedLanguages).toContain('Markdown')
  })

  it('keeps product and release claims consistent', () => {
    expect(releaseStatus).toEqual({
      label: '下载 macOS 正式版',
      notice: 'v0.25.0 适用于 Apple Silicon，当前版本未经 Apple 公证。首次启动时可能需要在“隐私与安全性”中确认打开。',
      available: true,
      downloadUrl: 'https://github.com/miyakowork/BinBotEditor/releases/download/v0.25.0/BinBotEditor-0.25.0-macOS-arm64.dmg',
    })
    expect(navigationItems.map(({ label }) => label)).toEqual([
      '产品能力',
      '工作流',
      '为 Mac 而生',
      '版本更新',
      '常见问题',
    ])
    expect(capabilityChapters.map(({ id }) => id)).toEqual([
      'languages',
      'markdown',
      'json',
    ])
    expect(workflowItems).toHaveLength(3)
  })

  it('keeps release history newest first and highlights the current release', () => {
    expect(releaseHistory.map(({ version }) => version)).toEqual(['v0.25.0', 'v0.24.0', 'v0.23.0', 'v0.22.0', 'v0.21.0', 'v0.20.0', 'v0.19.1', 'v0.19.0', 'v0.18.2', 'v0.18.1', 'v0.18.0', 'v0.17.1', 'v0.17.0', 'v0.16.0', 'v0.15.0', 'v0.14.0', 'v0.13.0', 'v0.12.0', 'v0.11.0', 'v0.10.6', 'v0.10.5', 'v0.10.4', 'v0.10.3', 'v0.10.2', 'v0.10.1', 'v0.10.0', 'v0.9.0', 'v0.8.0', 'v0.7.2', 'v0.7.1', 'v0.7.0', 'v0.6.1', 'v0.6.0', 'v0.5.0'])
    expect(releaseHistory[0]).toMatchObject({ version: 'v0.25.0', date: '2026-12-25', latest: true })
    expect(releaseHistory.slice(1).every(({ latest }) => !latest)).toBe(true)
    expect(releaseHistory[0].summary).toContain('全局快捷键')
    expect(releaseHistory[0].highlights).toEqual(expect.arrayContaining([
      expect.stringContaining('设置 → 快捷键 → 全局快捷键'),
      expect.stringContaining('默认未绑定，仅在应用运行时生效'),
      expect.stringContaining('保留原绑定'),
      expect.stringContaining('终端里的命令会继续运行'),
      expect.stringContaining('「自动换行」开关与设置双向同步'),
      expect.stringContaining('不会向文件写入换行符'),
      expect.stringContaining('进入预览后只保留「预览」开关'),
      expect.stringContaining('0.25.0 · build 18'),
    ]))
    expect(releaseHistory[1].summary).toContain('缩进参考线')
    expect(releaseHistory[1].highlights).toEqual(expect.arrayContaining([
      expect.stringContaining('点击字段名或任一侧的方括号'),
      expect.stringContaining('高亮会切换到内层'),
      expect.stringContaining('折叠代码块时高亮线随之隐藏'),
      expect.stringContaining('深色和亮色主题'),
      expect.stringContaining('0.24.0 · build 17'),
    ]))
    expect(releaseHistory[2].highlights).toEqual(expect.arrayContaining([
      expect.stringContaining('文本编辑器、终端和工具'),
      expect.stringContaining('点击高亮区域的任意位置'),
      expect.stringContaining('内层原有的折叠状态'),
      expect.stringContaining('移除 AI 文件命名'),
      expect.stringContaining('0.23.0 · build 16'),
    ]))
    expect(releaseHistory[3].highlights).toEqual(expect.arrayContaining([
      expect.stringContaining('完整的 JSON 对象或数组'),
      expect.stringContaining('缩进设置'),
      expect.stringContaining('大整数、重复键和原有转义写法'),
      expect.stringContaining('粘贴 JSONC 时保留原文'),
      expect.stringContaining('打开右键菜单'),
      expect.stringContaining('侧边栏仍会自动收起'),
      expect.stringContaining('折叠箭头移到行号右侧'),
      expect.stringContaining('0.22.0 · build 15'),
    ]))
    expect(releaseHistory[4].highlights).toEqual(expect.arrayContaining([
      expect.stringContaining('zsh、Bash 和 fish'),
      expect.stringContaining('Windows PowerShell 和 PowerShell 7'),
      expect.stringContaining('自定义提示符'),
      expect.stringContaining('隔离环境'),
      expect.stringContaining('0.21.0 · build 14'),
    ]))
    expect(releaseHistory[5].highlights).toEqual(expect.arrayContaining([
      expect.stringContaining('左右或上下分屏'),
      expect.stringContaining('16 个自定义关键词'),
      expect.stringContaining('正则表达式'),
      expect.stringContaining('确认后重新执行单行命令'),
      expect.stringContaining('减少动态效果'),
      expect.stringContaining('0.20.0 · build 13'),
    ]))
    expect(releaseHistory[6].highlights).toEqual(expect.arrayContaining([
      expect.stringContaining('侧边栏自动收起'),
      expect.stringContaining('左侧默认显示 Outline 大纲'),
      expect.stringContaining('切回普通文件后'),
      expect.stringContaining('0.19.1 · build 12'),
    ]))
    expect(releaseHistory[7].highlights).toEqual(expect.arrayContaining([
      expect.stringContaining('PowerShell'),
      expect.stringContaining('8 项本地工具'),
      expect.stringContaining('外部修改'),
      expect.stringContaining('大整数精度'),
      expect.stringContaining('未命名标签'),
      expect.stringContaining('0.19.0 · build 11'),
    ]))
    expect(releaseHistory[8].highlights).toEqual(expect.arrayContaining([
      expect.stringContaining('显示隐藏文件夹'),
      expect.stringContaining('完整路径'),
      expect.stringContaining('0.18.2 · build 10'),
    ]))
    const v070 = releaseHistory.find(({ version }) => version === 'v0.7.0')
    expect(v070?.highlights).toEqual(expect.arrayContaining([
      expect.stringContaining('yyyy-MM-dd HH:mm:ss'),
      expect.stringContaining('JSON'),
      expect.stringContaining('Query'),
    ]))
  })
})
