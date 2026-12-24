import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CapabilitySections } from './CapabilitySections'
import { MacSection } from './MacSection'
import { WorkflowStrip } from './WorkflowStrip'

describe('product narrative sections', () => {
  it('describes verified editor capabilities without unsupported claims', () => {
    render(<><CapabilitySections /><WorkflowStrip /><MacSection /></>)

    const capabilities = screen.getByRole('region', { name: '产品能力' })
    expect(within(capabilities).getByText('30+ 种语言，打开即懂。')).toBeVisible()
    expect(within(capabilities).getByText('JSON 不只是纯文本。')).toBeVisible()
    expect(within(capabilities).getAllByRole('article')).toHaveLength(3)
    expect(capabilities).not.toHaveTextContent(/Prettier|Ruff|ktfmt/)
    expect(within(capabilities).getByText('格式化')).toBeVisible()
    expect(within(capabilities).getByText('文档大纲')).toBeVisible()
    expect(within(capabilities).getByText('深度解析')).toBeVisible()
    expect(capabilities).not.toHaveTextContent(/时间工具|cURL|HTTP 请求|编码与加密|AI 翻译/)
    expect(screen.getByText('跨文件搜索')).toBeVisible()
    expect(screen.getByText('AI 自动命名可选启用')).toBeVisible()
    expect(screen.getByText('自动保存与会话恢复')).toBeVisible()
    expect(screen.getByText('智能功能适时出现，但不会接管你的工作流。')).toBeVisible()
  })
})
