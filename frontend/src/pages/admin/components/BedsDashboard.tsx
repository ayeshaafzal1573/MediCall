import React, { useState, useEffect } from "react";
import {
  Upload,
  Search,
  Plus,
  Edit,
  Trash2,
  Download,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { apiService } from "../../../services/api";
import * as XLSX from "xlsx";
import { exportTableToPDF } from "../../../utils/pdfExport";
import { downloadBedsTemplate } from "../../../utils/excelTemplates";
import SearchableDropdown from "../../../components/SearchableDropdown";
import Toast from "../../../components/Toast";
import { useTableSort } from "../../../hooks/useTableSort";

interface BedPort {
  id: string;
  portNumber: number;
  portId: string;
  portType: "BED" | "TOILET";
  displayName?: string;
  mqttTopic?: string;
  isActive: boolean;
  notes?: string;
  deviceId: string;
  roomId?: string;
  device?: {
    deviceId: string;
    roomId?: string;
    room?: {
      roomNumber: string;
      station?: {
        id: string;
        name: string;
        floor?: {
          name: string;
        };
      };
    };
  };
  room?: {
    roomNumber: string;
    station?: {
      id: string;
      name: string;
      floor?: {
        name: string;
      };
    };
  };
}

const BedsDashboard: React.FC = () => {
  const [beds, setBeds] = useState<BedPort[]>([]);
  const [stations, setStations] = useState<any[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [selectedBed, setSelectedBed] = useState<BedPort | null>(null);
  const [bedToDelete, setBedToDelete] = useState<string | null>(null);
  const [selectedStationId, setSelectedStationId] = useState("");
  const [selectedRoomId, setSelectedRoomId] = useState("");
  const [formData, setFormData] = useState({
    deviceId: "",
    roomId: "", // Add roomId to formData
    portNumber: 1,
    portId: "",
    portType: "BED" as "BED" | "TOILET",
    displayName: "",
    mqttTopic: "",
    notes: "",
  });

  useEffect(() => {
    fetchBeds();
    fetchStations();
    fetchRooms();
    fetchDevices();
  }, []);

  const showError = (message: string) => {
    setErrorMessage(message);
    setShowErrorModal(true);
  };

  // Toast notification
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  const showToastNotification = (
    message: string,
    type: "success" | "error" = "success",
  ) => {
    setToastMessage(message);
    setToastType(type);
    setShowToast(true);
  };

  const fetchBeds = async () => {
    try {
      setLoading(true);
      const response = await apiService.getBeds();
      setBeds(response.beds);
    } catch (error) {
      console.error("Error fetching beds:", error);
      showError("Failed to fetch beds");
    } finally {
      setLoading(false);
    }
  };

  const fetchStations = async () => {
    try {
      const response = await apiService.getStations();
      setStations(response.stations);
    } catch (error) {
      console.error("Error fetching stations:", error);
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

  const fetchDevices = async () => {
    try {
      const response = await apiService.getDevices();
      setDevices(response.devices);
    } catch (error) {
      console.error("Error fetching devices:", error);
    }
  };

  const handleCreateBed = async () => {
    try {
      if (!selectedStationId) {
        showError("Please select a ward");
        return;
      }
      if (!selectedRoomId) {
        showError("Please select a room");
        return;
      }
      if (!formData.deviceId || !formData.portType) {
        showError("Please fill in all required fields (Device and Port Type)");
        return;
      }
      if (!formData.portNumber || formData.portNumber <= 0) {
        showError("Please enter a valid port number");
        return;
      }

      // Check if port is already assigned to this device
      const existingBed = beds.find(
        (bed) =>
          bed.deviceId === formData.deviceId &&
          bed.portNumber === formData.portNumber,
      );
      if (existingBed) {
        showError(
          `Port ${formData.portNumber} is already assigned to this device (${existingBed.portId})`,
        );
        return;
      }

      // Remove empty string fields so backend can auto-generate them
      const bedData: any = {
        deviceId: formData.deviceId,
        roomId: selectedRoomId, // Send the selected room ID
        portType: formData.portType,
      };

      // Only include optional fields if they have values
      if (formData.portNumber && formData.portNumber > 0) {
        bedData.portNumber = formData.portNumber;
      }
      if (formData.portId && formData.portId.trim()) {
        bedData.portId = formData.portId;
      }
      if (formData.displayName && formData.displayName.trim()) {
        bedData.displayName = formData.displayName;
      }
      if (formData.mqttTopic && formData.mqttTopic.trim()) {
        bedData.mqttTopic = formData.mqttTopic;
      }
      if (formData.notes && formData.notes.trim()) {
        bedData.notes = formData.notes;
      }

      await apiService.createBed(bedData);

      // Also assign the device to this room if it's not already assigned
      const selectedDevice = devices.find((d) => d.id === formData.deviceId);
      if (selectedDevice && selectedDevice.roomId !== selectedRoomId) {
        try {
          await apiService.updateDevice(selectedDevice.deviceId, {
            roomId: selectedRoomId,
          });
          console.log(
            `Device ${selectedDevice.deviceId} assigned to room ${selectedRoomId}`,
          );
        } catch (err) {
          console.error("Error assigning device to room:", err);
          // Don't fail the bed creation if device assignment fails
        }
      }

      // Send MQTT command to configure port type on the device
      if (selectedDevice) {
        try {
          const portTypeValue = formData.portType === "BED" ? "b" : "t";
          await apiService.sendDeviceControl(selectedDevice.deviceId, {
            lt: {
              [formData.portNumber.toString()]: portTypeValue,
            },
          });
          console.log(
            `MQTT command sent: Configure port ${formData.portNumber} as ${formData.portType} (${portTypeValue})`,
          );
        } catch (err) {
          console.error("Error sending MQTT location type command:", err);
          // Don't fail the bed creation if MQTT command fails
          showError(
            "Bed created but MQTT command failed. Please use Device Control Panel to configure port type.",
          );
        }
      }

      setShowCreateModal(false);
      resetForm();
      setSelectedStationId("");
      setSelectedRoomId("");
      fetchBeds();
      fetchDevices(); // Refresh devices to show updated room assignment
    } catch (error: any) {
      console.error("Error creating bed:", error);
      showError(error.message || "Failed to create bed");
    }
  };

  const handleUpdateBed = async () => {
    if (!selectedBed) return;
    try {
      if (!selectedStationId) {
        showError("Please select a ward");
        return;
      }
      if (!selectedRoomId) {
        showError("Please select a room");
        return;
      }
      if (!formData.deviceId || !formData.portType) {
        showError("Please fill in all required fields");
        return;
      }
      if (!formData.portNumber || formData.portNumber <= 0) {
        showError("Please enter a valid port number");
        return;
      }

      // Check if port is already assigned to this device (excluding current bed)
      const existingBed = beds.find(
        (bed) =>
          bed.id !== selectedBed.id &&
          bed.deviceId === formData.deviceId &&
          bed.portNumber === formData.portNumber,
      );
      if (existingBed) {
        showError(
          `Port ${formData.portNumber} is already assigned to this device (${existingBed.portId})`,
        );
        return;
      }

      await apiService.updateBed(selectedBed.id, {
        ...formData,
        roomId: selectedRoomId, // Send the selected room ID
      });

      // Also assign the device to this room if it's not already assigned
      const selectedDevice = devices.find((d) => d.id === formData.deviceId);
      if (selectedDevice && selectedDevice.roomId !== selectedRoomId) {
        try {
          await apiService.updateDevice(selectedDevice.deviceId, {
            roomId: selectedRoomId,
          });
          console.log(
            `Device ${selectedDevice.deviceId} assigned to room ${selectedRoomId}`,
          );
        } catch (err) {
          console.error("Error assigning device to room:", err);
          // Don't fail the bed update if device assignment fails
        }
      }

      // Send MQTT command to configure port type on the device
      if (selectedDevice) {
        try {
          const portTypeValue = formData.portType === "BED" ? "b" : "t";
          await apiService.sendDeviceControl(selectedDevice.deviceId, {
            lt: {
              [formData.portNumber.toString()]: portTypeValue,
            },
          });
          console.log(
            `MQTT command sent: Configure port ${formData.portNumber} as ${formData.portType} (${portTypeValue})`,
          );
        } catch (err) {
          console.error("Error sending MQTT location type command:", err);
          // Don't fail the bed update if MQTT command fails
          showError(
            "Bed updated but MQTT command failed. Please use Device Control Panel to configure port type.",
          );
        }
      }

      setShowEditModal(false);
      setSelectedBed(null);
      resetForm();
      fetchBeds();
      fetchDevices(); // Refresh devices to show updated room assignment
    } catch (error: any) {
      console.error("Error updating bed:", error);
      showError(error.message || "Failed to update bed");
    }
  };

  const handleDeleteBed = async (bedId: string) => {
    setBedToDelete(bedId);
    setShowDeleteModal(true);
  };

  const confirmDelete = async () => {
    if (!bedToDelete) return;
    try {
      await apiService.deleteBed(bedToDelete);
      setShowDeleteModal(false);
      setBedToDelete(null);
      fetchBeds();
    } catch (error: any) {
      console.error("Error deleting bed:", error);
      showError(error.message || "Failed to delete bed");
    }
  };

  const openEditModal = (bed: BedPort) => {
    setSelectedBed(bed);
    // Set station and room based on bed's actual room assignment
    if (bed.room) {
      setSelectedStationId(bed.room.station?.id || "");
      setSelectedRoomId(bed.roomId || "");
    } else if (bed.roomId) {
      // Fallback: if room object not loaded, find it from rooms list
      const bedRoom = rooms.find((r) => r.id === bed.roomId);
      if (bedRoom) {
        setSelectedStationId(bedRoom.stationId || "");
        setSelectedRoomId(bed.roomId);
      }
    }
    setFormData({
      deviceId: bed.deviceId,
      roomId: bed.roomId || "",
      portNumber: bed.portNumber,
      portId: bed.portId,
      portType: bed.portType,
      displayName: bed.displayName || "",
      mqttTopic: bed.mqttTopic || "",
      notes: bed.notes || "",
    });
    setShowEditModal(true);
  };

  const resetForm = () => {
    setFormData({
      deviceId: "",
      roomId: "",
      portNumber: 1,
      portId: "",
      portType: "BED",
      displayName: "",
      mqttTopic: "",
      notes: "",
    });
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

        // Map Excel data to bed format
        const bedsToImport = jsonData.map((row: any) => {
          const deviceIdStr = (row.DeviceId || row.deviceId)?.toString();
          const foundDevice = devices.find((d) => d.deviceId === deviceIdStr);

          // Try to infer room from PortId if RoomNumber is missing
          let roomNumber = (row.RoomNumber || row.roomNumber)?.toString();
          if (!roomNumber && row.PortId) {
            const parts = row.PortId.split("-");
            if (parts.length > 1) roomNumber = parts[1];
          }

          const foundRoom = rooms.find(
            (r) => r.roomNumber?.toString() === roomNumber,
          );

          return {
            deviceId: foundDevice?.id || null, // Allow null if device not found
            roomId: foundRoom?.id || null,
            portNumber: parseInt(row.PortNumber || row.portNumber, 10),
            portId: (row.PortId || row.portId)?.toString(),
            portType: (row.PortType || row.portType || "BED").toUpperCase(),
            displayName: row.DisplayName || row.displayName || "",
            isActive: row.IsActive !== undefined ? row.IsActive : true,
          };
        });

        if (bedsToImport.length === 0) {
          showToastNotification("No valid data found in Excel file", "error");
          return;
        }

        await apiService.bulkCreateBeds(bedsToImport);
        showToastNotification(
          `Successfully imported ${bedsToImport.length} bed(s)`,
          "success",
        );
        fetchBeds();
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

  const handleExportExcel = () => {
    // Export only displayed columns - no IDs or hidden data
    const dataToExport = sortedData.map((bed) => ({
      "Port ID": bed.portId,
      "Port #": bed.portNumber,
      Type: bed.portType,
      "Display Name": bed.displayName || "-",
      "Device ID": bed.device?.deviceId || "N/A",
      Room: bed.room?.roomNumber || bed.device?.room?.roomNumber || "N/A",
      Ward: bed.room?.station?.name || bed.device?.room?.station?.name || "",
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Beds");
    XLSX.writeFile(
      workbook,
      `beds_${new Date().toISOString().split("T")[0]}.xlsx`,
    );
  };

  const handleExportPDF = () => {
    const headers = [
      "Port ID",
      "Port #",
      "Type",
      "Display Name",
      "Device ID",
      "Room/Ward",
    ];
    const data = sortedData.map((bed) => [
      bed.portId,
      bed.portNumber.toString(),
      bed.portType,
      bed.displayName || "-",
      bed.device?.deviceId || "N/A",
      `${bed.room?.roomNumber || bed.device?.room?.roomNumber || "N/A"}${
        bed.room?.station?.name || bed.device?.room?.station?.name
          ? ` (${bed.room?.station?.name || bed.device?.room?.station?.name})`
          : ""
      }`,
    ]);
    exportTableToPDF(
      "Beds Management",
      "Bed and Toilet Port Assignments",
      headers,
      data,
      "Beds",
    );
  };

  const filteredBeds = beds.filter(
    (bed) =>
      bed.portId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      bed.portType.toLowerCase().includes(searchQuery.toLowerCase()) ||
      bed.displayName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      bed.device?.deviceId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      bed.device?.room?.roomNumber
        .toLowerCase()
        .includes(searchQuery.toLowerCase()),
  );

  // Add sorting support
  type SortableBed = BedPort & {
    deviceIdValue: string;
    roomStation: string;
  };

  const sortableBeds: SortableBed[] = filteredBeds.map((bed) => ({
    ...bed,
    deviceIdValue: bed.device?.deviceId || "",
    roomStation: bed.device?.room
      ? `${bed.device.room.roomNumber} / ${bed.device.room.station?.name || ""}`
      : "",
  }));

  const { sortedData, handleSort, sortConfig, getSortIcon, getSortClass } =
    useTableSort<SortableBed>(sortableBeds);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <div className="flex justify-between items-start mb-6">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">
                Beds Management
              </h2>
              <p className="text-sm text-gray-600">
                Manage bed and toilet port assignments for each device
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowCreateModal(true)}
                style={{ backgroundColor: "#0F766E" }}
                className="px-4 py-2 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add New Bed
              </button>
              <button
                onClick={handleExportExcel}
                style={{ backgroundColor: "#0F766E" }}
                className="px-4 py-2 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Export Excel
              </button>
              <button
                onClick={handleExportPDF}
                style={{ backgroundColor: "#0F766E" }}
                className="px-4 py-2 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Export PDF
              </button>
              <button
                onClick={handleImportExcel}
                style={{ backgroundColor: "#0F766E" }}
                className="px-4 py-2 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Import Excel
              </button>
            </div>
          </div>
          <div className="flex justify-end mb-4">
            <button
              onClick={downloadBedsTemplate}
              className="text-sm text-[#0D9488] hover:underline cursor-pointer"
            >
              Download Import Template
            </button>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search beds by port ID, type, device, or room..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D9488] focus:border-transparent"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 border-4 border-teal-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-gray-600">Loading beds...</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th
                    onClick={() => handleSort("portId")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass(
                      "portId",
                    )}`}
                  >
                    <div className="flex items-center gap-1">
                      Port ID
                      {getSortIcon("portId") && (
                        <span className="text-gray-400">
                          {getSortIcon("portId")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("portNumber")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass(
                      "portNumber",
                    )}`}
                  >
                    <div className="flex items-center gap-1">
                      Port #
                      {getSortIcon("portNumber") && (
                        <span className="text-gray-400">
                          {getSortIcon("portNumber")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("portType")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass(
                      "portType",
                    )}`}
                  >
                    <div className="flex items-center gap-1">
                      Type
                      {getSortIcon("portType") && (
                        <span className="text-gray-400">
                          {getSortIcon("portType")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("displayName")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass(
                      "displayName",
                    )}`}
                  >
                    <div className="flex items-center gap-1">
                      Display Name
                      {getSortIcon("displayName") && (
                        <span className="text-gray-400">
                          {getSortIcon("displayName")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("deviceIdValue")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass(
                      "deviceIdValue",
                    )}`}
                  >
                    <div className="flex items-center gap-1">
                      Device ID
                      {getSortIcon("deviceIdValue") && (
                        <span className="text-gray-400">
                          {getSortIcon("deviceIdValue")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("roomStation")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass(
                      "roomStation",
                    )}`}
                  >
                    <div className="flex items-center gap-1">
                      Room/Ward
                      {getSortIcon("roomStation") && (
                        <span className="text-gray-400">
                          {getSortIcon("roomStation")}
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
                {sortedData.map((bed) => (
                  <tr key={bed.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">
                        {bed.portId}
                      </div>
                      {bed.mqttTopic && (
                        <div className="text-xs text-gray-500">
                          {bed.mqttTopic}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {bed.portNumber}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-1 text-xs font-medium rounded-full ${
                          bed.portType === "BED"
                            ? "bg-teal-100 text-teal-800"
                            : "bg-purple-100 text-purple-800"
                        }`}
                      >
                        {bed.portType}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {bed.displayName || "-"}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      <div className="flex items-center gap-2">
                        <span>{bed.device?.deviceId || "N/A"}</span>
                        {/* Show "Shared" indicator if bed's room differs from device's room */}
                        {bed.roomId &&
                          bed.device?.roomId &&
                          bed.roomId !== bed.device.roomId && (
                            <span
                              className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-teal-100 text-teal-800 cursor-help"
                              title="This bed uses a device from another room"
                            >
                              Shared
                            </span>
                          )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {bed.room?.roomNumber ||
                        bed.device?.room?.roomNumber ||
                        "N/A"}
                      {(bed.room?.station || bed.device?.room?.station) && (
                        <div className="text-xs text-gray-400">
                          {bed.room?.station?.name ||
                            bed.device?.room?.station?.name}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openEditModal(bed)}
                          className="text-teal-600 hover:text-teal-900 cursor-pointer"
                          title="Edit"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteBed(bed.id)}
                          className="text-red-600 hover:text-red-900 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {sortedData.length === 0 && (
              <div className="p-12 text-center text-gray-500">
                No beds found matching your search.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create Bed Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            {/* Header with close button */}
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold">Add New Bed</h3>
              <button
                onClick={() => {
                  setShowCreateModal(false);
                  resetForm();
                }}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Station *
                </label>
                <SearchableDropdown
                  options={stations.map((station) => ({
                    value: station.id,
                    label: `${station.name}`,
                    sublabel: `- Floor ${station.floor?.floorNumber || "N/A"}`,
                  }))}
                  value={selectedStationId}
                  onChange={(value) => {
                    setSelectedStationId(value);
                    setSelectedRoomId(""); // Reset room when station changes
                  }}
                  placeholder="Select Station"
                  emptyMessage="No stations found"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Room *
                </label>
                <SearchableDropdown
                  options={rooms
                    .filter((room) => room.stationId === selectedStationId)
                    .map((room) => ({
                      value: room.id,
                      label: `Room ${room.roomNumber}`,
                      sublabel: `- ${
                        room.roomType?.name || room.roomType?.code || "N/A"
                      }`,
                    }))}
                  value={selectedRoomId}
                  onChange={(value) => setSelectedRoomId(value)}
                  disabled={!selectedStationId}
                  placeholder="Select Room"
                  emptyMessage="No rooms found in this station"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Select a station first to see available rooms
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Device *
                </label>
                <SearchableDropdown
                  options={devices
                    .filter((device) => device.roomId === selectedRoomId)
                    .map((device) => {
                      const activePorts =
                        device.ports?.filter((p: any) => p.isActive !== false)
                          .length || 0;
                      const totalPorts = device.totalPorts || 6;
                      return {
                        value: device.id,
                        label: device.deviceId,
                        sublabel: `(${activePorts}/${totalPorts} ports)`,
                      };
                    })}
                  value={formData.deviceId}
                  onChange={(value) =>
                    setFormData({ ...formData, deviceId: value })
                  }
                  disabled={!selectedRoomId}
                  placeholder="Select Device"
                  emptyMessage="No devices found in this room"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Shows devices in selected room with active ports count
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Port Number *
                </label>
                <select
                  value={formData.portNumber}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      portNumber: parseInt(e.target.value, 10),
                    })
                  }
                  disabled={!formData.deviceId}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D9488] disabled:bg-gray-100"
                >
                  {[1, 2, 3, 4, 5, 6].map((portNum) => {
                    const selectedDevice = devices.find(
                      (d) => d.id === formData.deviceId,
                    );
                    const isPortAssigned = selectedDevice?.ports?.some(
                      (p: any) => p.portNumber === portNum,
                    );
                    return (
                      <option key={portNum} value={portNum}>
                        Port {portNum}{" "}
                        {isPortAssigned ? "(Assigned)" : "(Available)"}
                      </option>
                    );
                  })}
                </select>
                <p className="text-xs text-gray-500 mt-1">
                  Select port number - shows assigned/available status
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Port Type *
                </label>
                <select
                  value={formData.portType}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      portType: e.target.value as "BED" | "TOILET",
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D9488]"
                >
                  <option value="BED">BED</option>
                  <option value="TOILET">TOILET</option>
                </select>
                <p className="text-xs text-gray-500 mt-1">
                  Port ID will be auto-generated (B-{"{room}"} or T-{"{room}"})
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={formData.displayName}
                  onChange={(e) =>
                    setFormData({ ...formData, displayName: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D9488]"
                  placeholder="e.g., Bed 1, Main Toilet"
                />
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
                  onClick={handleCreateBed}
                  style={{ backgroundColor: "#0F766E" }}
                  className="px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer text-sm"
                >
                  Add Bed
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Bed Modal */}
      {showEditModal && selectedBed && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md max-h-[90vh] overflow-y-auto scrollbar-hide">
            {/* Header with close button */}
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold">Edit Bed</h3>
              <button
                onClick={() => {
                  setShowEditModal(false);
                  setSelectedBed(null);
                  resetForm();
                }}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Station *
                </label>
                <SearchableDropdown
                  options={stations.map((station) => ({
                    value: station.id,
                    label: `${station.name}`,
                    sublabel: `- Floor ${station.floor?.floorNumber || "N/A"}`,
                  }))}
                  value={selectedStationId}
                  onChange={(value) => {
                    setSelectedStationId(value);
                    setSelectedRoomId(""); // Reset room when station changes
                    setFormData({ ...formData, deviceId: "" }); // Reset device
                  }}
                  placeholder="Select Station"
                  emptyMessage="No stations found"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Room *
                </label>
                <SearchableDropdown
                  options={rooms
                    .filter((room) => room.stationId === selectedStationId)
                    .map((room) => ({
                      value: room.id,
                      label: `Room ${room.roomNumber}`,
                      sublabel: `- ${
                        room.roomType?.name || room.roomType?.code || "N/A"
                      }`,
                    }))}
                  value={selectedRoomId}
                  onChange={(value) => {
                    setSelectedRoomId(value);
                    setFormData({ ...formData, deviceId: "" }); // Reset device when room changes
                  }}
                  disabled={!selectedStationId}
                  placeholder="Select Room"
                  emptyMessage="No rooms found in this station"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Select a station first to see available rooms
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Device *
                </label>
                <SearchableDropdown
                  options={devices
                    .filter(
                      (device) =>
                        device.roomId === selectedRoomId ||
                        device.roomId === null,
                    )
                    .map((device) => {
                      const activePorts =
                        device.ports?.filter((p: any) => p.isActive !== false)
                          .length || 0;
                      const totalPorts = device.totalPorts || 6;
                      return {
                        value: device.id,
                        label: device.deviceId,
                        sublabel: `(${activePorts}/${totalPorts} ports)`,
                      };
                    })}
                  value={formData.deviceId}
                  onChange={(value) =>
                    setFormData({ ...formData, deviceId: value })
                  }
                  disabled={!selectedRoomId}
                  placeholder="Select Device"
                  emptyMessage="No devices found"
                />
                <p className="text-xs text-gray-500 mt-1">
                  Shows devices in room and unassigned devices
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Port Number *
                </label>
                <select
                  value={formData.portNumber}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      portNumber: parseInt(e.target.value, 10),
                    })
                  }
                  disabled={!formData.deviceId}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D9488] disabled:bg-gray-100"
                >
                  {[1, 2, 3, 4, 5, 6].map((portNum) => {
                    const selectedDevice = devices.find(
                      (d) => d.id === formData.deviceId,
                    );
                    const isPortAssigned = selectedDevice?.ports?.some(
                      (p: any) =>
                        p.portNumber === portNum && p.id !== selectedBed?.id,
                    );
                    return (
                      <option key={portNum} value={portNum}>
                        Port {portNum}{" "}
                        {isPortAssigned ? "(Assigned)" : "(Available)"}
                      </option>
                    );
                  })}
                </select>
                <p className="text-xs text-gray-500 mt-1">
                  Select port number - shows assigned/available status
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Port Type *
                </label>
                <select
                  value={formData.portType}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      portType: e.target.value as "BED" | "TOILET",
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D9488]"
                >
                  <option value="BED">BED</option>
                  <option value="TOILET">TOILET</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={formData.displayName}
                  onChange={(e) =>
                    setFormData({ ...formData, displayName: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D9488]"
                />
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  onClick={() => {
                    setShowEditModal(false);
                    setSelectedBed(null);
                    resetForm();
                  }}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer text-sm"
                >
                  Cancel
                </button>
                <button
                  onClick={handleUpdateBed}
                  style={{ backgroundColor: "#0F766E" }}
                  className="px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer text-sm"
                >
                  Update Bed
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-xl font-semibold mb-4 text-gray-900">
              Delete Bed?
            </h3>
            <p className="text-gray-600 mb-6">
              Are you sure you want to delete this bed? This action cannot be
              undone.
            </p>
            <div className="flex gap-3">
              <button
                onClick={confirmDelete}
                style={{ backgroundColor: "#0F766E" }}
                className="flex-1 px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer"
              >
                Yes
              </button>
              <button
                onClick={() => {
                  setShowDeleteModal(false);
                  setBedToDelete(null);
                }}
                style={{ backgroundColor: "#0F766E" }}
                className="flex-1 px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer"
              >
                No
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Error Modal */}
      {showErrorModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-xl font-semibold mb-4 text-gray-900">Error</h3>
            <p className="text-gray-600 mb-6">{errorMessage}</p>
            <div className="flex justify-end">
              <button
                onClick={() => setShowErrorModal(false)}
                style={{ backgroundColor: "#0F766E" }}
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

export default BedsDashboard;
