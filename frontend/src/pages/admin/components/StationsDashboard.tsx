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
import { downloadStationsTemplate } from "../../../utils/excelTemplates";
import Toast from "../../../components/Toast";
import { useTableSort } from "../../../hooks/useTableSort";

interface Station {
  id: string;
  name: string;
  screenName?: string;
  description?: string;
  floorId: string;
  isActive: boolean;
  floor?: {
    id: string;
    name: string;
    floorNumber: number;
  };
  _count?: {
    rooms: number;
  };
}

const StationsDashboard: React.FC = () => {
  const [stations, setStations] = useState<Station[]>([]);
  const [floors, setFloors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  // Auto-dismissing toast notification
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [selectedStation, setSelectedStation] = useState<Station | null>(null);
  const [stationToDelete, setStationToDelete] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    screenName: "",
    description: "",
    floorId: "",
    isActive: true,
  });

  useEffect(() => {
    fetchStations();
    fetchFloors();
  }, []);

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
    setTimeout(() => {
      setShowToast(false);
    }, 4000);
  };

  const fetchStations = async () => {
    try {
      setLoading(true);
      const response = await apiService.getStations();
      setStations(response.stations);
    } catch (error) {
      console.error("Error fetching stations:", error);
      showError("Failed to fetch stations");
    } finally {
      setLoading(false);
    }
  };

  const fetchFloors = async () => {
    try {
      const response = await apiService.getFloors();
      console.log("Floors fetched:", response.floors);
      setFloors(response.floors);
    } catch (error) {
      console.error("Error fetching floors:", error);
    }
  };

  const handleCreateStation = async () => {
    try {
      if (!formData.name || !formData.floorId) {
        alert("Please fill in all required fields");
        return;
      }

      await apiService.createStation(formData);
      setShowCreateModal(false);
      resetForm();
      fetchStations();
    } catch (error: any) {
      console.error("Error creating station:", error);
      alert(error.message || "Failed to create station");
    }
  };

  const handleUpdateStation = async () => {
    if (!selectedStation) return;
    try {
      await apiService.updateStation(selectedStation.id, formData);
      setShowEditModal(false);
      setSelectedStation(null);
      resetForm();
      fetchStations();
    } catch (error: any) {
      console.error("Error updating station:", error);
      alert(error.message || "Failed to update station");
    }
  };

  const handleDeleteStation = async (stationId: string) => {
    setStationToDelete(stationId);
    setShowDeleteModal(true);
  };

  const confirmDelete = async () => {
    if (!stationToDelete) return;
    try {
      await apiService.deleteStation(stationToDelete);
      setShowDeleteModal(false);
      setStationToDelete(null);
      fetchStations();
    } catch (error: any) {
      console.error("Error deleting station:", error);
      alert(error.message || "Failed to delete station");
    }
  };

  const openEditModal = (station: Station) => {
    setSelectedStation(station);
    setFormData({
      name: station.name,
      screenName: station.screenName || "",
      description: station.description || "",
      floorId: station.floorId,
      isActive: station.isActive,
    });
    setShowEditModal(true);
  };

  const resetForm = () => {
    setFormData({
      name: "",
      screenName: "",
      description: "",
      floorId: "",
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

        // Map Excel data to station format
        const stationsToImport = jsonData.map((row: any) => {
          const floorNumber = (row.FloorNumber || row.floorNumber)?.toString();
          const foundFloor = floors.find(
            (f) => f.floorNumber.toString() === floorNumber,
          );

          return {
            name: row.Name || row.name,
            screenName: row.ScreenName || row.screenName || "",
            description: row.Description || row.description || "",
            floorId: foundFloor?.id || row.FloorId || row.floorId,
            isActive: row.IsActive !== undefined ? row.IsActive : true,
          };
        });

        if (stationsToImport.length === 0) {
          showToastNotification("No valid data found in Excel file", "error");
          return;
        }

        await apiService.bulkCreateStations(stationsToImport);
        showToastNotification(
          `Successfully imported ${stationsToImport.length} ward(s)`,
          "success",
        );
        fetchStations();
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
    const dataToExport = sortedData.map((station) => ({
      "Ward Name": station.name,
      "Screen Name": station.screenName || "-",
      Floor: station.floor?.name
        ? `${station.floor.name} (Floor ${station.floor.floorNumber || ""})`
        : "N/A",
      Rooms: station._count?.rooms || 0,
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Wards");
    XLSX.writeFile(
      workbook,
      `wards_${new Date().toISOString().split("T")[0]}.xlsx`,
    );
  };

  const handleExportPDF = () => {
    const headers = ["Ward Name", "Screen Name", "Floor", "Rooms"];
    const data = sortedData.map((station) => [
      station.name,
      station.screenName || "-",
      station.floor?.name
        ? `${station.floor.name} (Floor ${station.floor.floorNumber || ""})`
        : "N/A",
      (station._count?.rooms || 0).toString(),
    ]);
    exportTableToPDF(
      "Wards Management",
      "Nursing Wards List",
      headers,
      data,
      "Wards",
    );
  };

  const filteredStations = stations.filter(
    (station) =>
      station.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      station.screenName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      station.floor?.name.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  // Add sorting support
  type SortableStation = Station & {
    floorName: string;
    roomCount: number;
  };

  const sortableStations: SortableStation[] = filteredStations.map(
    (station) => ({
      ...station,
      floorName: station.floor?.name || "",
      roomCount: station._count?.rooms || 0,
    }),
  );

  const { sortedData, handleSort, sortConfig, getSortIcon, getSortClass } =
    useTableSort<SortableStation>(sortableStations);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <div className="flex justify-between items-start mb-6">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">
                Wards Management
              </h2>
              <p className="text-sm text-gray-600">
                Manage nursing wards and their floor assignments
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setShowCreateModal(true)}
                style={{ backgroundColor: "#4F90C0" }}
                className="px-4 py-2 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add New Ward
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
              onClick={downloadStationsTemplate}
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
              placeholder="Search wards by name, screen name, or floor..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] focus:border-transparent"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-gray-600">Loading wards...</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th
                    onClick={() => handleSort("name")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass("name")}`}
                  >
                    <div className="flex items-center gap-1">
                      Ward Name
                      {getSortIcon("name") && (
                        <span className="text-gray-400">
                          {getSortIcon("name")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("screenName")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass("screenName")}`}
                  >
                    <div className="flex items-center gap-1">
                      Screen Name
                      {getSortIcon("screenName") && (
                        <span className="text-gray-400">
                          {getSortIcon("screenName")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("floorName")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass("floorName")}`}
                  >
                    <div className="flex items-center gap-1">
                      Floor
                      {getSortIcon("floorName") && (
                        <span className="text-gray-400">
                          {getSortIcon("floorName")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("roomCount")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass("roomCount")}`}
                  >
                    <div className="flex items-center gap-1">
                      Rooms
                      {getSortIcon("roomCount") && (
                        <span className="text-gray-400">
                          {getSortIcon("roomCount")}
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
                {sortedData.map((station) => (
                  <tr key={station.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">
                        {station.name}
                      </div>
                      {station.description && (
                        <div className="text-xs text-gray-500">
                          {station.description}
                        </div>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {station.screenName || "-"}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {station.floor?.name || "N/A"}
                      {station.floor?.floorNumber && (
                        <span className="text-xs text-gray-400 ml-1">
                          (Floor {station.floor.floorNumber})
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {station._count?.rooms || 0}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openEditModal(station)}
                          className="text-blue-600 hover:text-blue-900 cursor-pointer"
                          title="Edit"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteStation(station.id)}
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
                No wards found matching your search.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create Station Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold">Add New Ward</h3>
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
                  Ward Name *
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                  placeholder="e.g., ICU Ward"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Screen Name
                </label>
                <input
                  type="text"
                  value={formData.screenName}
                  onChange={(e) =>
                    setFormData({ ...formData, screenName: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                  placeholder="e.g., ICU"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Select Floor *
                </label>
                <select
                  value={formData.floorId}
                  onChange={(e) =>
                    setFormData({ ...formData, floorId: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                >
                  <option value="">-- Select a Floor --</option>
                  {floors.map((floor) => (
                    <option key={floor.id} value={floor.id}>
                      Floor {floor.floorNumber} - {floor.name}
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
                  onClick={handleCreateStation}
                  style={{ backgroundColor: "#4F90C0" }}
                  className="px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer text-sm"
                >
                  Add Ward
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Station Modal */}
      {showEditModal && selectedStation && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold">Edit Ward</h3>
              <button
                onClick={() => {
                  setShowEditModal(false);
                  setSelectedStation(null);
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
                  Ward Name *
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Screen Name
                </label>
                <input
                  type="text"
                  value={formData.screenName}
                  onChange={(e) =>
                    setFormData({ ...formData, screenName: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Select Floor *
                </label>
                <select
                  value={formData.floorId}
                  onChange={(e) =>
                    setFormData({ ...formData, floorId: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                >
                  <option value="">-- Select a Floor --</option>
                  {floors.map((floor) => (
                    <option key={floor.id} value={floor.id}>
                      Floor {floor.floorNumber} - {floor.name}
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
              <div className="flex justify-end gap-3 pt-4">
                <button
                  onClick={() => {
                    setShowEditModal(false);
                    setSelectedStation(null);
                    resetForm();
                  }}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer text-sm"
                >
                  Cancel
                </button>
                <button
                  onClick={handleUpdateStation}
                  style={{ backgroundColor: "#4F90C0" }}
                  className="px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer text-sm"
                >
                  Update Ward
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
              Delete Ward?
            </h3>
            <p className="text-gray-600 mb-6">
              Are you sure you want to delete this ward? This action cannot be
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
                  setStationToDelete(null);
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

export default StationsDashboard;
