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
 * 根据文件名（扩展名）返回对应的彩色文件类型图标。
 * 不同类型用颜色区分，让文件类型一目了然。
 */
/**
 * 根据语言 id 返回对应的彩色图标（用于语言选择弹窗）。
 */
export function getLanguageIcon(langId: string): FileIconConfig {
  switch (langId) {
    case 'javascript':
      return { Icon: FileCode, color: 'text-yellow-400' };
    case 'typescript':
      return { Icon: FileCode, color: 'text-blue-400' };
    case 'json':
      return { Icon: Braces, color: 'text-yellow-500' };
    case 'python':
      return { Icon: FileCode, color: 'text-green-400' };
    case 'java':
      return { Icon: Coffee, color: 'text-red-400' };
    case 'markdown':
      return { Icon: FileText, color: 'text-blue-300' };
    case 'html':
      return { Icon: Globe, color: 'text-orange-400' };
    case 'css':
      return { Icon: Paintbrush, color: 'text-pink-400' };
    case 'cpp':
      return { Icon: FileCode, color: 'text-blue-500' };
    case 'rust':
      return { Icon: FileCode, color: 'text-orange-500' };
    case 'php':
      return { Icon: FileCode, color: 'text-indigo-400' };
    case 'sql':
      return { Icon: Database, color: 'text-cyan-400' };
    case 'xml':
      return { Icon: FileCode, color: 'text-orange-300' };
    case 'yaml':
      return { Icon: FileCode, color: 'text-red-300' };
    case 'shell':
      return { Icon: Terminal, color: 'text-green-500' };
    case 'go':
      return { Icon: FileCode, color: 'text-cyan-400' };
    case 'ruby':
      return { Icon: FileCode, color: 'text-red-500' };
    case 'swift':
      return { Icon: FileCode, color: 'text-orange-400' };
    case 'kotlin':
      return { Icon: FileCode, color: 'text-purple-400' };
    case 'toml':
      return { Icon: Settings, color: 'text-gray-400' };
    case 'properties':
      return { Icon: Hash, color: 'text-gray-400' };
    case 'nginx':
      return { Icon: Server, color: 'text-green-400' };
    case 'dockerfile':
      return { Icon: Container, color: 'text-blue-400' };
    case 'diff':
      return { Icon: Diff, color: 'text-green-400' };
    case 'plaintext':
      return { Icon: FileText, color: 'text-gray-400' };
    default:
      return { Icon: File, color: 'text-gray-400' };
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
      return { Icon: FileCode, color: 'text-yellow-400' };

    // TypeScript
    case 'ts':
    case 'tsx':
    case 'mts':
    case 'cts':
      return { Icon: FileCode, color: 'text-blue-400' };

    // JSON
    case 'json':
    case 'jsonc':
    case 'json5':
      return { Icon: Braces, color: 'text-yellow-500' };

    // Markdown
    case 'md':
    case 'mdx':
    case 'markdown':
      return { Icon: FileText, color: 'text-blue-300' };

    // Python
    case 'py':
    case 'pyw':
    case 'pyi':
      return { Icon: FileCode, color: 'text-green-400' };

    // Shell
    case 'sh':
    case 'bash':
    case 'zsh':
    case 'fish':
      return { Icon: Terminal, color: 'text-green-500' };

    // HTML
    case 'html':
    case 'htm':
      return { Icon: Globe, color: 'text-orange-400' };

    // CSS
    case 'css':
    case 'scss':
    case 'less':
      return { Icon: Paintbrush, color: 'text-pink-400' };

    // Rust
    case 'rs':
      return { Icon: FileCode, color: 'text-orange-500' };

    // Go
    case 'go':
      return { Icon: FileCode, color: 'text-cyan-400' };

    // Java
    case 'java':
      return { Icon: Coffee, color: 'text-red-400' };

    // 文本 / 日志
    case 'txt':
    case 'log':
      return { Icon: FileText, color: 'text-gray-400' };

    // YAML
    case 'yaml':
    case 'yml':
      return { Icon: FileCode, color: 'text-red-300' };

    // XML
    case 'xml':
    case 'xsl':
    case 'xsd':
    case 'plist':
      return { Icon: FileCode, color: 'text-orange-300' };

    default:
      // 特殊文件名兜底（如 devcontainer.json 之类由 ext 已命中）
      if (fileName.toLowerCase().includes('.json')) {
        return { Icon: FileJson, color: 'text-yellow-500' };
      }
      return { Icon: File, color: 'text-gray-400' };
  }
}
