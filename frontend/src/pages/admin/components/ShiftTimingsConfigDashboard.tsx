import React, { useState, useEffect } from "react";
import { Clock, Edit, Trash2, UserPlus, X, Save, Upload, Activity } from "lucide-react";
import { apiService } from "../../../services/api";
import { useAuth } from "../../auth/hooks/useAuth";
import Toast from "../../../components/Toast";

const ShiftTimingsConfigDashboard: React.FC = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  // Shift Timings state
  const [shiftTimings, setShiftTimings] = useState({
    morningStart: "08:30",
    morningEnd: "14:30",
    eveningStart: "14:30",
    eveningEnd: "20:30",
    nightStart: "20:30",
    nightEnd: "08:30",
  });

  // LED Indicator Config state
  const [ledConfigs, setLedConfigs] = useState<any[]>([]);
  const [showLEDConfigModal, setShowLEDConfigModal] = useState(false);
  const [showLEDDeleteModal, setShowLEDDeleteModal] = useState(false);
  const [editingLEDConfig, setEditingLEDConfig] = useState<any | null>(null);
  const [ledConfigToDelete, setLedConfigToDelete] = useState<string | null>(
    null,
  );
  const [ledConfigFormData, setLedConfigFormData] = useState({
    name: "",
    greenThreshold: 5,
    orangeThreshold: 10,
    description: "",
    isActive: false,
  });

  // Notification Config state
  const [notificationConfig, setNotificationConfig] = useState<any>(null);
  const [notifFormData, setNotifFormData] = useState({
    useCustomTune: false,
    customTunePath: "",
    playDuration: 10,
    playMode: "LOOP",
  });

  // LED Dashboard View Mode state
  const [dashboardViewMode, setDashboardViewMode] = useState("ward");
  const [viewModeSaving, setViewModeSaving] = useState(false);

  // Outlier Threshold state
  const [thresholdValue, setThresholdValue] = useState("600");
  const [thresholdSaving, setThresholdSaving] = useState(false);

  // Response Time Threshold state
  const [responseThresholdValue, setResponseThresholdValue] = useState("300");
  const [responseThresholdSaving, setResponseThresholdSaving] = useState(false);

  useEffect(() => {
    fetchShiftTimings();
    fetchLEDConfigs();
    fetchNotifConfig();
    fetchThreshold();
    fetchResponseThreshold();
    fetchDashboardViewMode();
  }, []);

  const fetchShiftTimings = async () => {
    try {
      setLoading(true);
      const response = await apiService.getShiftTimings();
      setShiftTimings(response.timings);
    } catch (error) {
      console.error("Error fetching shift timings:", error);
      showToastNotification("Failed to fetch shift timings", "error");
    } finally {
      setLoading(false);
    }
  };

  const fetchLEDConfigs = async () => {
    try {
      const response = await apiService.getLEDIndicatorConfigs();
      setLedConfigs(response.configs);
    } catch (error) {
      console.error("Error fetching LED indicator configs:", error);
    }
  };

  const fetchNotifConfig = async () => {
    try {
      const config = await apiService.getNotificationConfig();
      setNotificationConfig(config);
      setNotifFormData({
        useCustomTune: config.useCustomTune,
        customTunePath: config.customTunePath || "",
        playDuration: config.playDuration,
        playMode: config.playMode,
      });
    } catch (error) {
      console.error("Error fetching notification config:", error);
    }
  };

  const fetchThreshold = async () => {
    try {
      const config = await apiService.getOutlierThreshold();
      setThresholdValue(config.value);
    } catch (error) {
      console.error("Error fetching outlier threshold:", error);
    }
  };

  const handleUpdateThreshold = async () => {
    try {
      setThresholdSaving(true);
      await apiService.updateOutlierThreshold(thresholdValue);
      showToastNotification("Outlier threshold updated successfully", "success");
    } catch (error: any) {
      console.error("Error updating outlier threshold:", error);
      showToastNotification(
        error.message || "Failed to update outlier threshold",
        "error",
      );
    } finally {
      setThresholdSaving(false);
    }
  };

  const fetchResponseThreshold = async () => {
    try {
      const config = await apiService.getResponseTimeThreshold();
      setResponseThresholdValue(config.value);
    } catch (error) {
      console.error("Error fetching response time threshold:", error);
    }
  };

  const fetchDashboardViewMode = async () => {
    try {
      const response = await apiService.getLEDDashboardViewMode();
      setDashboardViewMode(response.viewMode || "ward");
    } catch (error) {
      console.error("Error fetching dashboard view mode:", error);
    }
  };

  const handleUpdateDashboardViewMode = async () => {
    try {
      setViewModeSaving(true);
      await apiService.updateLEDDashboardViewMode(dashboardViewMode);
      showToastNotification("Dashboard view mode updated successfully", "success");
    } catch (error: any) {
      showToastNotification(
        error.message || "Failed to update dashboard view mode",
        "error",
      );
    } finally {
      setViewModeSaving(false);
    }
  };

  const handleUpdateResponseThreshold = async () => {
    try {
      setResponseThresholdSaving(true);
      await apiService.updateResponseTimeThreshold(responseThresholdValue);
      showToastNotification("Response time threshold updated successfully", "success");
    } catch (error: any) {
      console.error("Error updating response time threshold:", error);
      showToastNotification(
        error.message || "Failed to update response time threshold",
        "error",
      );
    } finally {
      setResponseThresholdSaving(false);
    }
  };

  const showToastNotification = (
    message: string,
    type: "success" | "error" = "success",
  ) => {
    setToastMessage(message);
    setToastType(type);
    setShowToast(true);
    setTimeout(() => {
      setShowToast(false);
    }, 4000);
  };

  const handleUpdateShiftTimings = async () => {
    try {
      setSaving(true);
      await apiService.updateShiftTimings(shiftTimings);
      showToastNotification("Shift timings updated successfully", "success");
    } catch (error: any) {
      console.error("Error updating shift timings:", error);
      showToastNotification(
        error.message || "Failed to update shift timings",
        "error",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateNotifConfig = async () => {
    if (!notificationConfig) return;
    try {
      setSaving(true);
      await apiService.updateNotificationConfig(notificationConfig.id, notifFormData);
      showToastNotification("Notification settings updated successfully", "success");
      fetchNotifConfig();
    } catch (error: any) {
      console.error("Error updating notification config:", error);
      showToastNotification(error.message || "Failed to update notification settings", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      setSaving(true);
      const result = await apiService.uploadAudio(file);
      if (result.success) {
        setNotifFormData({
          ...notifFormData,
          customTunePath: result.path
        });
        showToastNotification("Audio file uploaded successfully", "success");
      }
    } catch (error: any) {
      console.error("Error uploading audio:", error);
      showToastNotification(error.message || "Failed to upload audio", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateLEDConfig = async () => {
    try {
      await apiService.createLEDIndicatorConfig(ledConfigFormData);
      setShowLEDConfigModal(false);
      setLedConfigFormData({
        name: "",
        greenThreshold: 5,
        orangeThreshold: 10,
        description: "",
        isActive: false,
      });
      showToastNotification(
        "LED Indicator Config created successfully",
        "success",
      );
      fetchLEDConfigs();
    } catch (error: any) {
      showToastNotification(
        error.message || "Failed to create LED Indicator Config",
        "error",
      );
    }
  };

  const handleUpdateLEDConfig = async () => {
    if (!editingLEDConfig) return;
    try {
      await apiService.updateLEDIndicatorConfig(
        editingLEDConfig.id,
        ledConfigFormData,
      );
      setShowLEDConfigModal(false);
      setEditingLEDConfig(null);
      setLedConfigFormData({
        name: "",
        greenThreshold: 5,
        orangeThreshold: 10,
        description: "",
        isActive: false,
      });
      showToastNotification(
        "LED Indicator Config updated successfully",
        "success",
      );
      fetchLEDConfigs();
    } catch (error: any) {
      showToastNotification(
        error.message || "Failed to update LED Indicator Config",
        "error",
      );
    }
  };

  const handleDeleteLEDConfig = async () => {
    if (!ledConfigToDelete) return;
    try {
      await apiService.deleteLEDIndicatorConfig(ledConfigToDelete);
      setShowLEDDeleteModal(false);
      setLedConfigToDelete(null);
      showToastNotification(
        "LED Indicator Config deleted successfully",
        "success",
      );
      fetchLEDConfigs();
    } catch (error: any) {
      showToastNotification(
        error.message || "Failed to delete LED Indicator Config",
        "error",
      );
    }
  };

  const handleEditLEDConfig = (config: any) => {
    setEditingLEDConfig(config);
    setLedConfigFormData({
      name: config.name,
      greenThreshold: config.greenThreshold,
      orangeThreshold: config.orangeThreshold,
      description: config.description || "",
      isActive: config.isActive,
    });
    setShowLEDConfigModal(true);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-12 h-12 border-4 border-teal-600 border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="ncs-page space-y-5">
      {/* Header */}
      <div>
        <div className="flex justify-between items-start">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 mb-1">
              Shift Timings & LED Configuration
            </h2>
            <p className="text-sm text-slate-500">
              Configure shift timings and LED dashboard indicator thresholds
            </p>
          </div>
        </div>
      </div>

      {/* Shift Timings Section */}
      <div className="ncs-panel p-6">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h3 className="text-xl font-bold text-slate-900 mb-2 flex items-center gap-2">
              <Clock className="w-6 h-6 text-teal-600" />
              Shift Timings Configuration
            </h3>
            <p className="text-sm text-slate-500">
              Set the start and end times for each shift
            </p>
          </div>
          {user?.role === "ADMIN" && (
            <button
              onClick={handleUpdateShiftTimings}
              disabled={saving}
              className="ncs-btn ncs-btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Save className="w-4 h-4" />
              {saving ? "Saving..." : "Save Changes"}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Morning Shift */}
          <div className="ncs-card p-4">
            <h4 className="text-lg font-bold text-slate-800 mb-4">
              Morning Shift
            </h4>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Start Time
                </label>
                <input
                  type="time"
                  value={shiftTimings.morningStart}
                  onChange={(e) =>
                    setShiftTimings({
                      ...shiftTimings,
                      morningStart: e.target.value,
                    })
                  }
                  disabled={user?.role !== "ADMIN"}
                  className="ncs-input"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  End Time
                </label>
                <input
                  type="time"
                  value={shiftTimings.morningEnd}
                  onChange={(e) =>
                    setShiftTimings({
                      ...shiftTimings,
                      morningEnd: e.target.value,
                    })
                  }
                  disabled={user?.role !== "ADMIN"}
                  className="ncs-input"
                />
              </div>
            </div>
          </div>

          {/* Evening Shift */}
          <div className="ncs-card p-4">
            <h4 className="text-lg font-bold text-slate-800 mb-4">
              Evening Shift
            </h4>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Start Time
                </label>
                <input
                  type="time"
                  value={shiftTimings.eveningStart}
                  onChange={(e) =>
                    setShiftTimings({
                      ...shiftTimings,
                      eveningStart: e.target.value,
                    })
                  }
                  disabled={user?.role !== "ADMIN"}
                  className="ncs-input"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  End Time
                </label>
                <input
                  type="time"
                  value={shiftTimings.eveningEnd}
                  onChange={(e) =>
                    setShiftTimings({
                      ...shiftTimings,
                      eveningEnd: e.target.value,
                    })
                  }
                  disabled={user?.role !== "ADMIN"}
                  className="ncs-input"
                />
              </div>
            </div>
          </div>

          {/* Night Shift */}
          <div className="ncs-card p-4">
            <h4 className="text-lg font-bold text-slate-800 mb-4">
              Night Shift
            </h4>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Start Time
                </label>
                <input
                  type="time"
                  value={shiftTimings.nightStart}
                  onChange={(e) =>
                    setShiftTimings({
                      ...shiftTimings,
                      nightStart: e.target.value,
                    })
                  }
                  disabled={user?.role !== "ADMIN"}
                  className="ncs-input"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  End Time
                </label>
                <input
                  type="time"
                  value={shiftTimings.nightEnd}
                  onChange={(e) =>
                    setShiftTimings({
                      ...shiftTimings,
                      nightEnd: e.target.value,
                    })
                  }
                  disabled={user?.role !== "ADMIN"}
                  className="ncs-input"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* LED Dashboard View Mode Section */}
      <div className="ncs-panel">
        <div className="ncs-panel-header">
          <div className="flex justify-between items-start mb-6">
            <div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">
                LED Dashboard View Mode
              </h3>
              <p className="text-sm text-slate-500">
                Configure whether the LED dashboard displays data ward-wise or floor-wise
              </p>
            </div>
            {user?.role === "ADMIN" && (
              <button
                onClick={handleUpdateDashboardViewMode}
                disabled={viewModeSaving}
                className="ncs-btn ncs-btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Save className="w-4 h-4" />
                {viewModeSaving ? "Saving..." : "Save"}
              </button>
            )}
          </div>
          <div className="max-w-md">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Dashboard Grouping
            </label>
            <select
              value={dashboardViewMode}
              onChange={(e) => setDashboardViewMode(e.target.value)}
              disabled={user?.role !== "ADMIN"}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D9488] focus:border-transparent disabled:bg-gray-100"
            >
              <option value="ward">Ward-wise</option>
              <option value="floor">Floor-wise</option>
            </select>
            <p className="text-xs text-gray-500 mt-1">
              {dashboardViewMode === "ward"
                ? "LED dashboard will group calls by ward/nursing station"
                : "LED dashboard will group calls by floor"}
            </p>
          </div>
        </div>
      </div>

      {/* LED Indicator Config Section */}
      <div className="ncs-panel">
        <div className="ncs-panel-header">
          <div className="flex justify-between items-start mb-6">
            <div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">
                LED Dashboard Indicator Configuration
              </h3>
              <p className="text-sm text-slate-500">
                Configure color thresholds for LED dashboard indicators (Green,
                Orange, Red)
              </p>
            </div>
            {user?.role === "ADMIN" && (
              <button
                onClick={() => {
                  setEditingLEDConfig(null);
                  setLedConfigFormData({
                    name: "",
                    greenThreshold: 5,
                    orangeThreshold: 10,
                    description: "",
                    isActive: false,
                  });
                  setShowLEDConfigModal(true);
                }}
                className="ncs-btn ncs-btn-primary"
              >
                <UserPlus className="w-4 h-4" />
                Add Configuration
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="ncs-table">
              <thead>
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Name
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Green (min)
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Orange (min)
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Red (min)
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Description
                  </th>
                  {user?.role === "ADMIN" && (
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {ledConfigs.map((config) => (
                  <tr key={config.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {config.name}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      0 - {config.greenThreshold}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      &gt; {config.greenThreshold} - {config.orangeThreshold}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      &gt; {config.orangeThreshold}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-1 text-xs font-medium rounded-full ${config.isActive
                            ? "bg-green-100 text-green-800"
                            : "bg-gray-100 text-gray-800"
                          }`}
                      >
                        {config.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      {config.description || "-"}
                    </td>
                    {user?.role === "ADMIN" && (
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <button
                          onClick={() => handleEditLEDConfig(config)}
                          className="text-teal-600 hover:text-teal-900 mr-4 cursor-pointer"
                        >
                          <Edit className="w-4 h-4 inline" />
                        </button>
                        <button
                          onClick={() => {
                            setLedConfigToDelete(config.id);
                            setShowLEDDeleteModal(true);
                          }}
                          className="text-red-600 hover:text-red-900 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4 inline" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
                {ledConfigs.length === 0 && (
                  <tr>
                    <td
                      colSpan={user?.role === "ADMIN" ? 7 : 6}
                      className="px-6 py-8 text-center text-gray-500"
                    >
                      No LED indicator configurations found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* LED Indicator Config Modal */}
      {showLEDConfigModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-900">
                {editingLEDConfig ? "Edit" : "Add"} LED Indicator Config
              </h3>
              <button
                onClick={() => {
                  setShowLEDConfigModal(false);
                  setEditingLEDConfig(null);
                  setLedConfigFormData({
                    name: "",
                    greenThreshold: 5,
                    orangeThreshold: 10,
                    description: "",
                    isActive: false,
                  });
                }}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Name *
                </label>
                <input
                  type="text"
                  value={ledConfigFormData.name}
                  onChange={(e) =>
                    setLedConfigFormData({
                      ...ledConfigFormData,
                      name: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D9488]"
                  placeholder="e.g., Default, Custom"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Green Threshold (minutes) *
                </label>
                <input
                  type="text"
                  value={ledConfigFormData.greenThreshold}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (value === "" || /^\d+$/.test(value)) {
                      setLedConfigFormData({
                        ...ledConfigFormData,
                        greenThreshold: value === "" ? 0 : parseInt(value, 10),
                      });
                    }
                  }}
                  onBlur={(e) => {
                    if (
                      e.target.value === "" ||
                      parseInt(e.target.value, 10) < 0
                    ) {
                      setLedConfigFormData({
                        ...ledConfigFormData,
                        greenThreshold: 0,
                      });
                    }
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D9488]"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Green indicator: 0 to this value (in minutes)
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Orange Threshold (minutes) *
                </label>
                <input
                  type="text"
                  value={ledConfigFormData.orangeThreshold}
                  onChange={(e) => {
                    const value = e.target.value;
                    if (value === "" || /^\d+$/.test(value)) {
                      const numValue = value === "" ? 0 : parseInt(value, 10);
                      if (
                        numValue > ledConfigFormData.greenThreshold ||
                        value === ""
                      ) {
                        setLedConfigFormData({
                          ...ledConfigFormData,
                          orangeThreshold: numValue,
                        });
                      }
                    }
                  }}
                  onBlur={(e) => {
                    const numValue = parseInt(e.target.value, 10);
                    if (isNaN(numValue) || numValue < 0) {
                      setLedConfigFormData({
                        ...ledConfigFormData,
                        orangeThreshold: ledConfigFormData.greenThreshold + 1,
                      });
                    } else if (numValue <= ledConfigFormData.greenThreshold) {
                      setLedConfigFormData({
                        ...ledConfigFormData,
                        orangeThreshold: ledConfigFormData.greenThreshold + 1,
                      });
                    }
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D9488]"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Orange indicator: &gt; {ledConfigFormData.greenThreshold} and
                  &lt;= this value (in minutes)
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description
                </label>
                <textarea
                  value={ledConfigFormData.description}
                  onChange={(e) =>
                    setLedConfigFormData({
                      ...ledConfigFormData,
                      description: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D9488]"
                  rows={3}
                  placeholder="Optional description"
                />
              </div>

              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="isActive"
                  checked={ledConfigFormData.isActive}
                  onChange={(e) =>
                    setLedConfigFormData({
                      ...ledConfigFormData,
                      isActive: e.target.checked,
                    })
                  }
                  className="w-4 h-4 text-[#0D9488] border-gray-300 rounded focus:ring-[#0D9488]"
                />
                <label
                  htmlFor="isActive"
                  className="ml-2 text-sm text-gray-700"
                >
                  Set as active configuration
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <button
                  onClick={() => {
                    setShowLEDConfigModal(false);
                    setEditingLEDConfig(null);
                    setLedConfigFormData({
                      name: "",
                      greenThreshold: 5,
                      orangeThreshold: 10,
                      description: "",
                      isActive: false,
                    });
                  }}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={
                    editingLEDConfig
                      ? handleUpdateLEDConfig
                      : handleCreateLEDConfig
                  }
                  style={{ backgroundColor: "#0F766E" }}
                  className="px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer"
                >
                  {editingLEDConfig ? "Update" : "Add Config"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LED Config Delete Confirmation Modal */}
      {showLEDDeleteModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-900">
                Delete Configuration?
              </h3>
              <button
                onClick={() => {
                  setShowLEDDeleteModal(false);
                  setLedConfigToDelete(null);
                }}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-gray-600 mb-6">
              Are you sure you want to delete this LED indicator configuration?
              This action cannot be undone.
            </p>
            <div className="flex gap-3">
              <button
                onClick={handleDeleteLEDConfig}
                style={{ backgroundColor: "#0F766E" }}
                className="flex-1 px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer"
              >
                Yes, Delete
              </button>
              <button
                onClick={() => {
                  setShowLEDDeleteModal(false);
                  setLedConfigToDelete(null);
                }}
                style={{ backgroundColor: "#0F766E" }}
                className="flex-1 px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Outlier Threshold Section */}
      <div className="ncs-panel p-6">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h3 className="text-xl font-bold text-slate-900 mb-2 flex items-center gap-2">
              <Activity className="w-6 h-6 text-teal-600" />
              Response Time Outlier Threshold
            </h3>
            <p className="text-sm text-slate-500">
              Calls exceeding this threshold (in seconds) are excluded from average response time and other aggregate stats
            </p>
          </div>
          {user?.role === "ADMIN" && (
            <button
              onClick={handleUpdateThreshold}
              disabled={thresholdSaving}
              className="ncs-btn ncs-btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Save className="w-4 h-4" />
              {thresholdSaving ? "Saving..." : "Save"}
            </button>
          )}
        </div>

        <div className="max-w-xs">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Threshold (seconds)
          </label>
          <input
            type="number"
            min="0"
            value={thresholdValue}
            onChange={(e) => setThresholdValue(e.target.value)}
            disabled={user?.role !== "ADMIN"}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D9488]"
          />
          <p className="text-xs text-gray-500 mt-1">
            Current value: {thresholdValue} seconds ({Math.floor(parseInt(thresholdValue, 10) / 60)} min {parseInt(thresholdValue, 10) % 60} sec)
          </p>
        </div>
      </div>

      {/* Response Time Threshold Section */}
      <div className="ncs-panel p-6">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h3 className="text-xl font-bold text-slate-900 mb-2 flex items-center gap-2">
              <Clock className="w-6 h-6 text-teal-600" />
              SNI Remarks Threshold
            </h3>
            <p className="text-sm text-slate-500">
              Calls exceeding this threshold (in seconds) require SNI to add a remark before logout. Default: 300 (5 min)
            </p>
          </div>
          {user?.role === "ADMIN" && (
            <button
              onClick={handleUpdateResponseThreshold}
              disabled={responseThresholdSaving}
              className="ncs-btn ncs-btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Save className="w-4 h-4" />
              {responseThresholdSaving ? "Saving..." : "Save"}
            </button>
          )}
        </div>

        <div className="max-w-xs">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Threshold (seconds)
          </label>
          <input
            type="number"
            min="0"
            value={responseThresholdValue}
            onChange={(e) => setResponseThresholdValue(e.target.value)}
            disabled={user?.role !== "ADMIN"}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D9488]"
          />
          <p className="text-xs text-gray-500 mt-1">
            Current value: {responseThresholdValue} seconds ({Math.floor(parseInt(responseThresholdValue, 10) / 60)} min {parseInt(responseThresholdValue, 10) % 60} sec)
          </p>
        </div>
      </div>

      {/* Audio Notification Settings Section */}
      <div className="ncs-panel p-6 mb-6">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h3 className="text-xl font-bold text-slate-900 mb-2 flex items-center gap-2">
              <Clock className="w-6 h-6 text-teal-600" />
              Audio Notification Settings
            </h3>
            <p className="text-sm text-slate-500">
              Configure the audio tune and playback behavior for new calls
            </p>
          </div>
          {user?.role === "ADMIN" && (
            <button
              onClick={handleUpdateNotifConfig}
              disabled={saving}
              className="ncs-btn ncs-btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Save className="w-4 h-4" />
              {saving ? "Saving..." : "Save Settings"}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Tune Selection
              </label>
              <div className="flex items-center gap-4">
                <div className="flex gap-4">
                  <label className="flex items-center">
                    <input
                      type="radio"
                      checked={!notifFormData.useCustomTune}
                      onChange={() => setNotifFormData({ ...notifFormData, useCustomTune: false })}
                      disabled={user?.role !== "ADMIN"}
                      className="w-4 h-4 text-teal-600 focus:ring-teal-500"
                    />
                    <span className="ml-2 text-sm text-gray-700">Default Tune</span>
                  </label>
                  <label className="flex items-center">
                    <input
                      type="radio"
                      checked={notifFormData.useCustomTune}
                      onChange={() => setNotifFormData({ ...notifFormData, useCustomTune: true })}
                      disabled={user?.role !== "ADMIN"}
                      className="w-4 h-4 text-teal-600 focus:ring-teal-500"
                    />
                    <span className="ml-2 text-sm text-gray-700">Custom Tune</span>
                  </label>
                </div>
                <button
                  onClick={() => {
                    const tunePath = notifFormData.useCustomTune ? notifFormData.customTunePath : "/audio/doorbell.mp3";
                    if (tunePath) {
                      const fullPath = tunePath.startsWith('http')
                        ? tunePath
                        : tunePath.startsWith('/public')
                          ? `${apiService.baseUrl}${tunePath}`
                          : tunePath;
                      const audio = new Audio(fullPath);
                      audio.play().catch(err => {
                        console.error("Test play failed:", err);
                        showToastNotification("Audio file not found at: " + fullPath, "error");
                      });
                    }
                  }}
                  className="px-3 py-1 text-xs bg-gray-100 text-gray-600 rounded border border-gray-200 hover:bg-gray-200 transition-colors cursor-pointer"
                >
                  🔊 Test Sound
                </button>
              </div>
            </div>

            {notifFormData.useCustomTune && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Custom Tune File
                </label>
                <div className="flex gap-2">
                  <div className="flex-1 relative">
                    <input
                      type="text"
                      readOnly
                      value={notifFormData.customTunePath.split('/').pop() || "No file selected"}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-50 text-sm"
                    />
                  </div>
                  <label className="px-4 py-2 bg-teal-50 text-teal-600 border border-teal-200 rounded-lg text-sm font-medium cursor-pointer hover:bg-teal-100 transition-colors flex items-center gap-2">
                    <Upload className="w-4 h-4" />
                    Choose File
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={handleFileUpload}
                      disabled={user?.role !== "ADMIN" || saving}
                      className="hidden"
                    />
                  </label>
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  Upload an MP3/WAV file. It will be saved permanently.
                </p>
              </div>
            )}
          </div>

          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Play Duration
                </label>
                <input
                  type="text"
                  value="Forever"
                  disabled={true}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-100 font-semibold text-teal-700"
                />
                <p className="text-xs text-gray-500 mt-1">Bell will ring until resolved</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Toast Notification */}
      <Toast
        message={toastMessage}
        type={toastType}
        isVisible={showToast}
        onClose={() => setShowToast(false)}
      />
    </div>
  );
};

export default ShiftTimingsConfigDashboard;
