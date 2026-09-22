import React, { useEffect, useState } from "react";
import { useUserPreferences } from "../context/UserPreferencesContext";

interface OutlierToggleProps {
  override?: boolean;
  onChange?: (value: boolean) => void;
}

export const OutlierToggle: React.FC<OutlierToggleProps> = ({
  override,
  onChange,
}) => {
  const { preferences, setPreferences } = useUserPreferences();
  const [local, setLocal] = useState<boolean>(
    typeof override === "boolean" ? override : preferences.excludeOutliers,
  );

  useEffect(() => {
    if (typeof override !== "boolean") {
      setLocal(preferences.excludeOutliers);
    }
  }, [preferences.excludeOutliers, override]);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.checked;
    setLocal(value);
    if (typeof override !== "boolean") {
      setPreferences((prev) => ({ ...prev, excludeOutliers: value }));
    }
    onChange?.(value);
  };

  return (
    <label className="flex items-center space-x-2 text-sm text-slate-600">
      <input
        type="checkbox"
        checked={local}
        onChange={handleChange}
        className="h-4 w-4 rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
      />
      <span>Exclude calls &gt; 10 min from averages</span>
    </label>
  );
};
