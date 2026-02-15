import { useState, useCallback, useEffect } from 'react'

/**
 * Resizable panel with drag handle.
 * @param {Object} props
 * @param {number} props.defaultWidth - Initial width in px
 * @param {number} props.minWidth - Minimum width in px
 * @param {number} props.maxWidth - Maximum width in px
 * @param {'left'|'right'} props.side - Which side the handle is on (left = resize from right edge of left panel)
 * @param {React.ReactNode} props.children
 * @param {Object} props.style - Additional styles for the panel
 */
export function ResizablePanel({ defaultWidth, minWidth = 180, maxWidth = 800, side = 'left', children, style = {} }) {
  const [width, setWidth] = useState(defaultWidth);
  const [dragging, setDragging] = useState(false);

  const onMouseDown = useCallback((e) => {
    e.preventDefault();
    setDragging(true);
  }, []);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (e) => {
      const delta = side === 'left' ? e.movementX : -e.movementX;
      setWidth((w) => Math.min(maxWidth, Math.max(minWidth, w + delta)));
    };
    const onUp = () => setDragging(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [dragging, minWidth, maxWidth, side]);

  return (
    <div
      style={{
        width,
        flexShrink: 0,
        position: 'relative',
        ...style,
      }}
    >
      {children}
      <div
        onMouseDown={onMouseDown}
        style={{
          position: 'absolute',
          top: 0,
          [side === 'left' ? 'right' : 'left']: -3,
          width: 6,
          height: '100%',
          cursor: 'col-resize',
          zIndex: 10,
          background: dragging ? 'var(--accent)' : 'var(--border)',
          opacity: dragging ? 0.8 : 0.6,
        }}
      />
    </div>
  );
}
