import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { ReleaseNotes } from './ReleaseNotes'

describe('ReleaseNotes', () => {
  it('keeps the latest release visible and compacts the complete history behind native disclosures', async () => {
    const user = userEvent.setup()
    render(<ReleaseNotes />)

    const region = screen.getByRole('region', { name: '把最新变化，留在眼前。' })
    const entries = within(region).getAllByRole('article')
    expect(entries).toHaveLength(1)
    expect(within(entries[0]).getByText('最新版本')).toBeVisible()
    expect(within(entries[0]).getByRole('heading', { name: 'v0.19.0' })).toBeVisible()
    expect(within(entries[0]).getByText('2026.12.24')).toBeVisible()
    expect(within(entries[0]).getByText(/新建标签页可以直接输入或粘贴文本/)).toBeVisible()
    expect(within(entries[0]).getByText(/8 项本地工具涵盖/)).toBeVisible()
    expect(within(entries[0]).getByText(/0\.19\.0 · build 11/)).toBeVisible()

    const archive = screen.getByText('展开 26 个历史版本')
    expect(region.querySelector('.release-archive')).not.toHaveAttribute('open')
    await user.click(archive)
    expect(region.querySelector('.release-archive')).toHaveAttribute('open')
    expect(screen.getByRole('heading', { name: 'v0.18.2' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'v0.10.6' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'v0.10.1' })).toBeVisible()
    expect(screen.getByText('修复 macOS 发布包启动后只显示透明窗口的问题。')).toBeVisible()
  })
})
