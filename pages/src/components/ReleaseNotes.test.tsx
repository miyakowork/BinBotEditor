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
    expect(within(entries[0]).getByRole('heading', { name: 'v0.23.0' })).toBeVisible()
    expect(within(entries[0]).getByText('2026.12.25')).toBeVisible()
    expect(within(entries[0]).getByText(/新建标签页换了新布局/)).toBeVisible()
    expect(within(entries[0]).getByText(/点击高亮区域的任意位置/)).toBeVisible()
    expect(within(entries[0]).getByText(/0\.23\.0 · build 16/)).toBeVisible()

    const archive = screen.getByText('展开 31 个历史版本')
    expect(region.querySelector('.release-archive')).not.toHaveAttribute('open')
    await user.click(archive)
    expect(region.querySelector('.release-archive')).toHaveAttribute('open')
    expect(region.querySelectorAll('.release-archive-entry')).toHaveLength(31)
    expect(region.querySelectorAll('.release-archive a')).toHaveLength(0)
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
