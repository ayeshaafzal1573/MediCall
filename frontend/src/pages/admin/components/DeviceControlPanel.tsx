import React, { useState, useEffect, useRef } from "react";
import {
  Settings,
  Send,
  CheckCircle,
  XCircle,
  Loader,
  RefreshCw,
  Power,
} from "lucide-react";
import { apiService } from "../../../services/api";
import type { Device } from "../../../types";
import { websocketService } from "../../../services/websocket";
import SearchableDropdown from "../../../components/SearchableDropdown";

type ControlCommand = "lt" | "rb" | "tst" | "rst";

interface ControlResult {
  success: boolean;
  message?: string;
  error?: string;
}

interface DeviceControlPanelProps {
  preselectedDeviceId?: string;
}

const DeviceControlPanel: React.FC<DeviceControlPanelProps> = ({
  preselectedDeviceId,
}) => {
  const [devices, setDevices] = useState<Device[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>(
    preselectedDeviceId || ""
  );
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ControlResult | null>(null);
  const [activeCommand, setActiveCommand] = useState<ControlCommand | null>(
    null
  );

  // Location Type (lt) state
  const [locationTypes, setLocationTypes] = useState<Record<string, "b" | "t">>(
    {}
  );

  // Remote Reset Bed (rb) state
  const [resetUnit, setResetUnit] = useState<number>(1);
  const [resetAllUnits, setResetAllUnits] = useState(false);

  // Test Mode (tst) state - simplified
  const [testModeEnabled, setTestModeEnabled] = useState(false);
  const [isTogglingTestMode, setIsTogglingTestMode] = useState(false);

  // Call and Reset tracking for test mode
  const [callStates, setCallStates] = useState<Record<number, boolean>>({
    1: false,
    2: false,
    3: false,
    4: false,
    5: false,
    6: false,
  });
  const [resetStates, setResetStates] = useState<Record<number, boolean>>({
    1: false,
    2: false,
    3: false,
    4: false,
    5: false,
    6: false,
  });
  // Port types from websocket messages (lt field: "b" = Bed, "t" = Toilet)
  const [portTypesFromWS, setPortTypesFromWS] = useState<
    Record<number, string>
  >({});

  // Success message positioning
  const [showSuccessToast, setShowSuccessToast] = useState(false);
  const [successToastMessage, setSuccessToastMessage] = useState("");

  // Restart (rst) state
  const [restartConfirm, setRestartConfirm] = useState(false);

  // Auto-disable test mode when leaving a device or closing panel
  const testModeEnabledRef = useRef(testModeEnabled);
  useEffect(() => {
    testModeEnabledRef.current = testModeEnabled;
  }, [testModeEnabled]);

  // Track which device we've already initialized test mode for
  const initializedDeviceRef = useRef<string | null>(null);

  useEffect(() => {
    const currentId = selectedDeviceId;
    return () => {
      if (testModeEnabledRef.current && currentId) {
        apiService
          .sendDeviceControl(currentId, { tst: 0 })
          .catch((err) =>
            console.error(
              `Failed to auto-disable test mode for ${currentId}:`,
              err
            )
          );
      }
    };
  }, [selectedDeviceId]);
  useEffect(() => {
    fetchDevices();
  }, []);

  // Load ports when devices array updates (needed for port configuration)
  useEffect(() => {
    if (selectedDeviceId && devices.length > 0) {
      loadDevicePorts();
    }
  }, [selectedDeviceId, devices]);

  // Initialize test mode ONLY once per device selection (not on every devices update)
  // This prevents the stale database value from overwriting local state after button clicks
  useEffect(() => {
    if (
      selectedDeviceId &&
      devices.length > 0 &&
      initializedDeviceRef.current !== selectedDeviceId
    ) {
      const device = devices.find((d) => d.deviceId === selectedDeviceId);
      if (device && device.testMode !== undefined) {
        setTestModeEnabled(Number(device.testMode) === 1);
        initializedDeviceRef.current = selectedDeviceId;
      }
    }
  }, [selectedDeviceId, devices]); // Now it's safe to include devices

  // Listen for MQTT messages to update call/reset states in test mode
  // Inside DeviceControlPanel component, update the useEffect that uses selectedDevice
  useEffect(() => {
    if (!selectedDeviceId) return;

    // Only set up MQTT listener if we have a selected device ID
    const handleMQTTMessage = (message: any) => {
      if (message.type !== "MQTT_MESSAGE" || !message.topicInfo) return;

      const { type, deviceId, unitNum } = message.topicInfo;

      // Only process events for the selected device
      if (deviceId !== selectedDeviceId) return;

      // Only process event messages (CALL/RESET)
      if (type !== "event") return;

      const data = message.data || {};
      const status = data.s;
      const lt = data.lt; // Location type from websocket: "b" = Bed, "t" = Toilet
      const isActive = status === 1;

      // Update port type from websocket message if available
      if (lt) {
        setPortTypesFromWS((prev) => ({
          ...prev,
          [unitNum]: lt,
        }));
      }

      // Update call and reset states - persist until opposite action occurs
      if (isActive) {
        // Call event - set call state to true, clear reset state
        setCallStates((prev) => ({
          ...prev,
          [unitNum]: true,
        }));
        setResetStates((prev) => ({
          ...prev,
          [unitNum]: false,
        }));
      } else {
        // Reset event - set reset state to true, clear call state
        setResetStates((prev) => ({
          ...prev,
          [unitNum]: true,
        }));
        setCallStates((prev) => ({
          ...prev,
          [unitNum]: false,
        }));
      }
    };

    // Subscribe to websocket messages only when test mode is enabled
    if (testModeEnabled) {
      const unsubscribe = websocketService.on(
        "MQTT_MESSAGE",
        handleMQTTMessage
      );
      return () => unsubscribe();
    }
  }, [selectedDeviceId, testModeEnabled]);

  const showSuccessMessage = (message: string) => {
    setSuccessToastMessage(message);
    setShowSuccessToast(true);
    setTimeout(() => {
      setShowSuccessToast(false);
    }, 3000);
  };

  const handleResetAllUnits = async () => {
    if (!selectedDeviceId) return;

    setLoading(true);
    setActiveCommand("rb");

    try {
      // Send reset commands one by one with 500ms delay
      for (let unit = 1; unit <= 6; unit++) {
        await apiService.sendDeviceControl(selectedDeviceId, { rb: unit });
        await new Promise((resolve) => setTimeout(resolve, 500));
      }

      showSuccessMessage("All units reset successfully");
      fetchDevices();
    } catch (error: any) {
      setResult({
        success: false,
        error: error.message || "Failed to reset all units",
      });
    } finally {
      setLoading(false);
      setActiveCommand(null);
    }
  };

  const fetchDevices = async () => {
    try {
      const response = await apiService.getDevices();
      setDevices(response.devices);
      if (
        response.devices.length > 0 &&
        !selectedDeviceId &&
        !preselectedDeviceId
      ) {
        setSelectedDeviceId(response.devices[0].deviceId);
      } else if (preselectedDeviceId && !selectedDeviceId) {
        setSelectedDeviceId(preselectedDeviceId);
      }
    } catch (error) {
      console.error("Error fetching devices:", error);
    }
  };

  const loadDevicePorts = () => {
    const device = devices.find((d) => d.deviceId === selectedDeviceId);
    if (device && device.ports) {
      const types: Record<string, "b" | "t"> = {};
      device.ports.forEach((port) => {
        types[port.portNumber.toString()] = port.portType === "BED" ? "b" : "t";
      });
      setLocationTypes(types);
    }
  };

  const handleSendCommand = async (command: ControlCommand) => {
    if (!selectedDeviceId) {
      setResult({
        success: false,
        error: "Please select a device first",
      });
      return;
    }

    setLoading(true);
    setActiveCommand(command);
    setResult(null);

    try {
      let payload: any = {};

      switch (command) {
        case "lt":
          if (Object.keys(locationTypes).length === 0) {
            setResult({
              success: false,
              error: "Please configure at least one unit type",
            });
            setLoading(false);
            return;
          }
          payload.lt = locationTypes;
          break;

        case "rb":
          payload.rb = resetUnit;
          break;

        case "rst":
          if (!restartConfirm) {
            setResult({
              success: false,
              error: "Please confirm device restart",
            });
            setLoading(false);
            return;
          }
          payload.rst = 1;
          break;
      }

      const response = await apiService.sendDeviceControl(
        selectedDeviceId,
        payload
      );

      setResult({
        success: response.success,
        message: response.message || "Command sent successfully",
        error: response.error,
      });

      // Reset form states after successful command
      if (response.success) {
        // Show success toast instead of inline message
        showSuccessMessage(
          response.message ||
            `Command sent successfully (${command.toUpperCase()})`
        );

        if (command === "rst") {
          setRestartConfirm(false);
        }
        // Clear result after showing toast
        setResult(null);

        setTimeout(() => {
          fetchDevices();
        }, 1000);
      }
    } catch (error: any) {
      setResult({
        success: false,
        error: error.message || "Failed to send command",
      });
    } finally {
      setLoading(false);
      setActiveCommand(null);
    }
  };

  const selectedDevice = devices.find((d) => d.deviceId === selectedDeviceId);

  return (
    <div className="w-full space-y-6 relative">
      {/* Success Toast */}
      {showSuccessToast && (
        <div className="fixed top-4 right-4 z-50 animate-slide-in">
          <div className="bg-green-600 text-white px-6 py-3 rounded-lg shadow-lg flex items-center gap-3">
            <CheckCircle className="w-5 h-5" />
            <span className="font-medium">{successToastMessage}</span>
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg shadow-lg p-6">
        <div className="flex items-center gap-3 mb-6">
          <Settings className="w-6 h-6 text-[#0D5A96]" />
          <h2 className="text-2xl font-bold text-[#0D5A96]">
            Device Control Panel
          </h2>
        </div>

        {/* Device Selection */}
        <div className="mb-6">
          <label className="block text-sm font-semibold text-gray-700 mb-2">
            Select Device
          </label>
          <SearchableDropdown
            options={devices.map((device) => ({
              value: device.deviceId,
              label: `${device.deviceId} - ${
                device.room?.roomNumber || "No Room"
              }`,
              sublabel: `(${device.connectionStatus})${
                device.ipAddress ? ` - ${device.ipAddress}` : ""
              }`,
            }))}
            value={selectedDeviceId}
            onChange={(value) => setSelectedDeviceId(value)}
            placeholder="-- Select Device --"
            emptyMessage="No devices found"
          />
        </div>

        {/* Result Message */}
        {result && (
          <div
            className={`mb-6 p-4 rounded-lg flex items-start gap-3 ${
              result.success
                ? "bg-green-50 border border-green-200"
                : "bg-red-50 border border-red-200"
            }`}
          >
            {result.success ? (
              <CheckCircle className="w-5 h-5 text-green-600 mt-0.5" />
            ) : (
              <XCircle className="w-5 h-5 text-red-600 mt-0.5" />
            )}
            <div className="flex-1">
              <p
                className={`font-semibold ${
                  result.success ? "text-green-800" : "text-red-800"
                }`}
              >
                {result.success ? "Success" : "Error"}
              </p>
              <p
                className={`text-sm ${
                  result.success ? "text-green-700" : "text-red-700"
                }`}
              >
                {result.message || result.error}
              </p>
            </div>
          </div>
        )}

        {/* Control Commands */}
        <div className="space-y-6">
          {/* 1. Location Type (lt) */}
          <div className="border border-gray-200 rounded-lg p-4">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">
              1. Location Type Configuration
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              Set each unit (1-6) as Bed (b) or Toilet (t)
            </p>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-4">
              {[1, 2, 3, 4, 5, 6].map((unitNum) => (
                <div key={unitNum} className="space-y-2">
                  <label className="block text-sm font-medium text-gray-700">
                    Unit {unitNum}
                  </label>
                  <select
                    value={locationTypes[unitNum.toString()] || "b"}
                    onChange={(e) =>
                      setLocationTypes({
                        ...locationTypes,
                        [unitNum.toString()]: e.target.value as "b" | "t",
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                  >
                    <option value="b">Bed</option>
                    <option value="t">Toilet</option>
                  </select>
                </div>
              ))}
            </div>
            <button
              onClick={() => handleSendCommand("lt")}
              disabled={loading && activeCommand === "lt"}
              className="flex items-center gap-2 px-4 py-2 bg-[#0D5A96] text-white rounded-lg hover:bg-[#0a4a7a] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading && activeCommand === "lt" ? (
                <Loader className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              Update Location Types
            </button>
          </div>

          {/* 2. Remote Reset Unit (rb) */}
          <div className="border border-gray-200 rounded-lg p-4">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">
              2. Remote Reset Unit
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              Remotely reset specific unit(s) or all units
            </p>

            {/* All Units Checkbox */}
            <div className="flex items-center gap-2 mb-4">
              <input
                type="checkbox"
                id="resetAll"
                checked={resetAllUnits}
                onChange={(e) => setResetAllUnits(e.target.checked)}
                className="w-4 h-4 text-[#0D5A96] border-gray-300 rounded focus:ring-[#0D5A96]"
              />
              <label
                htmlFor="resetAll"
                className="text-sm font-medium text-gray-700"
              >
                Reset All Units (1-6)
              </label>
            </div>

            {!resetAllUnits && (
              <div className="flex items-center gap-4 mb-4">
                <label className="text-sm font-medium text-gray-700">
                  Unit Number:
                </label>
                <select
                  value={resetUnit}
                  onChange={(e) => setResetUnit(parseInt(e.target.value, 10))}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                >
                  {[1, 2, 3, 4, 5, 6].map((num) => (
                    <option key={num} value={num}>
                      Unit {num}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              onClick={() => {
                if (resetAllUnits) {
                  handleResetAllUnits();
                } else {
                  handleSendCommand("rb");
                }
              }}
              disabled={loading && activeCommand === "rb"}
              className="flex items-center gap-2 px-4 py-2 bg-[#EB9606] text-white rounded-lg hover:bg-[#d48805] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading && activeCommand === "rb" ? (
                <Loader className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              {resetAllUnits ? "Reset All Units" : `Reset Unit ${resetUnit}`}
            </button>

            {resetAllUnits && (
              <p className="mt-2 text-xs text-gray-500">
                Units will be reset one by one with 500ms interval
              </p>
            )}
          </div>

          {/* 3. Test Mode (tst) */}
          <div className="border border-gray-200 rounded-lg p-4">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">
              3. Test Mode
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              Enable or disable device test mode for hardware testing
            </p>

            {selectedDevice && (
              <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                <p className="text-sm text-blue-800">
                  <span className="font-semibold">Current Mode:</span>{" "}
                  {testModeEnabled ? (
                    <span className="text-green-600 font-bold">Enabled</span>
                  ) : (
                    <span className="text-orange-600 font-bold">Disabled</span>
                  )}
                </p>
              </div>
            )}

            <div className="flex items-center gap-3 mb-4">
              <button
                onClick={async () => {
                  if (isTogglingTestMode) return;

                  setIsTogglingTestMode(true);
                  setTestModeEnabled(true);
                  setActiveCommand("tst");
                  setLoading(true);

                  try {
                    const response = await apiService.sendDeviceControl(
                      selectedDeviceId,
                      { tst: 1 }
                    );

                    if (response.success) {
                      showSuccessMessage("Test mode enabled successfully");
                      await fetchDevices();
                    } else {
                      setResult({
                        success: false,
                        error: response.error || "Failed to enable test mode",
                      });
                      setTestModeEnabled(false);
                    }
                  } catch (error: any) {
                    setResult({
                      success: false,
                      error: error.message || "Failed to enable test mode",
                    });
                    setTestModeEnabled(false);
                  } finally {
                    setLoading(false);
                    setActiveCommand(null);
                    setIsTogglingTestMode(false);
                  }
                }}
                disabled={
                  isTogglingTestMode || (loading && activeCommand === "tst")
                }
                className="flex items-center gap-2 px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isTogglingTestMode && testModeEnabled ? (
                  <Loader className="w-4 h-4 animate-spin" />
                ) : (
                  <Power className="w-4 h-4" />
                )}
                Enable
              </button>

              <button
                onClick={async () => {
                  if (isTogglingTestMode) return;

                  setIsTogglingTestMode(true);
                  setTestModeEnabled(false);
                  setActiveCommand("tst");
                  setLoading(true);

                  // Clear call, reset, and port type states when disabling
                  setCallStates({
                    1: false,
                    2: false,
                    3: false,
                    4: false,
                    5: false,
                    6: false,
                  });
                  setResetStates({
                    1: false,
                    2: false,
                    3: false,
                    4: false,
                    5: false,
                    6: false,
                  });
                  setPortTypesFromWS({});

                  try {
                    const response = await apiService.sendDeviceControl(
                      selectedDeviceId,
                      { tst: 0 }
                    );

                    if (response.success) {
                      showSuccessMessage("Test mode disabled successfully");
                      await fetchDevices();
                    } else {
                      setResult({
                        success: false,
                        error: response.error || "Failed to disable test mode",
                      });
                      setTestModeEnabled(true);
                    }
                  } catch (error: any) {
                    setResult({
                      success: false,
                      error: error.message || "Failed to disable test mode",
                    });
                    setTestModeEnabled(true);
                  } finally {
                    setLoading(false);
                    setActiveCommand(null);
                    setIsTogglingTestMode(false);
                  }
                }}
                disabled={
                  isTogglingTestMode || (loading && activeCommand === "tst")
                }
                className="flex items-center gap-2 px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isTogglingTestMode && !testModeEnabled ? (
                  <Loader className="w-4 h-4 animate-spin" />
                ) : (
                  <Power className="w-4 h-4" />
                )}
                Disable
              </button>
            </div>

            {/* Call and Reset Testing UI - Only visible when test mode is enabled */}
            {selectedDeviceId && testModeEnabled && (
              <div className="mt-6 p-4 bg-gray-50 rounded-lg border border-gray-200">
                <h4 className="text-sm font-semibold text-gray-700 mb-3">
                  Test Mode Status Monitor
                </h4>
                <p className="text-xs text-gray-500 mb-4">
                  These indicators show real-time call and reset events from the
                  device in test mode
                </p>

                {/* Call Row */}
                <div className="mb-4">
                  <p className="text-xs font-medium text-gray-600 mb-2">
                    Call Ports:
                  </p>
                  <div className="grid grid-cols-6 gap-2">
                    {[1, 2, 3, 4, 5, 6].map((port) => {
                      // Get port type: first from websocket, fallback to device config
                      const portType =
                        portTypesFromWS[port] || locationTypes[port.toString()];
                      const portTypeLabel =
                        portType === "b"
                          ? "Bed"
                          : portType === "t"
                          ? "Toilet"
                          : "";

                      return (
                        <div
                          key={`call-${port}`}
                          className={`p-3 rounded-lg border-2 transition-all ${
                            callStates[port]
                              ? "bg-green-500 border-green-600 text-white"
                              : "bg-white border-gray-300 text-gray-700"
                          }`}
                        >
                          <div className="text-center">
                            <div className="text-xs font-semibold mb-1">
                              Port {port}
                            </div>
                            {portTypeLabel && (
                              <div
                                className={`text-[10px] mb-1 ${
                                  callStates[port]
                                    ? "text-green-100"
                                    : "text-gray-500"
                                }`}
                              >
                                ({portTypeLabel})
                              </div>
                            )}
                            {callStates[port] && (
                              <CheckCircle className="w-4 h-4 mx-auto" />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Reset Row */}
                <div>
                  <p className="text-xs font-medium text-gray-600 mb-2">
                    Reset Ports:
                  </p>
                  <div className="grid grid-cols-6 gap-2">
                    {[1, 2, 3, 4, 5, 6].map((port) => {
                      // Get port type: first from websocket, fallback to device config
                      const portType =
                        portTypesFromWS[port] || locationTypes[port.toString()];
                      const portTypeLabel =
                        portType === "b"
                          ? "Bed"
                          : portType === "t"
                          ? "Toilet"
                          : "";

                      return (
                        <div
                          key={`reset-${port}`}
                          className={`p-3 rounded-lg border-2 transition-all ${
                            resetStates[port]
                              ? "bg-blue-500 border-blue-600 text-white"
                              : "bg-white border-gray-300 text-gray-700"
                          }`}
                        >
                          <div className="text-center">
                            <div className="text-xs font-semibold mb-1">
                              Port {port}
                            </div>
                            {portTypeLabel && (
                              <div
                                className={`text-[10px] mb-1 ${
                                  resetStates[port]
                                    ? "text-blue-100"
                                    : "text-gray-500"
                                }`}
                              >
                                ({portTypeLabel})
                              </div>
                            )}
                            {resetStates[port] && (
                              <CheckCircle className="w-4 h-4 mx-auto" />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <p className="mt-3 text-xs text-gray-500 italic">
                  * Call status persists until reset is received for that port.
                  Reset status persists until a new call is received.
                </p>
              </div>
            )}
          </div>

          {/* 4. Restart (rst) */}
          <div className="border border-gray-200 rounded-lg p-4">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">
              4. Device Restart
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              Remotely restart the device. This will cause the device to reboot.
            </p>
            <div className="flex items-center gap-4 mb-4">
              <input
                type="checkbox"
                id="restartConfirm"
                checked={restartConfirm}
                onChange={(e) => setRestartConfirm(e.target.checked)}
                className="w-4 h-4 text-[#0D5A96] border-gray-300 rounded focus:ring-[#0D5A96]"
              />
              <label htmlFor="restartConfirm" className="text-sm text-gray-700">
                I understand this will restart the device
              </label>
            </div>
            <button
              onClick={() => handleSendCommand("rst")}
              disabled={(loading && activeCommand === "rst") || !restartConfirm}
              className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading && activeCommand === "rst" ? (
                <Loader className="w-4 h-4 animate-spin" />
              ) : (
                <Power className="w-4 h-4" />
              )}
              Restart Device
            </button>
          </div>
        </div>

        {/* Device Info */}
        {selectedDevice && (
          <div className="mt-6 p-4 bg-gray-50 rounded-lg">
            <h4 className="font-semibold text-gray-800 mb-2">
              Device Information
            </h4>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-gray-600">Device ID:</span>
                <span className="ml-2 font-medium">
                  {selectedDevice.deviceId}
                </span>
              </div>
              <div>
                <span className="text-gray-600">Room:</span>
                <span className="ml-2 font-medium">
                  {selectedDevice.room?.roomNumber || "Not Assigned"}
                </span>
              </div>
              <div>
                <span className="text-gray-600">Status:</span>
                <span className="ml-2 font-medium">
                  {selectedDevice.connectionStatus}
                </span>
              </div>
              <div>
                <span className="text-gray-600">IP Address:</span>
                <span className="ml-2 font-medium">
                  {selectedDevice.ipAddress || "N/A"}
                </span>
              </div>
              <div>
                <span className="text-gray-600">Test Mode:</span>
                <span
                  className={`ml-2 font-bold ${
                    testModeEnabled ? "text-green-600" : "text-orange-600"
                  }`}
                >
                  {testModeEnabled ? "Enabled" : "Disabled"}
                </span>
              </div>
              <div>
                <span className="text-gray-600">Total Ports:</span>
                <span className="ml-2 font-medium">
                  {selectedDevice.totalPorts}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default DeviceControlPanel;
