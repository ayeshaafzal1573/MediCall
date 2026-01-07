import React, { useState, useEffect } from "react";
import {
  Settings,
  Send,
  CheckCircle,
  XCircle,
  Loader,
  AlertCircle,
  RefreshCw,
  Power,
  Wifi,
  ToggleLeft,
  ToggleRight,
} from "lucide-react";
import { apiService } from "../../../services/api";
import type { Device } from "../../../types";

type ControlCommand = "lt" | "rb" | "tst" | "rst" | "ip";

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

  // Test Mode (tst) state
  const [testMode, setTestMode] = useState<number>(0);

  // Restart (rst) state
  const [restartConfirm, setRestartConfirm] = useState(false);

  // Update IP (ip) state
  const [newIp, setNewIp] = useState("");

  useEffect(() => {
    fetchDevices();
  }, []);

  useEffect(() => {
    if (selectedDeviceId) {
      loadDevicePorts();
    }
  }, [selectedDeviceId]);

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

        case "tst":
          payload.tst = testMode;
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

        case "ip":
          if (!newIp || !/^(\d{1,3}\.){3}\d{1,3}$/.test(newIp)) {
            setResult({
              success: false,
              error: "Please enter a valid IP address",
            });
            setLoading(false);
            return;
          }
          payload.ip = newIp;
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
        if (command === "rst") {
          setRestartConfirm(false);
        }
        if (command === "ip") {
          setNewIp("");
        }
        // Refresh devices to get updated data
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
    <div className="w-full space-y-6">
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
          <select
            value={selectedDeviceId}
            onChange={(e) => setSelectedDeviceId(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] focus:border-transparent"
          >
            <option value="">-- Select Device --</option>
            {devices.map((device) => (
              <option key={device.id} value={device.deviceId}>
                {device.deviceId} - {device.room?.roomNumber} (
                {device.connectionStatus}){" "}
                {device.ipAddress ? `- ${device.ipAddress}` : ""}
              </option>
            ))}
          </select>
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

          {/* 2. Remote Reset Bed (rb) */}
          <div className="border border-gray-200 rounded-lg p-4">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">
              2. Remote Reset Unit
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              Remotely reset a specific unit (1-6)
            </p>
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
            <button
              onClick={() => handleSendCommand("rb")}
              disabled={loading && activeCommand === "rb"}
              className="flex items-center gap-2 px-4 py-2 bg-[#EB9606] text-white rounded-lg hover:bg-[#d48805] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading && activeCommand === "rb" ? (
                <Loader className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              Reset Unit {resetUnit}
            </button>
          </div>

          {/* 3. Test Mode (tst) */}
          <div className="border border-gray-200 rounded-lg p-4">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">
              3. Test Mode
            </h3>
            <p className="text-sm text-gray-600 mb-2">
              Control device test mode (affects hardware operation)
            </p>
            <p className="text-xs text-gray-500 mb-4">
              OFF (0) = Test Mode | ON (1) = Active Mode
            </p>
            {selectedDevice?.testMode !== undefined && (
              <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                <p className="text-sm text-blue-800">
                  <span className="font-semibold">Current Mode:</span>{" "}
                  {selectedDevice.testMode ? (
                    <span className="text-green-600 font-bold">Active (1)</span>
                  ) : (
                    <span className="text-orange-600 font-bold">Test (0)</span>
                  )}
                </p>
              </div>
            )}
            <div className="flex items-center gap-4 mb-4">
              <span className="text-sm font-medium text-gray-700">
                Set Mode:
              </span>
              <button
                type="button"
                onClick={() => setTestMode(testMode === 0 ? 1 : 0)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
                  testMode === 1
                    ? "bg-green-500 text-white"
                    : "bg-gray-200 text-gray-700"
                }`}
              >
                {testMode === 1 ? (
                  <>
                    <ToggleRight className="w-5 h-5" />
                    ON (Active)
                  </>
                ) : (
                  <>
                    <ToggleLeft className="w-5 h-5" />
                    OFF (Test)
                  </>
                )}
              </button>
            </div>
            <button
              onClick={() => handleSendCommand("tst")}
              disabled={loading && activeCommand === "tst"}
              className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading && activeCommand === "tst" ? (
                <Loader className="w-4 h-4 animate-spin" />
              ) : (
                <Power className="w-4 h-4" />
              )}
              {testMode === 1 ? "Enable Active Mode" : "Enable Test Mode"}
            </button>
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

          {/* 5. Update Local IP (ip) */}
          <div className="border border-gray-200 rounded-lg p-4">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">
              5. Update Local Broker IP
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              Update the local MQTT broker IP address for this device
            </p>
            <div className="space-y-4 mb-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Current IP: {selectedDevice?.ipAddress || "Not available"}
                </label>
                <input
                  type="text"
                  value={newIp}
                  onChange={(e) => setNewIp(e.target.value)}
                  placeholder="192.168.1.50"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] focus:border-transparent"
                />
              </div>
            </div>
            <button
              onClick={() => handleSendCommand("ip")}
              disabled={(loading && activeCommand === "ip") || !newIp}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading && activeCommand === "ip" ? (
                <Loader className="w-4 h-4 animate-spin" />
              ) : (
                <Wifi className="w-4 h-4" />
              )}
              Update IP Address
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
                  {selectedDevice.room?.roomNumber}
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
                    selectedDevice.testMode
                      ? "text-green-600"
                      : "text-orange-600"
                  }`}
                >
                  {selectedDevice.testMode !== undefined
                    ? selectedDevice.testMode
                      ? "Active (1)"
                      : "Test (0)"
                    : "Unknown"}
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
