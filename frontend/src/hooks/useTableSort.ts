import { useState, useMemo } from "react";

export type SortDirection = "asc" | "desc" | null;
export type SortConfig<T> = {
  key: keyof T | null;
  direction: SortDirection;
};

export function useTableSort<T>(
  data: T[],
  initialSortConfig?: { key: keyof T; direction: "asc" | "desc" },
) {
  const [sortConfig, setSortConfig] = useState<SortConfig<T>>({
    key: initialSortConfig?.key || null,
    direction: initialSortConfig?.direction || null,
  });

  const handleSort = (key: keyof T) => {
    let direction: SortDirection = "asc";

    if (sortConfig.key === key && sortConfig.direction === "asc") {
      direction = "desc";
    } else if (sortConfig.key === key && sortConfig.direction === "desc") {
      direction = null;
      setSortConfig({ key: null, direction: null });
      return;
    }

    setSortConfig({ key, direction });
  };

  const sortedData = useMemo(() => {
    if (!sortConfig.key || !sortConfig.direction) {
      return data;
    }

    return [...data].sort((a, b) => {
      const aValue = a[sortConfig.key!];
      const bValue = b[sortConfig.key!];

      // Handle null/undefined values
      if (aValue == null && bValue == null) return 0;
      if (aValue == null) return 1;
      if (bValue == null) return -1;

      // Handle nested objects (e.g., user.name)
      let aCompare: any = aValue;
      let bCompare: any = bValue;

      // If it's an object with common properties, try to extract a comparable value
      if (typeof aValue === "object" && aValue !== null) {
        if ("name" in aValue) {
          aCompare = (aValue as any).name;
          bCompare = (bValue as any).name;
        } else if ("email" in aValue) {
          aCompare = (aValue as any).email;
          bCompare = (bValue as any).email;
        }
      }

      // Compare values
      if (typeof aCompare === "string" && typeof bCompare === "string") {
        const comparison = aCompare.localeCompare(bCompare, undefined, {
          numeric: true,
          sensitivity: "base",
        });
        return sortConfig.direction === "asc" ? comparison : -comparison;
      }

      if (typeof aCompare === "number" && typeof bCompare === "number") {
        return sortConfig.direction === "asc"
          ? aCompare - bCompare
          : bCompare - aCompare;
      }

      if (aCompare instanceof Date && bCompare instanceof Date) {
        return sortConfig.direction === "asc"
          ? aCompare.getTime() - bCompare.getTime()
          : bCompare.getTime() - aCompare.getTime();
      }

      // Fallback to string comparison
      const aStr = String(aCompare);
      const bStr = String(bCompare);
      const comparison = aStr.localeCompare(bStr, undefined, {
        numeric: true,
        sensitivity: "base",
      });
      return sortConfig.direction === "asc" ? comparison : -comparison;
    });
  }, [data, sortConfig]);

  const getSortIcon = (key: keyof T) => {
    if (sortConfig.key !== key) {
      return null; // No icon when not sorted
    }
    return sortConfig.direction === "asc" ? "↑" : "↓";
  };

  const getSortClass = (key: keyof T) => {
    if (sortConfig.key === key) {
      return "cursor-pointer select-none hover:text-gray-700";
    }
    return "cursor-pointer select-none hover:text-gray-700";
  };

  return {
    sortedData,
    handleSort,
    sortConfig,
    getSortIcon,
    getSortClass,
  };
}
