import { useMemo } from 'react';
import FocusSafeMenuItem from './ui/FocusSafeMenuItem';
import { ContextMenuContent, ContextMenuRoot, ContextMenuSeparator } from './ui/dropdown-menu';

export interface MenuItem {
  label: string;
  shortcut?: string;
  onClick?: () => void;
  disabled?: boolean;
  danger?: boolean;
  separator?: boolean;
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
}

function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  // 编辑器会先按右键位置更新选区，用同一视口坐标定位菜单。
  const anchor = useMemo(() => ({
    getBoundingClientRect: () => new DOMRect(x, y, 0, 0),
  }), [x, y]);

  return (
    <ContextMenuRoot open onOpenChange={(open) => { if (!open) onClose(); }}>
      <ContextMenuContent
        anchor={anchor}
        onOutsidePress={onClose}
        tabIndex={-1}
        aria-label="操作菜单"
        onContextMenu={(event) => event.preventDefault()}
      >
        {items.map((item, index) => item.separator ? (
          <ContextMenuSeparator key={index} />
        ) : (
          <FocusSafeMenuItem
            key={item.label}
            label={item.label}
            disabled={item.disabled}
            variant={item.danger ? 'destructive' : 'default'}
            onClick={item.onClick}
          >
            <span className="truncate">{item.label}</span>
            {item.shortcut && (
              <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{item.shortcut}</span>
            )}
          </FocusSafeMenuItem>
        ))}
      </ContextMenuContent>
    </ContextMenuRoot>
  );
}

export default ContextMenu;
