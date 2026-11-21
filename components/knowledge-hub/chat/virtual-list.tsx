// @ts-nocheck
"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState
} from "react";

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

const VirtualRow = forwardRef(function VirtualRow(
  { index, start, onMeasure, children },
  ref
) {
  const nodeRef = useRef(null);

  const assignRef = useCallback(
    (node) => {
      nodeRef.current = node;
      if (typeof ref === "function") {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [ref]
  );

  useEffect(() => {
    const node = nodeRef.current;
    if (!node) return undefined;

    let frameId = 0;
    const measure = () => {
      const nextHeight = Math.ceil(node.getBoundingClientRect().height);
      if (nextHeight > 0) {
        onMeasure(index, nextHeight);
      }
    };

    measure();

    if (typeof ResizeObserver === "undefined") {
      return undefined;
    }

    const observer = new ResizeObserver(() => {
      window.cancelAnimationFrame(frameId);
      frameId = window.requestAnimationFrame(measure);
    });

    observer.observe(node);

    return () => {
      window.cancelAnimationFrame(frameId);
      observer.disconnect();
    };
  }, [index, onMeasure]);

  return (
    <div
      ref={assignRef}
      className="virtual-row"
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: "100%",
        transform: `translateY(${start}px)`
      }}
    >
      {children}
    </div>
  );
});

export const VirtualList = forwardRef(function VirtualList(
  {
    items,
    estimateSize,
    overscan = 4,
    viewportClassName = "",
    contentClassName = "",
    emptyState = null,
    getItemKey,
    renderItem,
    onScrollStateChange
  },
  ref
) {
  const scrollRef = useRef(null);
  const sizeMapRef = useRef(new Map());
  const [scrollState, setScrollState] = useState({
    offset: 0,
    viewportSize: 0
  });
  const [sizeVersion, setSizeVersion] = useState(0);

  const itemCount = items.length;

  const measurements = useMemo(() => {
    void sizeVersion;
    const ranges = [];
    let totalSize = 0;

    for (let index = 0; index < itemCount; index += 1) {
      const size =
        sizeMapRef.current.get(index) ??
        Number(estimateSize(index, items[index]));
      ranges.push({
        index,
        start: totalSize,
        size,
        end: totalSize + size
      });
      totalSize += size;
    }

    return {
      totalSize,
      ranges
    };
  }, [estimateSize, itemCount, items, sizeVersion]);

  const visibleItems = useMemo(() => {
    if (!itemCount) return [];

    const viewportEnd = scrollState.offset + scrollState.viewportSize;
    let startIndex = 0;
    let endIndex = itemCount - 1;

    while (
      startIndex < itemCount &&
      measurements.ranges[startIndex].end < scrollState.offset
    ) {
      startIndex += 1;
    }

    while (
      endIndex > startIndex &&
      measurements.ranges[endIndex].start > viewportEnd
    ) {
      endIndex -= 1;
    }

    const from = clamp(startIndex - overscan, 0, itemCount - 1);
    const to = clamp(endIndex + overscan, from, itemCount - 1);

    return measurements.ranges.slice(from, to + 1);
  }, [
    itemCount,
    measurements.ranges,
    overscan,
    scrollState.offset,
    scrollState.viewportSize
  ]);

  const syncScrollState = useCallback(() => {
    const node = scrollRef.current;
    if (!node) return;
    setScrollState({
      offset: node.scrollTop,
      viewportSize: node.clientHeight
    });
  }, []);

  useEffect(() => {
    syncScrollState();
  }, [syncScrollState, itemCount]);

  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return undefined;

    syncScrollState();

    const handleScroll = () => {
      syncScrollState();
      if (onScrollStateChange) {
        const distanceFromBottom =
          node.scrollHeight - node.scrollTop - node.clientHeight;
        onScrollStateChange({
          scrollTop: node.scrollTop,
          scrollHeight: node.scrollHeight,
          clientHeight: node.clientHeight,
          distanceFromBottom
        });
      }
    };

    node.addEventListener("scroll", handleScroll, { passive: true });

    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            syncScrollState();
          });
    observer?.observe(node);

    return () => {
      node.removeEventListener("scroll", handleScroll);
      observer?.disconnect();
    };
  }, [onScrollStateChange, syncScrollState]);

  const handleMeasure = useCallback((index, height) => {
    const currentHeight = sizeMapRef.current.get(index);
    if (currentHeight === height) return;
    sizeMapRef.current.set(index, height);
    setSizeVersion((value) => value + 1);
  }, []);

  const scrollToOffset = useCallback(
    (offset) => {
      const node = scrollRef.current;
      if (!node) return;
      node.scrollTop = Math.max(offset, 0);
      syncScrollState();
    },
    [syncScrollState]
  );

  const scrollToIndex = useCallback(
    (index, align = "start") => {
      const node = scrollRef.current;
      if (!node || !measurements.ranges.length) return;

      const safeIndex = clamp(index, 0, measurements.ranges.length - 1);
      const target = measurements.ranges[safeIndex];
      let nextOffset = target.start;

      if (align === "end") {
        nextOffset = target.end - node.clientHeight;
      } else if (align === "center") {
        nextOffset = target.start - node.clientHeight / 2 + target.size / 2;
      }

      scrollToOffset(nextOffset);
    },
    [measurements.ranges, scrollToOffset]
  );

  useImperativeHandle(
    ref,
    () => ({
      getScrollElement: () => scrollRef.current,
      scrollToIndex,
      scrollToOffset
    }),
    [scrollToIndex, scrollToOffset]
  );

  if (!itemCount) {
    return emptyState;
  }

  return (
    <div
      ref={scrollRef}
      className={`virtual-scroll ${viewportClassName}`.trim()}
    >
      <div
        className={`virtual-content ${contentClassName}`.trim()}
        style={{
          height: `${measurements.totalSize}px`,
          position: "relative"
        }}
      >
        {visibleItems.map((virtualItem) => {
          const item = items[virtualItem.index];
          return (
            <VirtualRow
              key={
                getItemKey
                  ? getItemKey(item, virtualItem.index)
                  : virtualItem.index
              }
              index={virtualItem.index}
              start={virtualItem.start}
              onMeasure={handleMeasure}
            >
              {renderItem(item, virtualItem.index)}
            </VirtualRow>
          );
        })}
      </div>
    </div>
  );
});
