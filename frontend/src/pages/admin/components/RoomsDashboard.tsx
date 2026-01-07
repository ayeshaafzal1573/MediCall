import React, { useState, useEffect } from "react";
import {
  Home,
  Upload,
  Search,
  Plus,
  Edit,
  Trash2,
  Download,
  X,
} from "lucide-react";
import { apiService } from "../../../services/api";
import * as XLSX from "xlsx";

interface Room {
  id: string;
  roomNumber: string;
  roomType: string;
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
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [roomToDelete, setRoomToDelete] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    roomNumber: "",
    roomType: "",
    displayName: "",
    description: "",
    stationId: "",
    isActive: true,
  });

  useEffect(() => {
    fetchRooms();
    fetchStations();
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

  const showError = (message: string) => {
    setErrorMessage(message);
    setShowErrorModal(true);
  };

  const handleCreateRoom = async () => {
    try {
      if (!formData.roomNumber || !formData.roomType || !formData.stationId) {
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
      roomType: room.roomType,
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
      roomType: "",
      displayName: "",
      description: "",
      stationId: "",
      isActive: true,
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

        // Map Excel data to room format
        const roomsToImport = jsonData.map((row: any) => ({
          roomNumber: row.RoomNumber || row.roomNumber,
          roomType: row.RoomType || row.roomType,
          displayName: row.DisplayName || row.displayName || "",
          description: row.Description || row.description || "",
          stationId: row.StationId || row.stationId,
          isActive: row.IsActive !== undefined ? row.IsActive : true,
        }));

        if (roomsToImport.length === 0) {
          alert("No valid data found in Excel file");
          return;
        }

        await apiService.bulkCreateRooms(roomsToImport);
        alert(`Successfully imported ${roomsToImport.length} room(s)`);
        fetchRooms();
      } catch (error: any) {
        console.error("Error importing Excel:", error);
        alert("Failed to import Excel file. Please check the format.");
      }
    };
    input.click();
  };

  const handleExportExcel = () => {
    const dataToExport = rooms.map((room) => ({
      RoomNumber: room.roomNumber,
      RoomType: room.roomType,
      DisplayName: room.displayName || "",
      Description: room.description || "",
      StationId: room.stationId,
      StationName: room.station?.name || "",
      FloorName: room.station?.floor?.name || "",
      FloorNumber: room.station?.floor?.floorNumber || "",
      DeviceCount: room.devices?.length || 0,
      IsActive: room.isActive,
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Rooms");
    XLSX.writeFile(
      workbook,
      `rooms_${new Date().toISOString().split("T")[0]}.xlsx`
    );
  };

  const filteredRooms = rooms.filter(
    (room) =>
      room.roomNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      room.roomType.toLowerCase().includes(searchQuery.toLowerCase()) ||
      room.displayName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      room.station?.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Check if any room has ports assigned (hide PORTS column if all are 0)
  const hasAnyPorts = filteredRooms.some(
    (room) => (room.ports?.length || 0) > 0
  );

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
                className="px-4 py-2 bg-black text-white rounded-lg text-sm font-medium hover:bg-gray-800 transition-colors flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add New Room
              </button>
              <button
                onClick={handleExportExcel}
                className="px-4 py-2 bg-black text-white rounded-lg text-sm font-medium hover:bg-gray-800 transition-colors flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Export Excel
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

          {/* Search Bar */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search rooms by number, type, name, or station..."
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
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Room Number
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Display Name
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Type
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Station
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Devices
                  </th>
                  {hasAnyPorts && (
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Ports
                    </th>
                  )}
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredRooms.map((room) => (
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
                      {room.roomType}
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
                              (dev: any) => dev.id === port.deviceId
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
                        {room.ports?.length || 0}
                      </td>
                    )}
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-1 text-xs font-medium rounded-full ${
                          room.isActive
                            ? "bg-green-100 text-green-800"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {room.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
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

            {filteredRooms.length === 0 && (
              <div className="p-12 text-center text-gray-500">
                No rooms found matching your search.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create Room Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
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
                <select
                  value={formData.roomType}
                  onChange={(e) =>
                    setFormData({ ...formData, roomType: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                >
                  <option value="">-- Select a Type --</option>
                  <option value="PRIVATE_ROOM">Private Room</option>
                  <option value="SEMI_PRIVATE_MALE">Semi-Private (Male)</option>
                  <option value="SEMI_PRIVATE_FEMALE">
                    Semi-Private (Female)
                  </option>
                  <option value="ICU">ICU</option>
                  <option value="EMERGENCY">Emergency</option>
                  <option value="OPERATION_THEATER">Operation Theater</option>
                  <option value="RECOVERY_ROOM">Recovery Room</option>
                  <option value="ISOLATION">Isolation</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Station *
                </label>
                <select
                  value={formData.stationId}
                  onChange={(e) =>
                    setFormData({ ...formData, stationId: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                >
                  <option value="">-- Select a Station --</option>
                  {stations.map((station) => (
                    <option key={station.id} value={station.id}>
                      {station.name} - Floor{" "}
                      {station.floor?.floorNumber || "N/A"}
                    </option>
                  ))}
                </select>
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
              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="isActive"
                  checked={formData.isActive}
                  onChange={(e) =>
                    setFormData({ ...formData, isActive: e.target.checked })
                  }
                  className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                />
                <label
                  htmlFor="isActive"
                  className="ml-2 text-xs text-gray-700"
                >
                  Active
                </label>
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
                  className="px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors cursor-pointer"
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
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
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
                <select
                  value={formData.roomType}
                  onChange={(e) =>
                    setFormData({ ...formData, roomType: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                >
                  <option value="">-- Select a Type --</option>
                  <option value="PRIVATE_ROOM">Private Room</option>
                  <option value="SEMI_PRIVATE_MALE">Semi-Private (Male)</option>
                  <option value="SEMI_PRIVATE_FEMALE">
                    Semi-Private (Female)
                  </option>
                  <option value="ICU">ICU</option>
                  <option value="EMERGENCY">Emergency</option>
                  <option value="OPERATION_THEATER">Operation Theater</option>
                  <option value="RECOVERY_ROOM">Recovery Room</option>
                  <option value="ISOLATION">Isolation</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Station *
                </label>
                <select
                  value={formData.stationId}
                  onChange={(e) =>
                    setFormData({ ...formData, stationId: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                >
                  <option value="">-- Select a Station --</option>
                  {stations.map((station) => (
                    <option key={station.id} value={station.id}>
                      {station.name} - Floor{" "}
                      {station.floor?.floorNumber || "N/A"}
                    </option>
                  ))}
                </select>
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
              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="isActiveEdit"
                  checked={formData.isActive}
                  onChange={(e) =>
                    setFormData({ ...formData, isActive: e.target.checked })
                  }
                  className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                />
                <label
                  htmlFor="isActiveEdit"
                  className="ml-2 text-xs text-gray-700"
                >
                  Active
                </label>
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
                  className="px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors cursor-pointer"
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
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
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
                className="flex-1 px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors cursor-pointer"
              >
                Yes
              </button>
              <button
                onClick={() => {
                  setShowDeleteModal(false);
                  setRoomToDelete(null);
                }}
                className="flex-1 px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors cursor-pointer"
              >
                No
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Error Modal */}
      {showErrorModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-xl font-semibold mb-4 text-gray-900">Error</h3>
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
    </div>
  );
};

export default RoomsDashboard;
