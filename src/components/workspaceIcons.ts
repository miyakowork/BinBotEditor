import {
  ArrowRightLeft, Binary, Braces, Clock3, File, Fingerprint, Link, Palette, Regex, SquareTerminal,
  type LucideIcon,
} from 'lucide-react';
import type { ToolId, WorkspaceTab } from '../utils/workspaceTabs';
import { getFileIcon } from '../utils/fileIcons';

export const toolIcons: Record<ToolId, LucideIcon> = {
  json: Braces, diff: ArrowRightLeft, timestamp: Clock3, url: Link,
  base64: Binary, regex: Regex, uuid: Fingerprint, color: Palette,
};

export function workspaceIcon(tab: WorkspaceTab) {
  switch (tab.kind) {
    case 'launcher': return File;
    case 'terminal': return SquareTerminal;
    case 'tool': return toolIcons[tab.tool];
    default: return getFileIcon(tab.name).Icon;
  }
}
