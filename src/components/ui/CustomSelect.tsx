import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Search } from 'lucide-react';
import FocusSafeButton from './FocusSafeButton';
import { useTemporaryFocus } from '../../hooks/useTemporaryFocus';

interface CustomSelectProps {
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel?: string;
  disabled?: boolean;
  placeholder?: string;
  searchable?: boolean;
}

/** Fuzzy match: chars of query appear in order within target (case-insensitive) */
function fuzzyMatch(query: string, target: string): boolean {
  const q = query.toLowerCase();
  const t = target.toLowerCase();
  let qi = 0;
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) qi++;
  }
  return qi === q.length;
}

export default function CustomSelect({
  options,
  value,
  onChange,
  ariaLabel,
  disabled = false,
  placeholder,
  searchable = false,
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [triggerWidth, setTriggerWidth] = useState(0);
  const [panelPosition, setPanelPosition] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const firstOptionRef = useRef<HTMLButtonElement>(null);
  const initialFocusRef = searchable ? inputRef : firstOptionRef;

  // Filtered options based on fuzzy search
  const filtered = useMemo(() => {
    if (!query) return options;
    return options.filter((o) => fuzzyMatch(query, o.label));
  }, [options, query]);

  // Reset active index when filtered list changes
  useEffect(() => {
    setActiveIndex(filtered.length > 0 ? 0 : -1);
  }, [filtered]);

  useTemporaryFocus({ active: open, containerRef: dropdownRef, initialFocusRef, onEscape: () => { setOpen(false); setQuery(''); } });

  // Compute fixed position for dropdown panel based on trigger button
  const computePosition = useCallback((): { top: number; left: number } => {
    if (!triggerRef.current) return { top: 0, left: 0 };
    const rect = triggerRef.current.getBoundingClientRect();
    setTriggerWidth(rect.width);

    const gap = 4;
    const maxPanelHeight = 240;
    let top = rect.bottom + gap;
    // If panel would overflow viewport bottom, show above trigger
    if (top + maxPanelHeight > window.innerHeight) {
      top = rect.top - maxPanelHeight - gap;
    }
    // Horizontal: prefer left-aligned, but clamp to viewport
    let left = rect.left;
    const estimatedWidth = Math.max(rect.width, dropdownRef.current?.scrollWidth ?? 0);
    if (left + estimatedWidth > window.innerWidth - 20) {
      left = window.innerWidth - estimatedWidth - 20;
    }
    if (left < 20) left = 20;

    return { top, left };
  }, []);

  const openPanel = useCallback(() => {
    setPanelPosition(computePosition());
    setOpen(true);
  }, [computePosition]);

  const closePanel = useCallback(() => {
    setOpen(false);
    setQuery('');
  }, []);

  const selectOption = useCallback(
    (optValue: string) => {
      onChange(optValue);
      closePanel();
    },
    [onChange, closePanel],
  );

  // Close on scroll/resize/outside-click; re-measure position after render
  useEffect(() => {
    if (!open) return;
    // Re-measure after render so we can account for dropdown content width
    requestAnimationFrame(() => setPanelPosition(computePosition()));
    const handleClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node) &&
          dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    const handleScroll = (e: Event) => {
      // 忽略下拉面板内部列表的滚动，只在页面/容器滚动时关闭
      if (dropdownRef.current && dropdownRef.current.contains(e.target as Node)) {
        return;
      }
      setOpen(false);
      setQuery('');
    };
    const handleResize = () => { setOpen(false); setQuery(''); };
    document.addEventListener('mousedown', handleClick);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [open, computePosition]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!open) {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
          e.preventDefault();
          openPanel();
        }
        return;
      }

      switch (e.key) {
        case 'Escape':
          e.preventDefault();
          closePanel();
          break;
        case 'ArrowDown':
          e.preventDefault();
          setActiveIndex((prev) => (prev < filtered.length - 1 ? prev + 1 : prev));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setActiveIndex((prev) => (prev > 0 ? prev - 1 : 0));
          break;
        case 'Enter':
          e.preventDefault();
          if (activeIndex >= 0 && activeIndex < filtered.length) {
            selectOption(filtered[activeIndex].value);
          }
          break;
      }
    },
    [open, filtered, activeIndex, closePanel, selectOption, openPanel],
  );

  // Scroll active item into view
  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const list = dropdownRef.current?.querySelector('ul');
    if (!list) return;
    const item = list.children[activeIndex] as HTMLElement | undefined;
    item?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  const selected = options.find((o) => o.value === value);
  const displayLabel = selected?.label ?? placeholder ?? '请选择';

  return (
    <div ref={containerRef} className="relative inline-block min-w-[160px] max-w-full">
      {/* Trigger */}
      <FocusSafeButton
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => {
          if (open) {
            closePanel();
          } else {
            openPanel();
          }
        }}
        onKeyDown={handleKeyDown}
        className={`flex items-center justify-between w-full text-xs rounded border px-2.5 py-1.5 transition-colors duration-150 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
          open
            ? 'border-blue-500 dark:border-blue-400 ring-1 ring-blue-500/30 dark:ring-blue-400/30'
            : 'border-gray-300 dark:border-gray-600 hover:border-gray-400 dark:hover:border-gray-500'
        } bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200`}
      >
        <span className={`whitespace-nowrap overflow-hidden text-ellipsis ${!selected ? 'text-gray-400 dark:text-gray-500' : ''}`}>
          {displayLabel}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 ml-1.5 shrink-0 text-gray-400 dark:text-gray-500 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </FocusSafeButton>

      {/* Dropdown panel – portal to body to avoid transform ancestor issues */}
      {open && createPortal(
        <div
          ref={dropdownRef}
          className="fixed z-[9999] rounded border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 shadow-lg overflow-hidden"
          style={{
            top: panelPosition.top,
            left: panelPosition.left,
            maxHeight: 240,
            minWidth: triggerWidth || '100%',
            maxWidth: 'calc(100vw - 40px)',
            overflowX: 'hidden',
          }}
          onKeyDown={handleKeyDown}
        >
        {/* Search input */}
        {searchable && (
          <div className="flex items-center gap-1.5 px-2 py-1.5 border-b border-gray-200 dark:border-gray-600">
            <Search className="w-3.5 h-3.5 shrink-0 text-gray-400 dark:text-gray-500" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索..."
              className="flex-1 min-w-0 text-xs bg-transparent outline-none text-gray-700 dark:text-gray-200 placeholder-gray-400 dark:placeholder-gray-500"
            />
          </div>
        )}

        <ul className="overflow-y-auto py-1 max-h-[240px]">
          {filtered.length === 0 ? (
            <li className="px-3 py-2 text-xs text-gray-400 dark:text-gray-500 text-center select-none">
              无匹配结果
            </li>
          ) : (
            filtered.map((o, idx) => {
              const isActive = o.value === value;
              const isHighlighted = idx === activeIndex;
              return (
                <li key={o.value}>
                <FocusSafeButton
                  ref={idx === 0 ? firstOptionRef : undefined}
                  onClick={() => selectOption(o.value)}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`w-full px-3 py-1.5 text-left text-xs cursor-pointer transition-colors duration-100 whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 font-medium'
                      : isHighlighted
                        ? 'bg-gray-100 dark:bg-gray-600 text-gray-700 dark:text-gray-200'
                        : 'text-gray-700 dark:text-gray-200'
                  }`}
                >
                  {o.label}
                </FocusSafeButton>
                </li>
              );
            })
          )}
        </ul>
      </div>,
        document.body
      )}
    </div>
  );
}
