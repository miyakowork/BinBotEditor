import {
  File,
  FileCode,
  FileText,
  FileJson,
  Braces,
  Terminal,
  Globe,
  Paintbrush,
  Coffee,
  Hash,
  Database,
  Container,
  Diff,
  Settings,
  Server,
  type LucideIcon,
} from 'lucide-react';

export interface FileIconConfig {
  /** Lucide 图标组件，直接用于渲染 */
  Icon: LucideIcon;
  /** Tailwind 颜色类名 */
  color: string;
}

/**
 * 根据文件名（扩展名）返回对应的文件类型图标。
 * Blackmagic 界面零彩色：图标一律中性灰，由所在行的选中态提到 readout。
 */
/**
 * 根据语言 id 返回对应的图标（用于语言选择弹窗）—— 同样保持中性灰。
 */
export function getLanguageIcon(langId: string): FileIconConfig {
  switch (langId) {
    case 'javascript':
      return { Icon: FileCode, color: 'text-muted-foreground' };
    case 'typescript':
      return { Icon: FileCode, color: 'text-muted-foreground' };
    case 'json':
      return { Icon: Braces, color: 'text-muted-foreground' };
    case 'python':
      return { Icon: FileCode, color: 'text-muted-foreground' };
    case 'java':
      return { Icon: Coffee, color: 'text-muted-foreground' };
    case 'markdown':
      return { Icon: FileText, color: 'text-muted-foreground' };
    case 'html':
      return { Icon: Globe, color: 'text-muted-foreground' };
    case 'css':
      return { Icon: Paintbrush, color: 'text-muted-foreground' };
    case 'cpp':
      return { Icon: FileCode, color: 'text-muted-foreground' };
    case 'rust':
      return { Icon: FileCode, color: 'text-muted-foreground' };
    case 'php':
      return { Icon: FileCode, color: 'text-muted-foreground' };
    case 'sql':
      return { Icon: Database, color: 'text-muted-foreground' };
    case 'xml':
      return { Icon: FileCode, color: 'text-muted-foreground' };
    case 'yaml':
      return { Icon: FileCode, color: 'text-muted-foreground' };
    case 'shell':
      return { Icon: Terminal, color: 'text-muted-foreground' };
    case 'go':
      return { Icon: FileCode, color: 'text-muted-foreground' };
    case 'ruby':
      return { Icon: FileCode, color: 'text-muted-foreground' };
    case 'swift':
      return { Icon: FileCode, color: 'text-muted-foreground' };
    case 'kotlin':
      return { Icon: FileCode, color: 'text-muted-foreground' };
    case 'toml':
      return { Icon: Settings, color: 'text-muted-foreground' };
    case 'properties':
      return { Icon: Hash, color: 'text-muted-foreground' };
    case 'nginx':
      return { Icon: Server, color: 'text-muted-foreground' };
    case 'dockerfile':
      return { Icon: Container, color: 'text-muted-foreground' };
    case 'diff':
      return { Icon: Diff, color: 'text-muted-foreground' };
    case 'plaintext':
      return { Icon: FileText, color: 'text-muted-foreground' };
    default:
      return { Icon: File, color: 'text-muted-foreground' };
  }
}

export function getFileIcon(fileName: string): FileIconConfig {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';

  switch (ext) {
    // JavaScript
    case 'js':
    case 'jsx':
    case 'mjs':
    case 'cjs':
      return { Icon: FileCode, color: 'text-muted-foreground' };

    // TypeScript
    case 'ts':
    case 'tsx':
    case 'mts':
    case 'cts':
      return { Icon: FileCode, color: 'text-muted-foreground' };

    // JSON
    case 'json':
    case 'jsonc':
    case 'json5':
      return { Icon: Braces, color: 'text-muted-foreground' };

    // Markdown
    case 'md':
    case 'mdx':
    case 'markdown':
      return { Icon: FileText, color: 'text-muted-foreground' };

    // Python
    case 'py':
    case 'pyw':
    case 'pyi':
      return { Icon: FileCode, color: 'text-muted-foreground' };

    // Shell
    case 'sh':
    case 'bash':
    case 'zsh':
    case 'fish':
      return { Icon: Terminal, color: 'text-muted-foreground' };

    // HTML
    case 'html':
    case 'htm':
      return { Icon: Globe, color: 'text-muted-foreground' };

    // CSS
    case 'css':
    case 'scss':
    case 'less':
      return { Icon: Paintbrush, color: 'text-muted-foreground' };

    // Rust
    case 'rs':
      return { Icon: FileCode, color: 'text-muted-foreground' };

    // Go
    case 'go':
      return { Icon: FileCode, color: 'text-muted-foreground' };

    // Java
    case 'java':
      return { Icon: Coffee, color: 'text-muted-foreground' };

    // 文本 / 日志
    case 'txt':
    case 'log':
      return { Icon: FileText, color: 'text-muted-foreground' };

    // YAML
    case 'yaml':
    case 'yml':
      return { Icon: FileCode, color: 'text-muted-foreground' };

    // XML
    case 'xml':
    case 'xsl':
    case 'xsd':
    case 'plist':
      return { Icon: FileCode, color: 'text-muted-foreground' };

    default:
      // 特殊文件名兜底（如 devcontainer.json 之类由 ext 已命中）
      if (fileName.toLowerCase().includes('.json')) {
        return { Icon: FileJson, color: 'text-muted-foreground' };
      }
      return { Icon: File, color: 'text-muted-foreground' };
  }
}
