import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import FocusSafeMenuItem from './ui/FocusSafeMenuItem';
import { useTemporaryFocus } from '../hooks/useTemporaryFocus';

export interface MenuItem {
  label: string;
  shortcut?: string;
  onClick?: () => void;
  disabled?: boolean;
  danger?: boolean;
  separator?: boolean; // 如果 true，渲染一条分隔线
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
}

function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const firstItemRef = useMemo(() => ({
    get current() {
      return menuRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)') ?? null;
    },
  }), []);
  const [pos, setPos] = useState({ x, y });
  useTemporaryFocus({ active: true, containerRef: menuRef, initialFocusRef: firstItemRef, onEscape: onClose });

  // 根据菜单实际尺寸调整位置，避免超出窗口边界
  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const { offsetWidth: w, offsetHeight: h } = el;
    const margin = 8;
    let nx = x;
    let ny = y;
    if (x + w > window.innerWidth - margin) {
      nx = Math.max(margin, window.innerWidth - w - margin);
    }
    if (y + h > window.innerHeight - margin) {
      ny = Math.max(margin, window.innerHeight - h - margin);
    }
    setPos({ x: nx, y: ny });
  }, [x, y]);

  // 点击外部关闭 + Escape 关闭
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    // 使用 capture 阶段，确保外部点击优先被捕获
    window.addEventListener('mousedown', handlePointerDown, true);
    window.addEventListener('contextmenu', handlePointerDown, true);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown, true);
      window.removeEventListener('contextmenu', handlePointerDown, true);
    };
  }, [onClose]);

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      className="fixed z-[9999] min-w-[200px] py-1 rounded-md shadow-lg select-none bg-white dark:bg-[#2a2a2b] border border-gray-200 dark:border-[#3a3a3a] text-gray-800 dark:text-gray-200"
      style={{ left: pos.x, top: pos.y }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item, idx) => {
        if (item.separator) {
          return (
            <div
              key={`sep-${idx}`}
              className="my-1 border-t border-gray-200 dark:border-[#3a3a3a]"
            />
          );
        }
        return (
          <FocusSafeMenuItem
            key={`${item.label}-${idx}`}
            disabled={item.disabled}
            onClick={() => {
              if (item.disabled) return;
              item.onClick?.();
              onClose();
            }}
            className={`w-full flex items-center justify-between gap-6 py-1.5 px-3 text-xs text-left transition-colors duration-100 ${
              item.disabled
                ? 'text-gray-400 dark:text-gray-600 cursor-default'
                : item.danger
                  ? 'text-red-600 dark:text-red-400 hover:bg-red-500 hover:text-white cursor-pointer'
                : 'hover:bg-blue-500 hover:text-white cursor-pointer'
            }`}
          >
            <span className="truncate">{item.label}</span>
            {item.shortcut && (
              <span
                className={`shrink-0 text-[11px] ${
                  item.disabled ? 'text-gray-400 dark:text-gray-600' : 'text-gray-400'
                }`}
              >
                {item.shortcut}
              </span>
            )}
          </FocusSafeMenuItem>
        );
      })}
    </div>,
    document.body,
  );
}

export default ContextMenu;
