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
    expect(within(entries[0]).getByRole('heading', { name: 'v0.21.0' })).toBeVisible()
    expect(within(entries[0]).getByText('2026.12.24')).toBeVisible()
    expect(within(entries[0]).getByText(/内置终端默认加载你的 Shell 配置/)).toBeVisible()
    expect(within(entries[0]).getByText(/切换只影响新建或重开的终端和分屏/)).toBeVisible()
    expect(within(entries[0]).getByText(/0\.21\.0 · build 14/)).toBeVisible()

    const archive = screen.getByText('展开 29 个历史版本')
    expect(region.querySelector('.release-archive')).not.toHaveAttribute('open')
    await user.click(archive)
    expect(region.querySelector('.release-archive')).toHaveAttribute('open')
    expect(region.querySelectorAll('.release-archive-entry')).toHaveLength(29)
    expect(region.querySelectorAll('.release-archive a')).toHaveLength(0)
    expect(screen.getByRole('heading', { name: 'v0.20.0' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'v0.19.1' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'v0.19.0' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'v0.18.2' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'v0.10.6' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'v0.10.1' })).toBeVisible()
    expect(screen.getByText('修复 macOS 发布包启动后只显示透明窗口的问题。')).toBeVisible()
  })
})
