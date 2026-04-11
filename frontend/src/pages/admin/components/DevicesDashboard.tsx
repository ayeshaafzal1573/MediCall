import React, { useState, useEffect, useRef } from "react";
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
  Edit,
  Trash2,
} from "lucide-react";
import { apiService } from "../../../services/api";
import type { Device } from "../../../types";
import DeviceControlPanel from "./DeviceControlPanel";
import SearchableDropdown from "../../../components/SearchableDropdown";
import * as XLSX from "xlsx";
import { exportTableToPDF } from "../../../utils/pdfExport";
import { downloadDevicesTemplate } from "../../../utils/excelTemplates";
import Toast from "../../../components/Toast";
import { useTableSort } from "../../../hooks/useTableSort";
import { useNavigate } from "react-router-dom";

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
  // Toast notification
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [showAssignRoomModal, setShowAssignRoomModal] = useState(false);
  const [assignRoomData, setAssignRoomData] = useState({
    roomId: "",
  });
  const [portError, setPortError] = useState("");
  const [formData, setFormData] = useState({
    deviceId: "",
    roomId: "", // Optional - can be empty string (will be null)
    totalPorts: 6,
  });
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingDevice, setEditingDevice] = useState<Device | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deviceToDelete, setDeviceToDelete] = useState<Device | null>(null);
  const navigate = useNavigate();

  // Track if this is the first load to show loading spinner only initially
  const isFirstLoad = useRef(true);

  useEffect(() => {
    fetchDevices();
    fetchRooms();

    // Poll for new devices every 10 seconds to catch devices added via ingestion script
    const interval = setInterval(() => {
      fetchDevices(true); // silent refresh (no loading spinner)
    }, 10000);

    return () => clearInterval(interval);
  }, []);

  const fetchDevices = async (silent = false) => {
    try {
      // Only show loading on first load, not on background refreshes
      if (!silent && isFirstLoad.current) {
        setLoading(true);
      }
      const response = await apiService.getDevices();
      setDevices(response.devices);
      isFirstLoad.current = false;
    } catch (error) {
      console.error("Error fetching devices:", error);
    } finally {
      if (!silent) {
        setLoading(false);
      }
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

  const showToastNotification = (
    message: string,
    type: "success" | "error" = "success",
  ) => {
    setToastMessage(message);
    setToastType(type);
    setShowToast(true);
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
                }". Device will be imported without a room.`,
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
          showToastNotification("No valid data found in Excel file", "error");
          return;
        }

        // Use bulk API
        const result = await apiService.bulkCreateDevices(devicesToImport);

        // Show appropriate toast based on results
        if (result.created === 0) {
          showToastNotification(
            `Import failed. ${result.failed} device(s) could not be created.`,
            "error",
          );
        } else if (result.failed > 0) {
          showToastNotification(
            `Partial import: ${result.created} created, ${result.failed} failed`,
            "error",
          );
        } else {
          showToastNotification(
            `Successfully imported ${result.created} device(s)`,
            "success",
          );
        }
        fetchDevices();
      } catch (error: any) {
        console.error("Error importing Excel:", error);
        showToastNotification(
          error.message ||
            "Failed to import Excel file. Please check the format.",
          "error",
        );
      }
    };
    input.click();
  };

  const handleDeviceClick = (device: Device) => {
    setSelectedDevice(device);
    setShowControlPanel(true);
  };

  const handleEditClick = (device: Device) => {
    setEditingDevice(device);
    setFormData({
      deviceId: device.deviceId,
      roomId: device.roomId || "",
      totalPorts: device.totalPorts || 6,
    });
    setShowEditModal(true);
  };

  const handleUpdateDevice = async () => {
    if (!editingDevice) return;
    try {
      await apiService.updateDevice(editingDevice.deviceId, {
        roomId: formData.roomId || null,
        displayName: `Device ${formData.deviceId}`, // Default display name
      });
      setShowEditModal(false);
      setEditingDevice(null);
      resetForm();
      fetchDevices();
      showToastNotification("Device updated successfully!");
    } catch (error: any) {
      console.error("Error updating device:", error);
      showError(error.message || "Failed to update device");
    }
  };

  const handleDeleteClick = (device: Device) => {
    setDeviceToDelete(device);
    setShowDeleteConfirm(true);
  };

  const confirmDelete = async () => {
    if (!deviceToDelete) return;
    try {
      await apiService.deleteDevice(deviceToDelete.deviceId);
      setShowDeleteConfirm(false);
      setDeviceToDelete(null);
      fetchDevices();
      showToastNotification("Device deleted successfully!");
    } catch (error: any) {
      console.error("Error deleting device:", error);
      showError(error.message || "Failed to delete device");
    }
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
      // Show toast notification
      showToastNotification(
        "Room assigned successfully! Port IDs have been updated.",
        "success",
      );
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
        .includes(searchQuery.toLowerCase()),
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

  // Add sorting support
  type SortableDevice = Device & {
    roomNumber: string;
    stationName: string;
    activePortsCount: number;
  };

  const sortableDevices: SortableDevice[] = filteredDevices.map((device) => ({
    ...device,
    roomNumber: device.room?.roomNumber || "",
    stationName: device.room?.station?.name || "",
    activePortsCount:
      device.ports?.filter((p: any) => p.isActive !== false).length || 0,
  }));

  const { sortedData, handleSort, getSortIcon, getSortClass } =
    useTableSort<SortableDevice>(sortableDevices);

  const handleExportExcel = () => {
    // Export only displayed columns - no IDs or hidden data
    const dataToExport = sortedData.map((device) => ({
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
      `devices_${new Date().toISOString().split("T")[0]}.xlsx`,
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
    const data = sortedData.map((device) => [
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
      "Devices",
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <div className="flex justify-between items-start mb-6">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">
                Devices Management
              </h2>
              <p className="text-sm text-gray-600">
                Manage nurse calling devices
              </p>
              <p className="text-xs text-blue-600 mt-1">
                💡 To assign rooms to devices, go to{" "}
                <button
                  onClick={() => navigate("/dashboard/beds")}
                  className="font-bold underline hover:text-blue-800 cursor-pointer"
                >
                  Beds Management
                </button>{" "}
                and add beds/ports for each device.
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowCreateModal(true)}
                style={{ backgroundColor: "#4F90C0" }}
                className="px-4 py-2 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add New Device
              </button>
              <button
                onClick={handleExportExcel}
                style={{ backgroundColor: "#4F90C0" }}
                className="px-4 py-2 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Export Excel
              </button>
              <button
                onClick={handleExportPDF}
                style={{ backgroundColor: "#4F90C0" }}
                className="px-4 py-2 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Export PDF
              </button>
              <button
                onClick={handleImportExcel}
                style={{ backgroundColor: "#4F90C0" }}
                className="px-4 py-2 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer"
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
        ) : sortedData.length === 0 ? (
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
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass(
                      "deviceId",
                    )}`}
                  >
                    <div className="flex items-center gap-1">
                      Device ID
                      {getSortIcon("deviceId") && (
                        <span className="text-gray-400">
                          {getSortIcon("deviceId")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("roomNumber")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass(
                      "roomNumber",
                    )}`}
                  >
                    <div className="flex items-center gap-1">
                      Room
                      {getSortIcon("roomNumber") && (
                        <span className="text-gray-400">
                          {getSortIcon("roomNumber")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("connectionStatus")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass(
                      "connectionStatus",
                    )}`}
                  >
                    <div className="flex items-center gap-1">
                      Connection
                      {getSortIcon("connectionStatus") && (
                        <span className="text-gray-400">
                          {getSortIcon("connectionStatus")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("ipAddress")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass(
                      "ipAddress",
                    )}`}
                  >
                    <div className="flex items-center gap-1">
                      IP Address
                      {getSortIcon("ipAddress") && (
                        <span className="text-gray-400">
                          {getSortIcon("ipAddress")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("activePortsCount")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass(
                      "activePortsCount",
                    )}`}
                  >
                    <div className="flex items-center gap-1">
                      Active Ports
                      {getSortIcon("activePortsCount") && (
                        <span className="text-gray-400">
                          {getSortIcon("activePortsCount")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {sortedData.map((device) => (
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
                              port.roomId !== device.roomId,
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
                            device.connectionStatus,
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
                          onClick={() => handleDeviceClick(device)}
                          className="text-[#0D5A96] hover:text-[#0a4a7a] flex items-center gap-1 cursor-pointer"
                          title="Control Device"
                        >
                          <Settings className="w-4 h-4" />
                          Control
                        </button>
                        <button
                          onClick={() => handleEditClick(device)}
                          className="text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
                          title="Edit Device"
                        >
                          <Edit className="w-4 h-4" />
                          Edit
                        </button>
                        <button
                          onClick={() => handleDeleteClick(device)}
                          className="text-red-600 hover:text-red-800 flex items-center gap-1 cursor-pointer"
                          title="Delete Device"
                        >
                          <Trash2 className="w-4 h-4" />
                          Delete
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
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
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
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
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
                    sublabel: `(${
                      room.roomType?.name || room.roomType?.code || "N/A"
                    })`,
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
                  style={{ backgroundColor: "#4F90C0" }}
                  className="px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer text-sm"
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
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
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
                    sublabel: `(${
                      room.roomType?.name || room.roomType?.code || "N/A"
                    })`,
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
                  style={{ backgroundColor: "#4F90C0" }}
                  className="px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer text-sm"
                >
                  Assign Room
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Device Modal */}
      {showEditModal && editingDevice && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-900">
                Edit Device: {editingDevice.deviceId}
              </h3>
              <button
                onClick={() => {
                  setShowEditModal(false);
                  setEditingDevice(null);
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
                  Device ID (IMEI)
                </label>
                <input
                  type="text"
                  value={formData.deviceId}
                  disabled
                  className="w-full px-3 py-2 border border-gray-200 bg-gray-50 text-gray-500 rounded-lg cursor-not-allowed"
                />
                <p className="text-xs text-gray-400 mt-1">
                  Device ID cannot be changed.
                </p>
              </div>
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
                    sublabel: `(${
                      room.roomType?.name || room.roomType?.code || "N/A"
                    })`,
                  }))}
                  value={formData.roomId}
                  onChange={(value) =>
                    setFormData({ ...formData, roomId: value })
                  }
                  placeholder="-- No Room Assignment --"
                  allowClear
                  emptyMessage="No rooms found"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Total Ports
                </label>
                <input
                  type="text"
                  value={formData.totalPorts}
                  disabled
                  className="w-full px-3 py-2 border border-gray-200 bg-gray-50 text-gray-500 rounded-lg cursor-not-allowed"
                />
                <p className="mt-1 text-xs text-gray-400">
                  Total ports cannot be changed after creation.
                </p>
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  onClick={() => {
                    setShowEditModal(false);
                    setEditingDevice(null);
                    resetForm();
                  }}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer text-sm"
                >
                  Cancel
                </button>
                <button
                  onClick={handleUpdateDevice}
                  style={{ backgroundColor: "#4F90C0" }}
                  className="px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer text-sm"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && deviceToDelete && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-sm">
            <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-red-500" />
              Delete Device
            </h3>
            <p className="text-gray-600 mb-6">
              Are you sure you want to delete device{" "}
              <span className="font-semibold text-gray-900">
                {deviceToDelete.deviceId}
              </span>
              ? This action cannot be undone and will delete all associated
              data.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowDeleteConfirm(false);
                  setDeviceToDelete(null);
                }}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer text-sm"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors cursor-pointer text-sm"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Error Modal */}
      {showErrorModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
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
                style={{ backgroundColor: "#4F90C0" }}
                className="px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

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

export default DevicesDashboard;
