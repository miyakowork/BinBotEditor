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
    expect(within(entries[0]).getByRole('heading', { name: 'v0.24.0' })).toBeVisible()
    expect(within(entries[0]).getByText('2026.12.25')).toBeVisible()
    expect(within(entries[0]).getByText(/缩进参考线会随光标高亮/)).toBeVisible()
    expect(within(entries[0]).getByText(/点击字段名或任一侧的方括号/)).toBeVisible()
    expect(within(entries[0]).getByText(/0\.24\.0 · build 17/)).toBeVisible()

    const archive = screen.getByText('展开 32 个历史版本')
    expect(region.querySelector('.release-archive')).not.toHaveAttribute('open')
    await user.click(archive)
    expect(region.querySelector('.release-archive')).toHaveAttribute('open')
    expect(region.querySelectorAll('.release-archive-entry')).toHaveLength(32)
    expect(region.querySelectorAll('.release-archive a')).toHaveLength(0)
    expect(screen.getByRole('heading', { name: 'v0.23.0' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'v0.22.0' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'v0.21.0' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'v0.20.0' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'v0.19.1' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'v0.19.0' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'v0.18.2' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'v0.10.6' })).toBeVisible()
    expect(screen.getByRole('heading', { name: 'v0.10.1' })).toBeVisible()
    expect(screen.getByText('修复 macOS 发布包启动后只显示透明窗口的问题。')).toBeVisible()
  })
})
