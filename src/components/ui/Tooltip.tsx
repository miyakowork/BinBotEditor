import { useState, useRef, useLayoutEffect, cloneElement, isValidElement } from 'react';
import type { ReactElement, ReactNode, CSSProperties } from 'react';
import { createPortal } from 'react-dom';

type TooltipSide = 'top' | 'bottom' | 'left' | 'right';

interface TooltipProps {
  /** 提示文案 */
  content: ReactNode;
  /** 触发提示的目标元素（必须是单个可接收 ref 与鼠标事件的元素） */
  children: ReactElement;
  /** 提示出现的方位，默认在下方 */
  side?: TooltipSide;
  /** 悬停多久后显示（毫秒） */
  delay?: number;
}

const GAP = 8;

export default function Tooltip({ content, children, side = 'bottom', delay = 400 }: TooltipProps) {
  const [open, setOpen] = useState(false);
  // 定位完成前保持隐藏，避免提示框在左上角 (0,0) 闪现。
  const [style, setStyle] = useState<CSSProperties>({ left: 0, top: 0, visibility: 'hidden' });
  const triggerRef = useRef<HTMLElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  // 提示框挂载后、浏览器绘制前同步测量并定位（使用 fixed 定位，避免被父容器裁剪）。
  useLayoutEffect(() => {
    if (!open) return;

    const position = () => {
      const trigger = triggerRef.current;
      const tip = tooltipRef.current;
      if (!trigger || !tip) return;

      const t = trigger.getBoundingClientRect();
      const tw = tip.offsetWidth;
      const th = tip.offsetHeight;

      let left = 0;
      let top = 0;
      switch (side) {
        case 'top':
          left = t.left + t.width / 2 - tw / 2;
          top = t.top - th - GAP;
          break;
        case 'bottom':
          left = t.left + t.width / 2 - tw / 2;
          top = t.bottom + GAP;
          break;
        case 'left':
          left = t.left - tw - GAP;
          top = t.top + t.height / 2 - th / 2;
          break;
        case 'right':
          left = t.right + GAP;
          top = t.top + t.height / 2 - th / 2;
          break;
      }

      // 保证提示框不会超出视口边缘。
      const margin = 4;
      left = Math.min(Math.max(margin, left), window.innerWidth - tw - margin);
      top = Math.min(Math.max(margin, top), window.innerHeight - th - margin);

      setStyle({ left, top, visibility: 'visible' });
    };

    position();

    // 页面滚动或窗口尺寸变化时收起提示，避免残留在错误位置。
    const handleDismiss = () => setOpen(false);
    window.addEventListener('scroll', handleDismiss, true);
    window.addEventListener('resize', handleDismiss);
    return () => {
      window.removeEventListener('scroll', handleDismiss, true);
      window.removeEventListener('resize', handleDismiss);
    };
  }, [open, side]);

  const show = () => {
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      setStyle({ left: 0, top: 0, visibility: 'hidden' });
      setOpen(true);
    }, delay);
  };

  const hide = () => {
    clearTimer();
    setOpen(false);
  };

  if (!isValidElement(children)) return children;

  const child = children as ReactElement<any>;

  const trigger = cloneElement(child, {
    ref: (node: HTMLElement | null) => {
      triggerRef.current = node;
      const { ref } = child as any;
      if (typeof ref === 'function') ref(node);
      else if (ref && typeof ref === 'object') (ref as any).current = node;
    },
    onMouseEnter: (e: React.MouseEvent) => {
      show();
      child.props.onMouseEnter?.(e);
    },
    onMouseLeave: (e: React.MouseEvent) => {
      hide();
      child.props.onMouseLeave?.(e);
    },
    onFocus: (e: React.FocusEvent) => {
      show();
      child.props.onFocus?.(e);
    },
    onBlur: (e: React.FocusEvent) => {
      hide();
      child.props.onBlur?.(e);
    },
    onClick: (e: React.MouseEvent) => {
      hide();
      child.props.onClick?.(e);
    },
  });

  return (
    <>
      {trigger}
      {open &&
        createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            style={style}
            className="fixed z-[9999] pointer-events-none px-2 py-1 rounded-md text-xs whitespace-nowrap shadow-md animate-tooltip-in bg-gray-700 text-gray-50 dark:bg-[#2d2d2d] dark:text-gray-200 border border-black/10 dark:border-white/10"
          >
            {content}
          </div>,
          document.body
        )}
    </>
  );
}
