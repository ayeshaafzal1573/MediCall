import React, { useState, useEffect } from "react";
import {
  Cpu,
  Search,
  Settings,
  Wifi,
  WifiOff,
  AlertCircle,
  Plus,
  X,
  Download,
  Upload,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { apiService } from "../../../services/api";
import type { Device } from "../../../types";
import DeviceControlPanel from "./DeviceControlPanel";
import SearchableDropdown from "../../../components/SearchableDropdown";
import * as XLSX from "xlsx";
import { exportTableToPDF } from "../../../utils/pdfExport";
import { downloadDevicesTemplate } from "../../../utils/excelTemplates";

const DevicesDashboard: React.FC = () => {
  const [devices, setDevices] = useState<Device[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDevice, setSelectedDevice] = useState<Device | null>(null);
  const [showControlPanel, setShowControlPanel] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [showAssignRoomModal, setShowAssignRoomModal] = useState(false);
  const [assignRoomData, setAssignRoomData] = useState({
    roomId: "",
  });
  const [portError, setPortError] = useState("");
  const [sortField, setSortField] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [formData, setFormData] = useState({
    deviceId: "",
    roomId: "", // Optional - can be empty string (will be null)
    totalPorts: 6,
  });

  useEffect(() => {
    fetchDevices();
    fetchRooms();
  }, []);

  const fetchDevices = async () => {
    try {
      setLoading(true);
      const response = await apiService.getDevices();
      setDevices(response.devices);
    } catch (error) {
      console.error("Error fetching devices:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchRooms = async () => {
    try {
      const response = await apiService.getRooms();
      setRooms(response.rooms);
    } catch (error) {
      console.error("Error fetching rooms:", error);
    }
  };

  const showError = (message: string) => {
    setErrorMessage(message);
    setShowErrorModal(true);
  };

  const showSuccess = (message: string) => {
    setSuccessMessage(message);
    setShowSuccessModal(true);
  };

  const handleImportExcel = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".xlsx,.xls";
    input.onchange = async (e: any) => {
      const file = e.target.files[0];
      if (!file) return;

      try {
        const data = await file.arrayBuffer();
        const workbook = XLSX.read(data);
        const worksheet = workbook.Sheets[workbook.SheetNames[0]];
        const jsonData = XLSX.utils.sheet_to_json(worksheet);

        // Map Excel data to device format
        const devicesToImport = jsonData.map((row: any) => {
          const roomNumber = (row.RoomNumber || row.roomNumber)?.toString();
          let roomId = null;
          if (roomNumber) {
            const room = rooms.find((r) => r.roomNumber === roomNumber);
            if (room) {
              roomId = room.id;
            } else {
              console.warn(
                `Room number "${roomNumber}" not found for device "${
                  row.DeviceId || row.deviceId
                }". Device will be imported without a room.`
              );
            }
          }

          return {
            deviceId: (row.DeviceId || row.deviceId)?.toString(),
            roomId: roomId, // Use resolved roomId
            totalPorts: parseInt(row.TotalPorts || row.totalPorts, 10) || 6,
            isActive: row.IsActive !== undefined ? row.IsActive : true,
          };
        });

        if (devicesToImport.length === 0) {
          showError("No valid data found in Excel file");
          return;
        }

        await apiService.bulkCreateDevices(devicesToImport);
        showSuccess(
          `Successfully imported ${devicesToImport.length} device(s)`
        );
        fetchDevices();
      } catch (error: any) {
        console.error("Error importing Excel:", error);
        showError(
          error.message ||
            "Failed to import Excel file. Please check the format."
        );
      }
    };
    input.click();
  };

  const handleDeviceClick = (device: Device) => {
    setSelectedDevice(device);
    setShowControlPanel(true);
  };

  const handleCreateDevice = async () => {
    try {
      if (!formData.deviceId) {
        alert("Please fill in Device ID");
        return;
      }

      // Convert empty string to null for roomId (optional)
      const deviceData = {
        deviceId: formData.deviceId,
        roomId: formData.roomId || null,
        status: "ACTIVE", // Always ACTIVE for new devices
        totalPorts: formData.totalPorts,
      };

      await apiService.createDevice(deviceData);
      setShowCreateModal(false);
      resetForm();
      fetchDevices();
    } catch (error: any) {
      console.error("Error creating device:", error);
      alert(error.message || "Failed to create device");
    }
  };

  const resetForm = () => {
    setFormData({
      deviceId: "",
      roomId: "",
      totalPorts: 6,
    });
    setPortError("");
  };

  const handleAssignRoom = async () => {
    if (!selectedDevice) return;

    try {
      await apiService.updateDevice(selectedDevice.deviceId, {
        roomId: assignRoomData.roomId || null,
      });
      setShowAssignRoomModal(false);
      setAssignRoomData({ roomId: "" });
      setSelectedDevice(null);
      fetchDevices();
      // Show success modal instead of alert
      setSuccessMessage(
        "Room assigned successfully! Port IDs have been updated."
      );
      setShowSuccessModal(true);
    } catch (error: any) {
      console.error("Error assigning room:", error);
      setErrorMessage(error.message || "Failed to assign room");
      setShowErrorModal(true);
    }
  };

  // Filter devices by Device ID or Room Number
  const filteredDevices = devices.filter(
    (device) =>
      device.deviceId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (device.room?.roomNumber || "")
        .toLowerCase()
        .includes(searchQuery.toLowerCase())
  );

  const getConnectionStatusColor = (status: string) => {
    switch (status) {
      case "ONLINE":
        return "bg-green-100 text-green-800";
      case "OFFLINE":
        return "bg-red-100 text-red-800";
      case "AP_MODE":
        return "bg-yellow-100 text-yellow-800";
      case "CONNECTING":
        return "bg-blue-100 text-blue-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const getSortedDevices = () => {
    if (!sortField) return filteredDevices;

    return [...filteredDevices].sort((a, b) => {
      let aValue: any;
      let bValue: any;

      switch (sortField) {
        case "deviceId":
          aValue = a.deviceId;
          bValue = b.deviceId;
          break;
        case "room":
          aValue = a.room?.roomNumber || "";
          bValue = b.room?.roomNumber || "";
          break;
        case "connection":
          aValue = a.connectionStatus;
          bValue = b.connectionStatus;
          break;
        case "ipAddress":
          aValue = a.ipAddress || "";
          bValue = b.ipAddress || "";
          break;
        case "activePorts":
          aValue = a.ports?.filter((p: any) => p.isActive).length || 0;
          bValue = b.ports?.filter((p: any) => p.isActive).length || 0;
          break;
        default:
          return 0;
      }

      if (sortDirection === "asc") {
        return aValue > bValue ? 1 : aValue < bValue ? -1 : 0;
      } else {
        return aValue < bValue ? 1 : aValue > bValue ? -1 : 0;
      }
    });
  };

  const handleExportExcel = () => {
    // Export only displayed columns - no IDs or hidden data
    const dataToExport = getSortedDevices().map((device) => ({
      "Device ID": device.deviceId,
      Room: device.room?.roomNumber || "N/A",
      Station: device.room?.station?.name || "N/A",
      Connection: device.connectionStatus,
      "IP Address": device.ipAddress || "N/A",
      "Active Ports": `${
        device.ports?.filter((p: any) => p.isActive !== false).length || 0
      }/${device.totalPorts || 6}`,
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Devices");
    XLSX.writeFile(
      workbook,
      `devices_${new Date().toISOString().split("T")[0]}.xlsx`
    );
  };

  const handleExportPDF = () => {
    const headers = [
      "Device ID",
      "Room",
      "Station",
      "Connection",
      "IP Address",
      "Active Ports",
    ];
    const data = getSortedDevices().map((device) => [
      device.deviceId,
      device.room?.roomNumber || "N/A",
      device.room?.station?.name || "N/A",
      device.connectionStatus,
      device.ipAddress || "N/A",
      `${device.ports?.filter((p: any) => p.isActive !== false).length || 0}/${
        device.totalPorts || 6
      }`,
    ]);
    exportTableToPDF(
      "Devices Management",
      "Nurse Calling Devices",
      headers,
      data,
      "Devices"
    );
  };

  const SortIcon = ({ field }: { field: string }) => {
    if (sortField !== field)
      return <ArrowUpDown className="w-4 h-4 text-gray-400" />;
    return sortDirection === "asc" ? (
      <ArrowUp className="w-4 h-4 text-[#0D5A96]" />
    ) : (
      <ArrowDown className="w-4 h-4 text-[#0D5A96]" />
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <div className="flex justify-between items-start mb-6">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">Devices</h2>
              <p className="text-sm text-gray-600">
                Manage nurse calling devices
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowCreateModal(true)}
                className="px-4 py-2 bg-black text-white rounded-lg text-sm font-medium hover:bg-gray-800 transition-colors flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add New Device
              </button>
              <button
                onClick={handleExportExcel}
                className="px-4 py-2 bg-black text-white rounded-lg text-sm font-medium hover:bg-gray-800 transition-colors flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Export Excel
              </button>
              <button
                onClick={handleExportPDF}
                className="px-4 py-2 bg-black text-white rounded-lg text-sm font-medium hover:bg-gray-800 transition-colors flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Export PDF
              </button>
              <button
                onClick={handleImportExcel}
                className="px-4 py-2 bg-black text-white rounded-lg text-sm font-medium hover:bg-gray-800 transition-colors flex items-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Import Excel
              </button>
            </div>
          </div>
          <div className="flex justify-end mb-4">
            <button
              onClick={downloadDevicesTemplate}
              className="text-sm text-[#0D5A96] hover:underline cursor-pointer"
            >
              Download Import Template
            </button>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search by device ID or room number..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] focus:border-transparent"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-gray-600">Loading devices...</p>
          </div>
        ) : filteredDevices.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            <AlertCircle className="w-12 h-12 mx-auto mb-2 text-gray-400" />
            <p>No devices found</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th
                    onClick={() => handleSort("deviceId")}
                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100 transition-colors"
                  >
                    <div className="flex items-center gap-1">
                      Device ID
                      <SortIcon field="deviceId" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("room")}
                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100 transition-colors"
                  >
                    <div className="flex items-center gap-1">
                      Room
                      <SortIcon field="room" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("connection")}
                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100 transition-colors"
                  >
                    <div className="flex items-center gap-1">
                      Connection
                      <SortIcon field="connection" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("ipAddress")}
                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100 transition-colors"
                  >
                    <div className="flex items-center gap-1">
                      IP Address
                      <SortIcon field="ipAddress" />
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("activePorts")}
                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100 transition-colors"
                  >
                    <div className="flex items-center gap-1">
                      Active Ports
                      <SortIcon field="activePorts" />
                    </div>
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {getSortedDevices().map((device) => (
                  <tr key={device.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <Cpu className="w-5 h-5 text-gray-400" />
                        <span className="text-sm font-medium text-gray-900">
                          {device.deviceId}
                        </span>
                        {/* Show "Shared" indicator if device has ports in other rooms */}
                        {device.ports &&
                          device.ports.some(
                            (port: any) =>
                              port.roomId &&
                              device.roomId &&
                              port.roomId !== device.roomId
                          ) && (
                            <span
                              className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800 cursor-help"
                              title="This device serves multiple rooms"
                            >
                              Shared
                            </span>
                          )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {device.room?.roomNumber || "N/A"}
                      {device.room?.station?.name && (
                        <div className="text-xs text-gray-400">
                          {device.room?.station?.name}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        {device.connectionStatus === "ONLINE" ? (
                          <Wifi className="w-4 h-4 text-green-600" />
                        ) : (
                          <WifiOff className="w-4 h-4 text-red-600" />
                        )}
                        <span
                          className={`px-2 py-1 text-xs font-medium rounded-full ${getConnectionStatusColor(
                            device.connectionStatus
                          )}`}
                        >
                          {device.connectionStatus}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {device.ipAddress || "N/A"}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {device.ports?.filter((p: any) => p.isActive !== false)
                        .length || 0}{" "}
                      / {device.totalPorts || 6}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => {
                            setSelectedDevice(device);
                            setShowAssignRoomModal(true);
                          }}
                          className="text-orange-600 hover:text-orange-800 text-xs font-medium cursor-pointer"
                          title={device.room ? "Change Room" : "Assign Room"}
                        >
                          {device.room ? "Change Room" : "Assign Room"}
                        </button>
                        <button
                          onClick={() => handleDeviceClick(device)}
                          className="text-[#0D5A96] hover:text-[#0a4a7a] flex items-center gap-1 cursor-pointer"
                          title="Control Device"
                        >
                          <Settings className="w-4 h-4" />
                          Control
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Device Control Panel Modal */}
      {showControlPanel && selectedDevice && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg w-full max-w-4xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center">
              <h3 className="text-lg font-semibold text-gray-900">
                Device Control: {selectedDevice.deviceId}
              </h3>
              <X
                onClick={async () => {
                  setShowControlPanel(false);
                  setSelectedDevice(null);
                  fetchDevices();
                }}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              />
            </div>
            <div className="p-6">
              <DeviceControlPanel
                preselectedDeviceId={selectedDevice.deviceId}
              />
            </div>
          </div>
        </div>
      )}

      {/* Create Device Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-900">
                Add New Device
              </h3>
              <button
                onClick={() => {
                  setShowCreateModal(false);
                  resetForm();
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
                  Device ID (IMEI) *
                </label>
                <input
                  type="text"
                  value={formData.deviceId}
                  onChange={(e) =>
                    setFormData({ ...formData, deviceId: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                  placeholder="e.g., NCSABCDE or D-201"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Select Room (Optional)
                </label>
                <SearchableDropdown
                  options={rooms.map((room) => ({
                    value: room.id,
                    label: `Room ${room.roomNumber} - ${
                      room.station?.name || "N/A"
                    }`,
                    sublabel: `(${room.roomType})`,
                  }))}
                  value={formData.roomId}
                  onChange={(value) =>
                    setFormData({ ...formData, roomId: value })
                  }
                  placeholder="-- No Room Assignment (Assign Later) --"
                  allowClear
                  emptyMessage="No rooms found"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Device can be assigned to a room later via admin panel. Room
                  assignment will update port IDs automatically.
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Total Ports
                </label>
                <input
                  type="text"
                  value={formData.totalPorts}
                  onChange={(e) => {
                    const val = e.target.value;

                    // Allow empty string for editing
                    if (val === "") {
                      setFormData({ ...formData, totalPorts: 0 });
                      setPortError("");
                      return;
                    }

                    // Only allow numeric input
                    if (!/^\d+$/.test(val)) {
                      return;
                    }

                    const numVal = parseInt(val, 10);

                    // Check if exceeds limit
                    if (numVal > 6) {
                      setPortError("Maximum 6 ports allowed");
                      return;
                    }

                    // Valid input
                    setFormData({ ...formData, totalPorts: numVal });
                    setPortError("");
                  }}
                  className={`w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-[#0D5A96] ${
                    portError ? "border-red-500" : "border-gray-300"
                  }`}
                  placeholder="1-6"
                />
                {portError && (
                  <p className="mt-1 text-sm text-red-600 flex items-center gap-1">
                    <AlertCircle className="w-4 h-4" />
                    {portError}
                  </p>
                )}
                <p className="mt-1 text-xs text-gray-500">
                  Maximum 6 ports allowed
                </p>
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  onClick={() => {
                    setShowCreateModal(false);
                    resetForm();
                  }}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer text-sm"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateDevice}
                  className="px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors cursor-pointer text-sm"
                >
                  Add Device
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Assign Room Modal */}
      {showAssignRoomModal && selectedDevice && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-900">
                Assign Room to Device: {selectedDevice.deviceId}
              </h3>
              <button
                onClick={() => {
                  setShowAssignRoomModal(false);
                  setSelectedDevice(null);
                  setAssignRoomData({ roomId: "" });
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
                  Select Room
                </label>
                <SearchableDropdown
                  options={rooms.map((room) => ({
                    value: room.id,
                    label: `Room ${room.roomNumber} - ${
                      room.station?.name || "N/A"
                    }`,
                    sublabel: `(${room.roomType})`,
                  }))}
                  value={assignRoomData.roomId}
                  onChange={(value) => setAssignRoomData({ roomId: value })}
                  placeholder="-- Unassign Room --"
                  allowClear
                  emptyMessage="No rooms found"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Assigning a room will automatically update all port IDs to use
                  room number format (B-{"{roomNumber}"} or T-{"{roomNumber}"})
                </p>
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  onClick={() => {
                    setShowAssignRoomModal(false);
                    setSelectedDevice(null);
                    setAssignRoomData({ roomId: "" });
                  }}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer text-sm"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAssignRoom}
                  className="px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors cursor-pointer text-sm"
                >
                  Assign Room
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Error Modal */}
      {showErrorModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Error</h3>
              <button
                onClick={() => setShowErrorModal(false)}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-gray-600 mb-6">{errorMessage}</p>
            <div className="flex justify-end">
              <button
                onClick={() => setShowErrorModal(false)}
                className="px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Success Modal */}
      {showSuccessModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-green-600">Success</h3>
              <button
                onClick={() => setShowSuccessModal(false)}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-gray-600 mb-6">{successMessage}</p>
            <div className="flex justify-end">
              <button
                onClick={() => setShowSuccessModal(false)}
                className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DevicesDashboard;
