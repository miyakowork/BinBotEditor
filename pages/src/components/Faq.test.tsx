import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Faq } from './Faq'

describe('Faq', () => {
  it('reveals one answer through an accessible disclosure button', async () => {
    const user = userEvent.setup()
    render(<Faq />)

    const question = screen.getByRole('button', {
      name: 'BinBotEditor 支持哪些平台？',
    })
    expect(question).toHaveAttribute('aria-expanded', 'false')

    await user.click(question)

    expect(question).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText(/v0\.24\.0 支持 macOS（Apple Silicon）与 Windows x64/)).toBeVisible()
    const releaseUrl = 'https://github.com/miyakowork/BinBotEditor/releases/tag/v0.24.0'
    expect(screen.getByRole('link', { name: /Windows x64/ })).toHaveAttribute('href', releaseUrl)
    await user.click(screen.getByRole('button', { name: '什么时候可以下载？' }))
    expect(screen.getByText(/已开放下载，无需登录 GitHub/)).toBeVisible()
    expect(screen.getByRole('link', { name: /Windows x64/ })).toHaveAttribute('href', releaseUrl)

    await user.click(screen.getByRole('button', { name: '系统终端能用的命令，在编辑器里找不到怎么办？' }))
    expect(screen.getByText(/终端设置 → 启动环境.*用户环境.*隔离环境/)).toBeVisible()
    expect(screen.queryByRole('link', { name: /Windows x64/ })).not.toBeInTheDocument()

    const localFilesQuestion = screen.getByRole('button', {
      name: '代码会上传到云端吗？',
    })

    await user.click(localFilesQuestion)

    expect(
      screen.getByText(
        '文件编辑和搜索都在本机完成。文件保存在你选择的目录中。如果该目录启用了云同步，文件会按同步服务的设置上传。',
      ),
    ).toBeVisible()
  })
})
