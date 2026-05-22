import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";

export interface DropdownOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface SearchableDropdownProps {
  options: DropdownOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  emptyMessage?: string;
  allowClear?: boolean;
}

const SearchableDropdown: React.FC<SearchableDropdownProps> = ({
  options,
  value,
  onChange,
  placeholder = "Select...",
  disabled = false,
  className = "",
  emptyMessage = "No options found",
  allowClear = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const [listStyle, setListStyle] = useState<React.CSSProperties>({});
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedOption = options.find((option) => option.value === value);
  const filteredOptions = options.filter(
    (option) =>
      option.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
      option.sublabel?.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const captureScroll = () => {
    const containers: Array<{ element: HTMLElement; top: number; left: number }> = [];
    let node = containerRef.current?.parentElement;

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

  const updateMenuPosition = () => {
    if (!containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    const availableBelow = window.innerHeight - rect.bottom - 12;
    const availableAbove = rect.top - 12;
    const openAbove = availableBelow < 260 && availableAbove > availableBelow;
    const availableSpace = openAbove ? availableAbove : availableBelow;
    const menuMaxHeight = Math.max(180, Math.min(320, availableSpace));

    setMenuStyle({
      left: rect.left,
      top: openAbove
        ? Math.max(8, rect.top - menuMaxHeight - 8)
        : rect.bottom + 8,
      width: rect.width,
      maxHeight: menuMaxHeight,
    });
    setListStyle({
      maxHeight: Math.max(96, menuMaxHeight - 76),
    });
  };

  useEffect(() => {
    if (!isOpen) return;

    updateMenuPosition();

    const handlePointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setSearchQuery("");
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        setSearchQuery("");
      }
    };

    window.addEventListener("resize", updateMenuPosition);
    window.addEventListener("scroll", updateMenuPosition, true);
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);

    const scrollSnapshot = captureScroll();
    window.setTimeout(() => {
      inputRef.current?.focus({ preventScroll: true });
      restoreScroll(scrollSnapshot);
    }, 0);

    return () => {
      window.removeEventListener("resize", updateMenuPosition);
      window.removeEventListener("scroll", updateMenuPosition, true);
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen]);

  const handleSelect = (optionValue: string) => {
    const scrollSnapshot = captureScroll();
    onChange(optionValue);
    setIsOpen(false);
    setSearchQuery("");
    window.requestAnimationFrame(() => restoreScroll(scrollSnapshot));
  };

  const handleClear = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    onChange("");
    setSearchQuery("");
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onMouseDown={(event) => {
          event.preventDefault();
          if (!disabled) setIsOpen(!isOpen);
        }}
        disabled={disabled}
        className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-left text-sm font-semibold text-slate-700 shadow-2xs transition-all duration-200 ${
          disabled
            ? "cursor-not-allowed bg-slate-50 text-slate-400"
            : "cursor-pointer hover:bg-slate-50"
        } ${isOpen ? "ring-2 ring-[#4F90C0]/30" : ""}`}
      >
        <div className="flex-1 truncate">
          {selectedOption ? (
            <div>
              <span>{selectedOption.label}</span>
              {selectedOption.sublabel && (
                <span className="ml-1 text-sm text-slate-400">
                  {selectedOption.sublabel}
                </span>
              )}
            </div>
          ) : (
            <span className="text-slate-400">{placeholder}</span>
          )}
        </div>
        <div className="ml-2 flex items-center gap-1">
          {allowClear && value && !disabled && (
            <X
              className="h-4 w-4 text-slate-400 hover:text-slate-600"
              onMouseDown={handleClear}
            />
          )}
          <ChevronDown
            className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${
              isOpen ? "rotate-180" : ""
            }`}
          />
        </div>
      </button>

      {isOpen && !disabled && (
        <div
          className="fixed z-[10000] overflow-hidden rounded-2xl border border-slate-100 bg-white py-3 shadow-xl"
          style={menuStyle}
        >
          <div className="border-b border-slate-50 px-3 pb-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                ref={inputRef}
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search..."
                className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-sm outline-none transition-all focus:border-[#4F90C0] focus:ring-2 focus:ring-[#4F90C0]/20"
              />
            </div>
          </div>

          <div
            className="min-h-[120px] space-y-0.5 overflow-y-auto px-2 pt-2"
            style={listStyle}
          >
            {filteredOptions.length > 0 ? (
              filteredOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onMouseDown={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    handleSelect(option.value);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors ${
                    option.value === value
                      ? "bg-blue-50/70 font-semibold text-blue-800"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <div className="min-w-0 truncate">
                    <span>{option.label}</span>
                    {option.sublabel && (
                      <span className="ml-1 text-xs text-slate-400">
                        {option.sublabel}
                      </span>
                    )}
                  </div>
                  {option.value === value && (
                    <Check className="h-4 w-4 shrink-0 text-[#4F90C0] stroke-[3]" />
                  )}
                </button>
              ))
            ) : (
              <div className="px-3 py-4 text-center text-xs text-slate-400">
                {emptyMessage}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SearchableDropdown;
