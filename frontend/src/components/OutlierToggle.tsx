import React, { useState, useEffect } from 'react';
import { useUserPreferences } from '../context/UserPreferencesContext';

interface OutlierToggleProps {
  /** Optional initial override value */
  override?: boolean;
  /** Callback when user changes the toggle */
  onChange?: (value: boolean) => void;
}

export const OutlierToggle: React.FC<OutlierToggleProps> = ({ override, onChange }) => {
  const { preferences, setPreferences } = useUserPreferences();
  const [local, setLocal] = useState<boolean>(
    typeof override === 'boolean' ? override : preferences.excludeOutliers,
  );

  // Sync local state with global if no override provided
  useEffect(() => {
    if (typeof override !== 'boolean') {
      setLocal(preferences.excludeOutliers);
    }
  }, [preferences.excludeOutliers, override]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.checked;
    setLocal(value);
    // Update global if not overridden locally
    if (typeof override !== 'boolean') {
      setPreferences((prev) => ({ ...prev, excludeOutliers: value }));
    }
    if (onChange) onChange(value);
  };

  return (
    <label className="flex items-center space-x-2 text-sm text-gray-600">
      <input
        type="checkbox"
        checked={local}
        onChange={handleChange}
        className="form-checkbox h-4 w-4 text-indigo-600"
      />
      <span>Exclude calls > 10 min from averages</span>
    </label>
  );
};
