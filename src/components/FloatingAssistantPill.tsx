import React, { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';

interface FloatingAssistantPillProps {
  avoidBottomComposer?: boolean;
  onOpen: () => void;
}

interface PillPosition {
  x: number;
  y: number;
}

const BUTTON_HEIGHT = 48;
const COLLAPSED_WIDTH = 48;
const EXPANDED_WIDTH = 212;
const EDGE_MARGIN = 10;

function getDefaultPosition(avoidBottomComposer: boolean): PillPosition {
  if (typeof window === 'undefined') {
    return { x: 14, y: 500 };
  }
  const isDesktop = window.innerWidth >= 1024;
  const defaultX = isDesktop ? 256 : 14;
  const bottomOffset = isDesktop ? 76 : avoidBottomComposer ? 196 : 132;
  const defaultY = Math.max(
    EDGE_MARGIN,
    window.innerHeight - bottomOffset
  );
  return { x: defaultX, y: defaultY };
}

function clampPosition(
  pos: PillPosition,
  isExpanded: boolean
): PillPosition {
  if (typeof window === 'undefined') return pos;
  const width = isExpanded ? EXPANDED_WIDTH : COLLAPSED_WIDTH;
  const maxX = Math.max(EDGE_MARGIN, window.innerWidth - width - EDGE_MARGIN);
  const maxY = Math.max(
    EDGE_MARGIN,
    window.innerHeight - BUTTON_HEIGHT - EDGE_MARGIN
  );
  return {
    x: Math.min(Math.max(EDGE_MARGIN, pos.x), maxX),
    y: Math.min(Math.max(EDGE_MARGIN, pos.y), maxY),
  };
}

export const FloatingAssistantPill: React.FC<FloatingAssistantPillProps> = ({
  avoidBottomComposer = false,
  onOpen,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [hasDragged, setHasDragged] = useState(false);
  const [pos, setPos] = useState<PillPosition>(() =>
    getDefaultPosition(avoidBottomComposer)
  );

  const containerRef = useRef<HTMLDivElement | null>(null);
  const wasDraggedRef = useRef(false);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  // Adjust default non-dragged position when switching tabs (e.g. mobile chat composer) or resizing
  useEffect(() => {
    const syncPosition = () => {
      setPos((prev) => {
        if (!hasDragged) {
          return clampPosition(
            getDefaultPosition(avoidBottomComposer),
            expanded
          );
        }
        return clampPosition(prev, expanded);
      });
    };

    syncPosition();
    window.addEventListener('resize', syncPosition);
    return () => window.removeEventListener('resize', syncPosition);
  }, [avoidBottomComposer, hasDragged, expanded]);

  // Collapse when user taps anywhere outside the pill
  useEffect(() => {
    if (!expanded) return;

    const handleOutsidePointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setExpanded(false);
      }
    };

    document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointerDown);
    };
  }, [expanded]);

  // Global drag listeners for smooth touch & mouse dragging anywhere on screen
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const state = dragStateRef.current;
      if (!state || e.pointerId !== state.pointerId) return;

      const dx = e.clientX - state.startX;
      const dy = e.clientY - state.startY;
      if (!state.moved && Math.hypot(dx, dy) > 6) {
        state.moved = true;
        wasDraggedRef.current = true;
        setHasDragged(true);
        setDragging(true);
      }

      if (state.moved) {
        setPos(
          clampPosition(
            {
              x: state.originX + dx,
              y: state.originY + dy,
            },
            expanded
          )
        );
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const state = dragStateRef.current;
      if (!state || e.pointerId !== state.pointerId) return;
      const didMove = state.moved;
      dragStateRef.current = null;
      setDragging(false);

      if (didMove) {
        window.setTimeout(() => {
          wasDraggedRef.current = false;
        }, 0);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [expanded]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    wasDraggedRef.current = false;
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: pos.x,
      originY: pos.y,
      moved: false,
    };
  };

  const handleSparkleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (wasDraggedRef.current) return;
    setExpanded((prev) => !prev);
  };

  const handleOpenChatClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (wasDraggedRef.current || !expanded) return;
    setExpanded(false);
    onOpen();
  };

  const renderPos = clampPosition(pos, expanded);

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      style={{ left: `${renderPos.x}px`, top: `${renderPos.y}px` }}
      className={`fixed z-40 touch-none select-none inline-flex items-center rounded-full bg-gradient-to-tr from-[#6366f1] via-[#8b5cf6] to-[#3b82f6] p-1 text-white shadow-xl shadow-indigo-500/35 border border-white/25 transition-[transform,box-shadow] duration-200 ${
        dragging ? 'cursor-grabbing scale-105' : 'cursor-grab'
      }`}
    >
      <button
        type="button"
        onClick={handleSparkleClick}
        aria-label={
          expanded
            ? 'Collapse SHALOMG Assistant button'
            : 'Expand SHALOMG Assistant button'
        }
        aria-expanded={expanded}
        title="SHALOMG Assistant"
        className="w-10 h-10 rounded-full bg-[#090d14]/85 hover:bg-[#090d14] flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95"
      >
        <Sparkles className="w-5 h-5 text-indigo-200" />
      </button>

      <button
        type="button"
        onClick={handleOpenChatClick}
        tabIndex={expanded ? 0 : -1}
        aria-hidden={!expanded}
        aria-label="Open SHALOMG Assistant chat"
        className={`overflow-hidden flex items-center whitespace-nowrap text-xs font-extrabold tracking-tight text-white transition-all duration-300 ease-out cursor-pointer ${
          expanded
            ? 'max-w-[170px] opacity-100 pl-2 pr-3.5 py-2'
            : 'max-w-0 opacity-0 pl-0 pr-0 py-0 pointer-events-none'
        }`}
      >
        <span>SHALOMG Assistant</span>
      </button>
    </div>
  );
};
