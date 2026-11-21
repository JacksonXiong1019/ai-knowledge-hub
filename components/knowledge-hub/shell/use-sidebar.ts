import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import {
  DEFAULT_SIDEBAR_WIDTH,
  MAX_SIDEBAR_WIDTH,
  MIN_SIDEBAR_WIDTH,
  SIDEBAR_STORAGE_KEY,
  SIDEBAR_WIDTH_STORAGE_KEY
} from "../shared/routes";

function clampWidth(width: number) {
  const max = Math.min(
    MAX_SIDEBAR_WIDTH,
    Math.max(MIN_SIDEBAR_WIDTH, window.innerWidth - 360)
  );
  return Math.min(max, Math.max(MIN_SIDEBAR_WIDTH, Math.round(width)));
}

function storePreference(key: string, value: number | boolean) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {}
}

export function useKnowledgeHubSidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const [width, setWidth] = useState<number>(DEFAULT_SIDEBAR_WIDTH);
  const [resizing, setResizing] = useState(false);
  const drag = useRef({ startX: 0, startWidth: DEFAULT_SIDEBAR_WIDTH });
  const searchFormRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      try {
        setCollapsed(
          window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true"
        );
        const stored = Number(
          window.localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY)
        );
        if (Number.isFinite(stored) && stored > 0) setWidth(clampWidth(stored));
      } catch {}
      setWidth((current) => clampWidth(current));
    });
    function onResize() {
      setWidth((current) => clampWidth(current));
    }
    window.addEventListener("resize", onResize);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  function changeCollapsed(next: boolean) {
    setCollapsed(next);
    storePreference(SIDEBAR_STORAGE_KEY, next);
  }

  useEffect(() => {
    if (!resizing) return;
    const { startX, startWidth } = drag.current;
    const { cursor, userSelect } = document.body.style;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    let nextWidth = startWidth;

    function onMove(event: globalThis.PointerEvent) {
      nextWidth = clampWidth(startWidth + event.clientX - startX);
      setWidth(nextWidth);
    }
    function stop() {
      storePreference(SIDEBAR_WIDTH_STORAGE_KEY, nextWidth);
      setResizing(false);
    }

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      document.body.style.cursor = cursor;
      document.body.style.userSelect = userSelect;
    };
  }, [resizing]);

  function startResize(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || collapsed) return;
    drag.current = { startX: event.clientX, startWidth: width };
    setResizing(true);
  }

  function resizeWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    const widths = {
      ArrowLeft: width - 16,
      ArrowRight: width + 16,
      Home: MIN_SIDEBAR_WIDTH,
      End: MAX_SIDEBAR_WIDTH
    };
    const requested = widths[event.key as keyof typeof widths];
    if (typeof requested !== "number") return;
    event.preventDefault();
    const next = clampWidth(requested);
    setWidth(next);
    storePreference(SIDEBAR_WIDTH_STORAGE_KEY, next);
  }

  function focusSearch() {
    if (collapsed) changeCollapsed(false);
    window.requestAnimationFrame(() => {
      searchFormRef.current?.querySelector("input")?.focus();
    });
  }

  return {
    collapsed,
    width,
    resizing,
    toggle: () => changeCollapsed(!collapsed),
    searchFormRef,
    focusSearch,
    startResize,
    resizeWithKeyboard
  };
}
