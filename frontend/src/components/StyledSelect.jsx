import React from 'react';
import { createPortal } from 'react-dom';

export function usePopoverMenu(onSelect) {
  const [open, setOpen] = React.useState(false);
  const [mounted, setMounted] = React.useState(false);
  const [pos, setPos] = React.useState({ top: 0, bottom: null, left: 0, originX: 24, minWidth: 200, maxHeight: 320, flipUp: false });
  const btnRef = React.useRef(null);
  const menuRef = React.useRef(null);
  const closeTimerRef = React.useRef(0);

  const motionEnabled = () =>
    typeof document !== 'undefined' &&
    document.documentElement.classList.contains('motion-on') &&
    !(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

  const closeMenu = React.useCallback((restoreFocus = false) => {
    window.clearTimeout(closeTimerRef.current);
    setOpen(false);
    if (motionEnabled()) {
      closeTimerRef.current = window.setTimeout(() => setMounted(false), 170);
    } else {
      setMounted(false);
    }
    if (restoreFocus) btnRef.current?.focus();
  }, []);

  React.useEffect(() => () => window.clearTimeout(closeTimerRef.current), []);

  const toggleOpen = (estWidth = 224) => {
    if (open) {
      closeMenu(false);
      return;
    }
    window.clearTimeout(closeTimerRef.current);
    const r = btnRef.current?.getBoundingClientRect();
    if (r) {
      const w = Math.min(window.innerWidth - 24, Math.max(estWidth, Math.round(r.width)));
      const left = Math.max(12, Math.min(r.left, window.innerWidth - w - 12));
      const spaceBelow = window.innerHeight - r.bottom - 12;
      const spaceAbove = r.top - 12;
      const flipUp = spaceBelow < 230 && spaceAbove > spaceBelow;
      const maxHeight = Math.max(160, Math.min(340, Math.floor((flipUp ? spaceAbove : spaceBelow) - 8)));
      const top = flipUp ? null : Math.max(12, r.bottom + 6);
      const bottom = flipUp ? Math.max(12, window.innerHeight - r.top + 6) : null;
      const originX = Math.max(16, Math.min(w - 16, Math.round(r.left - left + r.width / 2)));
      setPos({ top, bottom, left, originX, minWidth: w, maxHeight, flipUp });
    }
    setMounted(true);
    setOpen(true);
  };

  React.useEffect(() => {
    if (!open) return;
    const onDown = e => {
      if (btnRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
      closeMenu(false);
    };
    const onKey = e => {
      if (e.key === 'Escape') closeMenu(true);
    };
    const onScroll = e => {
      if (menuRef.current?.contains(e.target)) return;
      closeMenu(false);
    };
    const onResize = () => closeMenu(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open, closeMenu]);

  const pick = v => {
    closeMenu(false);
    onSelect(v);
  };

  return { open, mounted, pos, btnRef, menuRef, toggleOpen, closeMenu, pick };
}

export function StyledSelect({
  value,
  options,
  onChange,
  disabled = false,
  ariaLabel,
  menuTitle = 'Pilih opsi',
  dotColors = {},
  variant = 'compact',
  placeholder = 'Pilih opsi',
  searchable = false,
  searchPlaceholder = 'Cari opsi…',
  wide = false,
}) {
  const [query, setQuery] = React.useState('');
  const searchRef = React.useRef(null);
  const { open, mounted, pos, btnRef, menuRef, toggleOpen, pick } = usePopoverMenu(v => {
    setQuery('');
    onChange(v);
  });

  const normalized = React.useMemo(
    () =>
      (options || []).map(opt =>
        opt && typeof opt === 'object'
          ? {
              value: String(opt.value ?? ''),
              label: String(opt.label ?? opt.value ?? ''),
              sub: opt.sub ? String(opt.sub) : '',
            }
          : { value: String(opt), label: String(opt), sub: '' }
      ),
    [options]
  );

  const curVal = String(value ?? '');
  const selectedItem = normalized.find(o => o.value === curVal);
  const displayLabel = selectedItem ? selectedItem.label : curVal || placeholder;
  const isEmptySelection = !curVal;
  const dot = dotColors[curVal];
  const showSearch = searchable || normalized.length > 8;

  React.useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const id = window.setTimeout(() => {
      if (showSearch) searchRef.current?.focus();
      menuRef.current?.querySelector('.t1-col-opt.active')?.scrollIntoView({ block: 'nearest' });
    }, 35);
    return () => window.clearTimeout(id);
  }, [open, showSearch, menuRef]);

  const ql = query.trim().toLowerCase();
  const visibleOpts = ql
    ? normalized.filter(
        o =>
          o.label.toLowerCase().includes(ql) ||
          o.value.toLowerCase().includes(ql) ||
          (o.sub && o.sub.toLowerCase().includes(ql))
      )
    : normalized;

  const menuStyle = {
    left: pos.left + 'px',
    minWidth: pos.minWidth + 'px',
    maxHeight: pos.maxHeight + 'px',
    transformOrigin: pos.originX + 'px ' + (pos.flipUp ? 'bottom' : 'top'),
  };
  if (pos.flipUp && pos.bottom != null) {
    menuStyle.bottom = pos.bottom + 'px';
  } else {
    menuStyle.top = (pos.top ?? 0) + 'px';
  }

  const menu =
    mounted && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            className={
              't1-col-menu t1-select-menu ' +
              (open ? 'is-open' : 'is-closing') +
              (pos.flipUp ? ' flip-up' : '') +
              (wide || variant === 'form' ? ' is-wide' : '')
            }
            style={menuStyle}
            role="listbox"
            aria-label={ariaLabel}
            onClick={e => e.stopPropagation()}
          >
            <div className="t1-col-menu-head">{menuTitle}</div>
            {showSearch && (
              <div className="t1-select-search">
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={'Cari ' + (ariaLabel || menuTitle)}
                />
              </div>
            )}
            <div className="t1-select-list">
              {visibleOpts.length === 0 ? (
                <div className="t1-select-empty">Tidak ditemukan</div>
              ) : (
                visibleOpts.map(opt => {
                  const active = curVal === opt.value;
                  const c = dotColors[opt.value];
                  return (
                    <button
                      key={opt.value === '' ? '__empty__' : opt.value}
                      type="button"
                      role="option"
                      aria-selected={active}
                      className={'t1-col-opt' + (active ? ' active' : '') + (opt.value === 'Wisuda' ? ' is-wisuda' : '')}
                      onClick={() => pick(opt.value)}
                    >
                      <span className="t1-select-opt-label">
                        {c && <span className="t1-select-dot" style={{ background: c }} aria-hidden="true" />}
                        <span className="t1-select-opt-text">
                          <span>{opt.label}</span>
                          {opt.sub && <small className="t1-select-opt-sub">{opt.sub}</small>}
                        </span>
                      </span>
                      {active && <span className="t1-col-check" aria-hidden="true">✓</span>}
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )
      : null;

  const btnCls =
    't1-select-btn' +
    (variant === 'form' ? ' t1-select-form' : variant === 'filter' ? ' t1-select-filter' : '') +
    (open ? ' open' : '') +
    (curVal === 'Wisuda' ? ' is-wisuda' : '') +
    (variant === 'filter' && !isEmptySelection ? ' is-filtered' : '');

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        className={btnCls}
        onClick={e => {
          e.preventDefault();
          if (!disabled) toggleOpen(variant === 'compact' ? 192 : 240);
        }}
      >
        <span className={'t1-select-opt-label' + (variant === 'form' && isEmptySelection ? ' is-placeholder' : '')}>
          {dot && <span className="t1-select-dot" style={{ background: dot }} aria-hidden="true" />}
          <span title={displayLabel}>{displayLabel}</span>
        </span>
        <svg className="t1-col-caret" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>
      {menu}
    </>
  );
}
