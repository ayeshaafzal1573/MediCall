import React, { MouseEvent, useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Filter } from "lucide-react";

type Item = {
  id: string;
  name?: string;
  displayName?: string;
  roomNumber?: string;
};

type UniversalDropdownProps = {
  label: string;
  items: Item[];
  selected: string[];
  onChange: (ids: string[]) => void;
  multiple?: boolean;
  disabled?: boolean;
  className?: string;
  formatItemLabel?: (item: Item) => string;
};

const dropdownButtonClass =
  "flex min-h-[42px] w-full items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-2xs transition-all duration-200 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#4F90C0]/30 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400";

export const UniversalDropdown: React.FC<UniversalDropdownProps> = ({
  label,
  items,
  selected,
  onChange,
  multiple = true,
  disabled = false,
  className = "",
  formatItemLabel,
}) => {
  const [open, setOpen] = useState(false);
  const [tempSelected, setTempSelected] = useState<string[]>(selected);
  const rootRef = useRef<HTMLDivElement>(null);

  // Sync tempSelected with the committed selection whenever the dropdown opens
  useEffect(() => {
    if (open) {
      setTempSelected(selected);
    }
  }, [open]);

  const close = () => setOpen(false);
  const isSelected = (id: string) => tempSelected.includes(id);

  const getLabel = (item: Item) =>
    formatItemLabel?.(item) ||
    item.name ||
    item.displayName ||
    item.roomNumber ||
    item.id;

  const captureScroll = () => {
    const containers: Array<{ element: HTMLElement; top: number; left: number }> = [];
    let node = rootRef.current?.parentElement;

    while (node) {
      const styles = window.getComputedStyle(node);
      const canScroll =
        /(auto|scroll)/.test(styles.overflowY) ||
        /(auto|scroll)/.test(styles.overflowX);

      if (canScroll) {
        containers.push({
          element: node,
          top: node.scrollTop,
          left: node.scrollLeft,
        });
      }

      node = node.parentElement;
    }

    return {
      windowX: window.scrollX,
      windowY: window.scrollY,
      containers,
    };
  };

  const restoreScroll = (snapshot: ReturnType<typeof captureScroll>) => {
    snapshot.containers.forEach(({ element, top, left }) => {
      element.scrollTop = top;
      element.scrollLeft = left;
    });
    window.scrollTo(snapshot.windowX, snapshot.windowY);
  };

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (
        rootRef.current &&
        !rootRef.current.contains(event.target as Node)
      ) {
        close();
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  const handleItem = (event: MouseEvent, id: string) => {
    event.preventDefault();
    event.stopPropagation();
    const scrollSnapshot = captureScroll();

    if (multiple) {
      // Buffer the change in tempSelected — do NOT call onChange yet
      setTempSelected((prev) =>
        prev.includes(id)
          ? prev.filter((selectedId) => selectedId !== id)
          : [...prev, id],
      );
      window.requestAnimationFrame(() => restoreScroll(scrollSnapshot));
      return;
    }

    // Single-select: apply immediately and close
    onChange([id]);
    close();
    window.requestAnimationFrame(() => restoreScroll(scrollSnapshot));
  };

  const summary = () => {
    // Always reflect the committed (parent) selection in the button label
    if (selected.length === 0) return `All ${label}s`;
    if (selected.length === 1) {
      const item = items.find((candidate) => candidate.id === selected[0]);
      return `${label}: ${getLabel(item || { id: selected[0] })}`;
    }
    return `${selected.length} ${label}s`;
  };

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        onMouseDown={(event) => {
          event.preventDefault();
          setOpen((prev) => !prev);
        }}
        disabled={disabled}
        className={dropdownButtonClass}
      >
        <Filter className="h-4 w-4 text-slate-400" />
        <span className="flex-1 truncate text-left" title={summary()}>
          {summary()}
        </span>
        {selected.length > 0 && (
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#4F90C0] text-[10px] font-bold text-white">
            {selected.length}
          </span>
        )}
        <ChevronDown
          className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && !disabled && (
        <div className="absolute right-0 z-[10000] mt-2 w-64 overflow-hidden rounded-2xl border border-slate-100 bg-white py-3 shadow-xl">
          <div className="mb-2 flex items-center justify-between border-b border-slate-50 px-4 pb-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Select {label}s
            </span>
            {tempSelected.length > 0 && (
              <button
                type="button"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  setTempSelected([]);
                }}
                className="text-xs font-semibold text-red-500 transition-colors hover:text-red-600"
              >
                Clear All
              </button>
            )}
          </div>

          <div className="min-h-[120px] max-h-60 space-y-0.5 overflow-y-auto px-2">
            {items.map((item) => {
              const selectedItem = isSelected(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseDown={(event) => handleItem(event, item.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors ${
                    selectedItem
                      ? "bg-blue-50/70 font-semibold text-blue-800"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-md border transition-colors ${
                        selectedItem
                          ? "border-[#4F90C0] bg-[#4F90C0]"
                          : "border-slate-300 bg-white"
                      }`}
                    >
                      {selectedItem && (
                        <Check className="h-3 w-3 text-white stroke-[3.5]" />
                      )}
                    </div>
                    <span className="truncate">{getLabel(item)}</span>
                  </div>
                </button>
              );
            })}

            {items.length === 0 && (
              <div className="py-4 text-center text-xs text-slate-400">
                No {label}s found
              </div>
            )}
          </div>

          <div className="mt-2 flex gap-2 border-t border-slate-100 px-3 pt-3">
            <button
              type="button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setTempSelected(items.map((item) => item.id));
              }}
              className="flex-1 rounded-xl bg-blue-50/50 px-3 py-2 text-xs font-bold text-[#4F90C0] transition-colors hover:bg-blue-50"
            >
              Select All
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                // Commit the buffered selection and close
                onChange(tempSelected);
                close();
              }}
              className="flex-1 rounded-xl bg-[#4F90C0] px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-[#4F90C0]/90"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
