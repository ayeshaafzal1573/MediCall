import React, { useState, useEffect } from "react";
import {
  Upload,
  Search,
  Plus,
  Edit,
  Trash2,
  Download,
  X,
  Settings,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { apiService } from "../../../services/api";
import * as XLSX from "xlsx";
import { exportTableToPDF } from "../../../utils/pdfExport";
import { downloadRoomsTemplate } from "../../../utils/excelTemplates";
import SearchableDropdown from "../../../components/SearchableDropdown";
import Toast from "../../../components/Toast";
import { useTableSort } from "../../../hooks/useTableSort";

interface RoomType {
  id: string;
  code: string;
  name: string;
  shortName?: string;
  description?: string;
  isDefault: boolean;
  isActive: boolean;
}

interface Room {
  id: string;
  roomNumber: string;
  roomTypeId: string;
  roomType?: RoomType;
  displayName?: string;
  description?: string;
  stationId: string;
  isActive: boolean;
  station?: {
    id: string;
    name: string;
    floor?: {
      name: string;
      floorNumber: number;
    };
  };
  devices?: any[];
  ports?: any[]; // Ports assigned to this room
}

const RoomsDashboard: React.FC = () => {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [stations, setStations] = useState<any[]>([]);
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [showCreateRoomTypeModal, setShowCreateRoomTypeModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [roomToDelete, setRoomToDelete] = useState<string | null>(null);
  const [roomTypeToDelete, setRoomTypeToDelete] = useState<string | null>(null);
  const [showDeleteRoomTypeModal, setShowDeleteRoomTypeModal] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [formData, setFormData] = useState({
    roomNumber: "",
    roomTypeId: "",
    displayName: "",
    description: "",
    stationId: "",
    isActive: true,
  });
  const [newRoomType, setNewRoomType] = useState({
    name: "",
    shortName: "",
    description: "",
  });
  const [editingRoomType, setEditingRoomType] = useState<RoomType | null>(null);

  useEffect(() => {
    fetchRooms();
    fetchStations();
    fetchRoomTypes();
  }, []);

  const fetchRooms = async () => {
    try {
      setLoading(true);
      const response = await apiService.getRooms();
      setRooms(response.rooms);
    } catch (error) {
      console.error("Error fetching rooms:", error);
      showError("Failed to fetch rooms");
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

  const fetchRoomTypes = async () => {
    try {
      const response = await apiService.getRoomTypes();
      setRoomTypes(response.roomTypes);
    } catch (error) {
      console.error("Error fetching room types:", error);
    }
  };

  const showError = (message: string) => {
    setErrorMessage(message);
    setShowErrorModal(true);
  };

  const showToastMessage = (
    message: string,
    type: "success" | "error" = "success",
  ) => {
    setToastMessage(message);
    setToastType(type);
    setShowToast(true);
    setTimeout(() => setShowToast(false), 3000);
  };

  const handleCreateRoom = async () => {
    try {
      if (!formData.roomNumber || !formData.roomTypeId || !formData.stationId) {
        showError("Please fill in all required fields");
        return;
      }

      await apiService.createRoom(formData);
      setShowCreateModal(false);
      resetForm();
      fetchRooms();
    } catch (error: any) {
      console.error("Error creating room:", error);
      showError(error.message || "Failed to create room");
    }
  };

  const handleUpdateRoom = async () => {
    if (!selectedRoom) return;
    try {
      await apiService.updateRoom(selectedRoom.id, formData);
      setShowEditModal(false);
      setSelectedRoom(null);
      resetForm();
      fetchRooms();
    } catch (error: any) {
      console.error("Error updating room:", error);
      alert(error.message || "Failed to update room");
    }
  };

  const handleDeleteRoom = async (roomId: string) => {
    setRoomToDelete(roomId);
    setShowDeleteModal(true);
  };

  const confirmDelete = async () => {
    if (!roomToDelete) return;
    try {
      await apiService.deleteRoom(roomToDelete);
      setShowDeleteModal(false);
      setRoomToDelete(null);
      fetchRooms();
    } catch (error: any) {
      console.error("Error deleting room:", error);
      alert(error.message || "Failed to delete room");
    }
  };

  const openEditModal = (room: Room) => {
    setSelectedRoom(room);
    setFormData({
      roomNumber: room.roomNumber,
      roomTypeId: room.roomTypeId,
      displayName: room.displayName || "",
      description: room.description || "",
      stationId: room.stationId,
      isActive: room.isActive,
    });
    setShowEditModal(true);
  };

  const resetForm = () => {
    setFormData({
      roomNumber: "",
      roomTypeId: "",
      displayName: "",
      description: "",
      stationId: "",
      isActive: true,
    });
  };

  const handleCreateRoomType = async () => {
    try {
      if (!newRoomType.name) {
        showError("Room type name is required");
        return;
      }

      const response = await apiService.createRoomType(newRoomType);
      setNewRoomType({ name: "", shortName: "", description: "" });
      await fetchRoomTypes();
      // Auto-select the newly created room type
      setFormData({ ...formData, roomTypeId: response.roomType.id });
      showToastMessage("Room type created successfully");
    } catch (error: any) {
      console.error("Error creating room type:", error);
      showToastMessage(error.message || "Failed to create room type", "error");
    }
  };

  const handleUpdateRoomType = async () => {
    if (!editingRoomType) return;
    try {
      if (!editingRoomType.name) {
        showError("Room type name is required");
        return;
      }

      await apiService.updateRoomType(editingRoomType.id, {
        name: editingRoomType.name,
        shortName: editingRoomType.shortName,
        description: editingRoomType.description,
      });
      setEditingRoomType(null);
      await fetchRoomTypes();
      fetchRooms(); // Update table as well
      showToastMessage("Room type updated successfully");
    } catch (error: any) {
      console.error("Error updating room type:", error);
      showToastMessage(error.message || "Failed to update room type", "error");
    }
  };

  const handleDeleteRoomType = async (id: string) => {
    setRoomTypeToDelete(id);
    setShowDeleteRoomTypeModal(true);
  };

  const confirmDeleteRoomType = async () => {
    if (!roomTypeToDelete) return;
    try {
      await apiService.deleteRoomType(roomTypeToDelete);
      setShowDeleteRoomTypeModal(false);
      setRoomTypeToDelete(null);
      await fetchRoomTypes();
      fetchRooms(); // Update rooms mapping
      showToastMessage("Room type deleted successfully");
    } catch (error: any) {
      console.error("Error deleting room type:", error);
      setShowDeleteRoomTypeModal(false);
      setRoomTypeToDelete(null);
      showToastMessage(error.message || "Failed to delete room type", "error");
    }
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

        // Map Excel data to room format
        const roomsToImport = jsonData.map((row: any) => {
          const roomTypeName = row.RoomType || row.roomType;
          const foundType = roomTypes.find(
            (rt) =>
              rt.name.toLowerCase() ===
                roomTypeName?.toString().toLowerCase() ||
              rt.code?.toLowerCase() ===
                roomTypeName?.toString().toLowerCase() ||
              rt.shortName?.toLowerCase() ===
                roomTypeName?.toString().toLowerCase(),
          );

          const stationName = row.StationName || row.stationName;
          const foundStation = stations.find(
            (s) =>
              s.name?.toLowerCase() === stationName?.toString().toLowerCase(),
          );

          return {
            roomNumber: (row.RoomNumber || row.roomNumber)?.toString(),
            roomTypeId: foundType?.id || roomTypes[0]?.id, // Default to first type if not found
            displayName: row.DisplayName || row.displayName || "",
            description: row.Description || row.description || "",
            stationId: foundStation?.id || row.StationId || row.stationId,
            isActive: row.IsActive !== undefined ? row.IsActive : true,
          };
        });

        if (roomsToImport.length === 0) {
          showToastMessage("No valid data found in Excel file", "error");
          return;
        }

        await apiService.bulkCreateRooms(roomsToImport);
        showToastMessage(
          `Successfully imported ${roomsToImport.length} room(s)`,
          "success",
        );
        fetchRooms();
      } catch (error: any) {
        console.error("Error importing Excel:", error);
        showToastMessage(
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
    const dataToExport = sortedData.map((room) => ({
      "Room Number": room.roomNumber,
      "Display Name": room.displayName || "-",
      Type: room.roomType?.name || "-",
      Ward: room.station?.name || "N/A",
      Floor: room.station?.floor?.name || "",
      Devices: room.devices?.length || 0,
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Rooms");
    XLSX.writeFile(
      workbook,
      `rooms_${new Date().toISOString().split("T")[0]}.xlsx`,
    );
  };

  const handleExportPDF = () => {
    const headers = [
      "Room Number",
      "Display Name",
      "Type",
      "Ward",
      "Floor",
      "Devices",
    ];
    const data = sortedData.map((room) => [
      room.roomNumber,
      room.displayName || "-",
      room.roomType?.name || "-",
      room.station?.name || "N/A",
      room.station?.floor?.name || "",
      (room.devices?.length || 0).toString(),
    ]);
    exportTableToPDF(
      "Rooms Management",
      "Hospital Rooms List",
      headers,
      data,
      "Rooms",
    );
  };

  const filteredRooms = rooms.filter(
    (room) =>
      room.roomNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      room.roomType?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      room.displayName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      room.station?.name.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  // Check if any room has ports assigned (hide PORTS column if all are 0)
  const hasAnyPorts = filteredRooms.some(
    (room) => (room.ports?.length || 0) > 0,
  );

  // Add sorting support
  type SortableRoom = Room & {
    roomTypeName: string;
    stationName: string;
    deviceCount: number;
    activePortsCount: number;
  };

  const sortableRooms: SortableRoom[] = filteredRooms.map((room) => ({
    ...room,
    roomTypeName: room.roomType?.name || "",
    stationName: room.station?.name || "",
    deviceCount: room.devices?.length || 0,
    activePortsCount:
      room.ports?.filter((p: any) => p.isActive !== false).length || 0,
  }));

  const { sortedData, handleSort, sortConfig, getSortIcon, getSortClass } =
    useTableSort<SortableRoom>(sortableRooms);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <div className="flex justify-between items-start mb-6">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">
                Rooms Management
              </h2>
              <p className="text-sm text-gray-600">
                Manage hospital rooms and patient assignments
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowCreateModal(true)}
                style={{ backgroundColor: "#4F90C0" }}
                className="px-4 py-2 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add New Room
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
              onClick={downloadRoomsTemplate}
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
              placeholder="Search rooms by number, type, name, or ward..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] focus:border-transparent"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-gray-600">Loading rooms...</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th
                    onClick={() => handleSort("roomNumber")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass("roomNumber")}`}
                  >
                    <div className="flex items-center gap-1">
                      Room Number
                      {getSortIcon("roomNumber") && (
                        <span className="text-gray-400">
                          {getSortIcon("roomNumber")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("displayName")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass("displayName")}`}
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
                    onClick={() => handleSort("roomTypeName")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass("roomTypeName")}`}
                  >
                    <div className="flex items-center gap-1">
                      Type
                      {getSortIcon("roomTypeName") && (
                        <span className="text-gray-400">
                          {getSortIcon("roomTypeName")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("stationName")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass("stationName")}`}
                  >
                    <div className="flex items-center gap-1">
                      Ward
                      {getSortIcon("stationName") && (
                        <span className="text-gray-400">
                          {getSortIcon("stationName")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("deviceCount")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass("deviceCount")}`}
                  >
                    <div className="flex items-center gap-1">
                      Devices
                      {getSortIcon("deviceCount") && (
                        <span className="text-gray-400">
                          {getSortIcon("deviceCount")}
                        </span>
                      )}
                    </div>
                  </th>
                  {hasAnyPorts && (
                    <th
                      onClick={() => handleSort("activePortsCount")}
                      className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass("activePortsCount")}`}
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
                  )}
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {sortedData.map((room) => (
                  <tr key={room.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">
                        {room.roomNumber}
                      </div>
                      {room.description && (
                        <div className="text-xs text-gray-500">
                          {room.description}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {room.displayName || "-"}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {room.roomType?.name || "-"}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {room.station?.name || "N/A"}
                      {room.station?.floor && (
                        <div className="text-xs text-gray-400">
                          {room.station.floor.name}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      <div className="flex items-center gap-2">
                        <span>{room.devices?.length || 0}</span>
                        {/* Show indicator if room has ports from devices in other rooms */}
                        {room.ports &&
                          room.ports.length > 0 &&
                          room.ports.some((port: any) => {
                            // Check if port's device is not in this room's devices
                            const deviceIsExternal = !room.devices?.some(
                              (dev: any) => dev.id === port.deviceId,
                            );
                            return deviceIsExternal;
                          }) && (
                            <span
                              className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800 cursor-help"
                              title="This room uses ports from devices in other rooms"
                            >
                              Shared
                            </span>
                          )}
                      </div>
                    </td>
                    {hasAnyPorts && (
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {(() => {
                          const activePorts =
                            room.ports?.filter((p: any) => p.isActive !== false)
                              .length || 0;
                          // Calculate expected total ports based on devices in room
                          // Each device typically has 6 ports
                          const totalExpectedPorts =
                            (room.devices?.length || 0) * 6;
                          return totalExpectedPorts > 0
                            ? `${activePorts} / ${totalExpectedPorts}`
                            : activePorts;
                        })()}
                      </td>
                    )}
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openEditModal(room)}
                          className="text-blue-600 hover:text-blue-900 cursor-pointer"
                          title="Edit"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteRoom(room.id)}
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
                No rooms found matching your search.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create Room Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Add New Room</h3>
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
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Room Number *
                </label>
                <input
                  type="text"
                  value={formData.roomNumber}
                  onChange={(e) =>
                    setFormData({ ...formData, roomNumber: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                  placeholder="e.g., 201, ICU-1"
                />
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
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                  placeholder="Optional custom name"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Room Type *
                </label>
                <div className="flex gap-2">
                  <select
                    value={formData.roomTypeId}
                    onChange={(e) =>
                      setFormData({ ...formData, roomTypeId: e.target.value })
                    }
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                  >
                    <option value="">-- Select a Type --</option>
                    {roomTypes.map((rt) => (
                      <option key={rt.id} value={rt.id}>
                        {rt.name} {rt.shortName ? `(${rt.shortName})` : ""}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowCreateRoomTypeModal(true)}
                    className="px-3 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors cursor-pointer text-sm font-medium"
                    title="Manage Room Types"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Ward *
                </label>
                <SearchableDropdown
                  options={stations.map((station) => ({
                    value: station.id,
                    label: station.name,
                    sublabel: `- Floor ${station.floor?.floorNumber || "N/A"}`,
                  }))}
                  value={formData.stationId}
                  onChange={(value) =>
                    setFormData({ ...formData, stationId: value })
                  }
                  placeholder="-- Select a Ward --"
                  emptyMessage="No wards found"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description
                </label>
                <textarea
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                  rows={3}
                  placeholder="Optional description"
                />
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  onClick={() => {
                    setShowCreateModal(false);
                    resetForm();
                  }}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateRoom}
                  style={{ backgroundColor: "#4F90C0" }}
                  className="px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer"
                >
                  Add Room
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Room Modal */}
      {showEditModal && selectedRoom && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold">Edit Room</h3>
              <button
                onClick={() => {
                  setShowEditModal(false);
                  setSelectedRoom(null);
                  resetForm();
                }}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Room Number *
                </label>
                <input
                  type="text"
                  value={formData.roomNumber}
                  onChange={(e) =>
                    setFormData({ ...formData, roomNumber: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                />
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
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Room Type *
                </label>
                <div className="flex gap-2">
                  <select
                    value={formData.roomTypeId}
                    onChange={(e) =>
                      setFormData({ ...formData, roomTypeId: e.target.value })
                    }
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                  >
                    <option value="">-- Select a Type --</option>
                    {roomTypes.map((rt) => (
                      <option key={rt.id} value={rt.id}>
                        {rt.name} {rt.shortName ? `(${rt.shortName})` : ""}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowCreateRoomTypeModal(true)}
                    className="px-3 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors cursor-pointer text-sm font-medium"
                    title="Manage Room Types"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Ward *
                </label>
                <SearchableDropdown
                  options={stations.map((station) => ({
                    value: station.id,
                    label: station.name,
                    sublabel: `- Floor ${station.floor?.floorNumber || "N/A"}`,
                  }))}
                  value={formData.stationId}
                  onChange={(value) =>
                    setFormData({ ...formData, stationId: value })
                  }
                  placeholder="-- Select a Ward --"
                  emptyMessage="No wards found"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description
                </label>
                <textarea
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                  rows={3}
                />
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  onClick={() => {
                    setShowEditModal(false);
                    setSelectedRoom(null);
                    resetForm();
                  }}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleUpdateRoom}
                  style={{ backgroundColor: "#4F90C0" }}
                  className="px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer"
                >
                  Update Room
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
              Delete Room?
            </h3>
            <p className="text-gray-600 mb-6">
              Are you sure you want to delete this room? This action cannot be
              undone.
            </p>
            <div className="flex gap-3">
              <button
                onClick={confirmDelete}
                style={{ backgroundColor: "#4F90C0" }}
                className="flex-1 px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer"
              >
                Yes
              </button>
              <button
                onClick={() => {
                  setShowDeleteModal(false);
                  setRoomToDelete(null);
                }}
                style={{ backgroundColor: "#4F90C0" }}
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
                style={{ backgroundColor: "#4F90C0" }}
                className="px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manage Room Types Modal */}
      {showCreateRoomTypeModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold text-gray-900">
                Manage Room Types
              </h3>
              <button
                onClick={() => {
                  setShowCreateRoomTypeModal(false);
                  setEditingRoomType(null);
                  setNewRoomType({ name: "", shortName: "", description: "" });
                }}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {/* Left Side: Create / Edit Form */}
              <div className="space-y-4 border-r pr-0 md:pr-8 border-gray-100">
                <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">
                  {editingRoomType ? "Edit Room Type" : "Add New Room Type"}
                </h4>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Name *
                    </label>
                    <input
                      type="text"
                      value={
                        editingRoomType
                          ? editingRoomType.name
                          : newRoomType.name
                      }
                      onChange={(e) =>
                        editingRoomType
                          ? setEditingRoomType({
                              ...editingRoomType,
                              name: e.target.value,
                            })
                          : setNewRoomType({
                              ...newRoomType,
                              name: e.target.value,
                            })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                      placeholder="e.g., ICU Room"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Short Name (for LED)
                    </label>
                    <input
                      type="text"
                      value={
                        editingRoomType
                          ? editingRoomType.shortName || ""
                          : newRoomType.shortName
                      }
                      onChange={(e) =>
                        editingRoomType
                          ? setEditingRoomType({
                              ...editingRoomType,
                              shortName: e.target.value,
                            })
                          : setNewRoomType({
                              ...newRoomType,
                              shortName: e.target.value,
                            })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                      placeholder="e.g., ICU"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Description
                    </label>
                    <textarea
                      value={
                        editingRoomType
                          ? editingRoomType.description || ""
                          : newRoomType.description
                      }
                      onChange={(e) =>
                        editingRoomType
                          ? setEditingRoomType({
                              ...editingRoomType,
                              description: e.target.value,
                            })
                          : setNewRoomType({
                              ...newRoomType,
                              description: e.target.value,
                            })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                      rows={3}
                      placeholder="Optional description"
                    />
                  </div>
                  <div className="flex gap-2">
                    {editingRoomType ? (
                      <>
                        <button
                          onClick={handleUpdateRoomType}
                          className="flex-1 px-4 py-2 bg-[#0D5A96] text-white rounded-lg hover:bg-[#0a4676] transition-colors font-medium text-sm"
                        >
                          Update Type
                        </button>
                        <button
                          onClick={() => setEditingRoomType(null)}
                          className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors font-medium text-sm"
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={handleCreateRoomType}
                        style={{ backgroundColor: "#4F90C0" }}
                        className="w-full px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity font-medium text-sm"
                      >
                        Create Type
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Side: Existing List */}
              <div className="space-y-4">
                <h4 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">
                  Existing Room Types
                </h4>
                <div className="space-y-2">
                  {roomTypes.map((rt) => (
                    <div
                      key={rt.id}
                      className={`p-3 rounded-lg border flex justify-between items-center transition-all ${
                        editingRoomType?.id === rt.id
                          ? "border-[#0D5A96] bg-blue-50"
                          : "border-gray-200 hover:bg-gray-50"
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className="font-medium text-sm text-gray-900 truncate">
                          {rt.name}
                        </div>
                        {rt.shortName && (
                          <div className="text-xs text-gray-500 truncate">
                            Label: {rt.shortName}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1 ml-4">
                        <button
                          onClick={() => setEditingRoomType(rt)}
                          className="p-1.5 text-blue-600 hover:bg-blue-100 rounded-md transition-colors"
                          title="Edit"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        {!rt.isDefault && (
                          <button
                            onClick={() => handleDeleteRoomType(rt.id)}
                            className="p-1.5 text-red-600 hover:bg-red-100 rounded-md transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                  {roomTypes.length === 0 && (
                    <div className="text-center py-4 text-gray-500 text-sm italic">
                      No room types found.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Room Type Confirmation Modal */}
      {showDeleteRoomTypeModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-xl font-semibold mb-4 text-gray-900">
              Delete Room Type?
            </h3>
            <p className="text-gray-600 mb-6">
              Are you sure you want to delete this room type? Rooms using this
              type will need to be reassigned.
            </p>
            <div className="flex gap-3">
              <button
                onClick={confirmDeleteRoomType}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors cursor-pointer"
              >
                Yes, Delete
              </button>
              <button
                onClick={() => {
                  setShowDeleteRoomTypeModal(false);
                  setRoomTypeToDelete(null);
                }}
                className="flex-1 px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors cursor-pointer"
              >
                Cancel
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

export default RoomsDashboard;
