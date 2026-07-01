import { useState, useMemo, useCallback } from "react";

export type SortDirection = "asc" | "desc" | null;
export type SortConfig = {
  key: string | null;
  direction: SortDirection;
};

function getNestedValue(obj: any, path: string): any {
  return path.split(".").reduce((current, key) => {
    if (current == null) return null;
    if (Array.isArray(current)) {
      return current.map((item: any) => item[key]).filter((v: any) => v != null)[0] ?? null;
    }
    return current[key];
  }, obj);
}

function loadFromSession<T>(key: string, fallback: T): T {
  try {
    const saved = sessionStorage.getItem(key);
    return saved ? JSON.parse(saved) : fallback;
  } catch {
    return fallback;
  }
}

function saveToSession(key: string, value: any): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

export function useTableSort<T>(
  data: T[],
  initialSortConfig?: { key: string; direction: "asc" | "desc" },
  storageKey?: string,
) {
  const [sortConfig, setSortConfig] = useState<SortConfig>(() => {
    if (storageKey) {
      return loadFromSession<SortConfig>(`sort_${storageKey}`, {
        key: initialSortConfig?.key || null,
        direction: initialSortConfig?.direction || null,
      });
    }
    return {
      key: initialSortConfig?.key || null,
      direction: initialSortConfig?.direction || null,
    };
  });

  const [filters, setFilters] = useState<Record<string, string>>(() => {
    if (storageKey) {
      return loadFromSession<Record<string, string>>(`filter_${storageKey}`, {});
    }
    return {};
  });

  const handleSort = useCallback((key: string) => {
    setSortConfig((prev) => {
      let direction: SortDirection = "asc";
      if (prev.key === key && prev.direction === "asc") {
        direction = "desc";
      } else if (prev.key === key && prev.direction === "desc") {
        direction = null;
        const next = { key: null, direction: null as SortDirection };
        if (storageKey) saveToSession(`sort_${storageKey}`, next);
        return next;
      }
      const next = { key, direction };
      if (storageKey) saveToSession(`sort_${storageKey}`, next);
      return next;
    });
  }, [storageKey]);

  const setFilter = useCallback((key: string, value: string) => {
    setFilters((prev) => {
      const next = { ...prev };
      if (value) {
        next[key] = value;
      } else {
        delete next[key];
      }
      if (storageKey) saveToSession(`filter_${storageKey}`, next);
      return next;
    });
  }, [storageKey]);

  const clearFilters = useCallback(() => {
    setFilters({});
    if (storageKey) saveToSession(`filter_${storageKey}`, {});
  }, [storageKey]);

  const clearSort = useCallback(() => {
    setSortConfig({ key: null, direction: null });
    if (storageKey) saveToSession(`sort_${storageKey}`, { key: null, direction: null });
  }, [storageKey]);

  const filteredData = useMemo(() => {
    const filterKeys = Object.keys(filters);
    if (filterKeys.length === 0) return data;

    return data.filter((item) => {
      return filterKeys.every((key) => {
        const filterValue = filters[key].toLowerCase().trim();
        if (!filterValue) return true;

        const value = getNestedValue(item, key);
        if (value == null) return false;

        if (typeof value === "number") {
          // Support numeric comparisons: >, <, >=, <=, =, range
          const numFilter = parseFloat(filterValue);
          if (isNaN(numFilter)) return String(value).toLowerCase().includes(filterValue);
          // Check for comparison operators
          if (filterValue.startsWith(">=")) return value >= numFilter;
          if (filterValue.startsWith("<=") || filterValue.startsWith("=<")) return value <= numFilter;
          if (filterValue.startsWith(">")) return value > numFilter;
          if (filterValue.startsWith("<")) return value < numFilter;
          if (filterValue.startsWith("=")) return value === numFilter;
          // Check for range: "min-max"
          const rangeMatch = filterValue.match(/^(\d+)\s*-\s*(\d+)$/);
          if (rangeMatch) {
            return value >= parseFloat(rangeMatch[1]) && value <= parseFloat(rangeMatch[2]);
          }
          return String(value).toLowerCase().includes(filterValue);
        }

        if (value instanceof Date) {
          return value.toISOString().toLowerCase().includes(filterValue);
        }

        return String(value).toLowerCase().includes(filterValue);
      });
    });
  }, [data, filters]);

  const sortedData = useMemo(() => {
    if (!sortConfig.key || !sortConfig.direction) {
      return filteredData;
    }

    return [...filteredData].sort((a, b) => {
      const aValue = getNestedValue(a, sortConfig.key!);
      const bValue = getNestedValue(b, sortConfig.key!);

      if (aValue == null && bValue == null) return 0;
      if (aValue == null) return 1;
      if (bValue == null) return -1;

      let aCompare: any = aValue;
      let bCompare: any = bValue;

      if (typeof aValue === "string" && typeof bValue === "string") {
        const comparison = aValue.localeCompare(bValue, undefined, {
          numeric: true,
          sensitivity: "base",
        });
        return sortConfig.direction === "asc" ? comparison : -comparison;
      }

      if (typeof aValue === "number" && typeof bValue === "number") {
        return sortConfig.direction === "asc"
          ? aValue - bValue
          : bValue - aValue;
      }

      const aStr = String(aCompare);
      const bStr = String(bCompare);
      const comparison = aStr.localeCompare(bStr, undefined, {
        numeric: true,
        sensitivity: "base",
      });
      return sortConfig.direction === "asc" ? comparison : -comparison;
    });
  }, [filteredData, sortConfig]);

  const getSortIcon = useCallback((key: string) => {
    if (sortConfig.key !== key) return null;
    return sortConfig.direction === "asc" ? "\u2191" : "\u2193";
  }, [sortConfig]);

  const getSortClass = useCallback((_key: string) => {
    return "cursor-pointer select-none hover:text-gray-700";
  }, []);

  const activeFilterCount = Object.keys(filters).length;

  return {
    sortedData,
    handleSort,
    sortConfig,
    filters,
    setFilter,
    clearFilters,
    clearSort,
    getSortIcon,
    getSortClass,
    activeFilterCount,
  };
}
