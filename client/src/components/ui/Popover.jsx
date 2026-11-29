import { useCallback, useRef, useState } from 'react';
import { useDismiss } from '../../hooks/useDismiss';
import { cn } from '../../utils/cn';

// Anchored panel that closes on outside click or Escape.
// `renderTrigger({ open, toggle })` draws the button; `children` may be a
// function receiving `{ close }`.
export default function Popover({ renderTrigger, children, panelClassName }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const close = useCallback((event) => {
    setOpen(false);
    if (event?.reason === 'escape') requestAnimationFrame(() => ref.current?.querySelector('button')?.focus());
  }, []);
  useDismiss(ref, close, open);

  return (
    <div ref={ref} className="relative">
      {renderTrigger({ open, toggle: () => setOpen((value) => !value) })}
      {open && (
        <div
          className={cn(
            'fixed inset-x-4 top-[8.5rem] z-50 max-h-[calc(100dvh-10rem)] animate-pop overflow-y-auto rounded-2xl border border-line bg-surface shadow-xl max-sm:w-auto sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2',
            panelClassName,
          )}
        >
          {typeof children === 'function' ? children({ close }) : children}
        </div>
      )}
    </div>
  );
}
