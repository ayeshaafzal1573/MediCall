import React, { useState, useEffect } from "react";
import {
  Search,
  Edit,
  Trash2,
  Plus,
  Download,
  Upload,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  UserPlus,
} from "lucide-react";
import { apiService } from "../../../services/api";
import { useAuth } from "../../auth/hooks/useAuth";
import * as XLSX from "xlsx";
import { exportTableToPDF } from "../../../utils/pdfExport";
import { downloadFloorsTemplate } from "../../../utils/excelTemplates";
import Toast from "../../../components/Toast";
import { useTableSort } from "../../../hooks/useTableSort";

interface Floor {
  id: string;
  floorNumber: string;
  name?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: {
    stations: number;
  };
}

const FloorsDashboard: React.FC = () => {
  const { user } = useAuth();
  const [floors, setFloors] = useState<Floor[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [selectedFloor, setSelectedFloor] = useState<Floor | null>(null);
  const [floorToDelete, setFloorToDelete] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    floorNumber: 1,
    name: "",
    isActive: true,
  });

  // Auto-dismissing toast notification
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  // LED Indicator Config state
  const [ledConfigs, setLedConfigs] = useState<any[]>([]);
  const [showLEDConfigModal, setShowLEDConfigModal] = useState(false);
  const [showLEDDeleteModal, setShowLEDDeleteModal] = useState(false);
  const [editingLEDConfig, setEditingLEDConfig] = useState<any | null>(null);
  const [ledConfigToDelete, setLedConfigToDelete] = useState<string | null>(
    null
  );
  const [ledConfigFormData, setLedConfigFormData] = useState({
    name: "",
    greenThreshold: 5,
    orangeThreshold: 10,
    description: "",
    isActive: false,
  });

  useEffect(() => {
    fetchFloors();
    fetchLEDConfigs();
  }, []);

  const fetchLEDConfigs = async () => {
    try {
      const response = await apiService.getLEDIndicatorConfigs();
      setLedConfigs(response.configs);
    } catch (error) {
      console.error("Error fetching LED indicator configs:", error);
    }
  };

  const showError = (message: string) => {
    setErrorMessage(message);
    setShowErrorModal(true);
  };

  const showToastNotification = (
    message: string,
    type: "success" | "error" = "success"
  ) => {
    setToastMessage(message);
    setToastType(type);
    setShowToast(true);
    setTimeout(() => {
      setShowToast(false);
    }, 4000);
  };

  const fetchFloors = async () => {
    try {
      setLoading(true);
      const response = await apiService.getFloors();
      setFloors(response.floors);
    } catch (error) {
      console.error("Error fetching floors:", error);
      showError("Failed to fetch floors");
    } finally {
      setLoading(false);
    }
  };

  const handleCreateFloor = async () => {
    try {
      if (!formData.floorNumber || !formData.name) {
        showError("Please fill in all required fields");
        return;
      }

      await apiService.createFloor(formData);
      setShowCreateModal(false);
      resetForm();
      fetchFloors();
    } catch (error: any) {
      console.error("Error creating floor:", error);
      showError(error.message || "Failed to create floor");
    }
  };

  const handleUpdateFloor = async () => {
    if (!selectedFloor) return;
    try {
      await apiService.updateFloor(selectedFloor.id, formData);
      setShowEditModal(false);
      setSelectedFloor(null);
      resetForm();
      fetchFloors();
    } catch (error: any) {
      console.error("Error updating floor:", error);
      showError(error.message || "Failed to update floor");
    }
  };

  const handleDeleteFloor = async (floorId: string) => {
    setFloorToDelete(floorId);
    setShowDeleteModal(true);
  };

  const confirmDelete = async () => {
    if (!floorToDelete) return;
    try {
      await apiService.deleteFloor(floorToDelete);
      setShowDeleteModal(false);
      setFloorToDelete(null);
      fetchFloors();
    } catch (error: any) {
      console.error("Error deleting floor:", error);
      showError(error.message || "Failed to delete floor");
    }
  };

  const openEditModal = (floor: Floor) => {
    setSelectedFloor(floor);
    setFormData({
      floorNumber: Number(floor.floorNumber) || 1,
      name: floor.name || "",
      isActive: floor.isActive,
    });
    setShowEditModal(true);
  };

  const resetForm = () => {
    setFormData({
      floorNumber: 1,
      name: "",
      isActive: true,
    });
  };

  const handleExportExcel = () => {
    // Export only displayed columns - no IDs or hidden data
    const dataToExport = sortedData.map((floor) => ({
      "Floor #": floor.floorNumber,
      Name: floor.name || "-",
      Stations: floor._count?.stations || 0,
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Floors");
    XLSX.writeFile(
      workbook,
      `floors_${new Date().toISOString().split("T")[0]}.xlsx`
    );
  };

  const handleExportPDF = () => {
    const headers = ["Floor #", "Name", "Stations"];
    const data = sortedData.map((floor) => [
      floor.floorNumber.toString(),
      floor.name || "-",
      (floor._count?.stations || 0).toString(),
    ]);
    exportTableToPDF(
      "Floors Management",
      "Hospital Floors List",
      headers,
      data,
      "Floors"
    );
  };

  const filteredFloors = floors.filter(
    (floor) =>
      (floor.name &&
        floor.name.toLowerCase().includes(searchQuery.toLowerCase())) ||
      floor.floorNumber.toString().includes(searchQuery)
  );

  // Add sorting support
  type SortableFloor = Floor & {
    stationCount: number;
  };

  const sortableFloors: SortableFloor[] = filteredFloors.map((floor) => ({
    ...floor,
    stationCount: floor._count?.stations || 0,
  }));

  const { sortedData, handleSort, sortConfig, getSortIcon, getSortClass } =
    useTableSort<SortableFloor>(sortableFloors);

  // LED Indicator Config handlers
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
        "success"
      );
      fetchLEDConfigs();
    } catch (error: any) {
      showToastNotification(
        error.message || "Failed to create LED Indicator Config",
        "error"
      );
    }
  };

  const handleUpdateLEDConfig = async () => {
    if (!editingLEDConfig) return;
    try {
      await apiService.updateLEDIndicatorConfig(
        editingLEDConfig.id,
        ledConfigFormData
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
        "success"
      );
      fetchLEDConfigs();
    } catch (error: any) {
      showToastNotification(
        error.message || "Failed to update LED Indicator Config",
        "error"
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
        "success"
      );
      fetchLEDConfigs();
    } catch (error: any) {
      showToastNotification(
        error.message || "Failed to delete LED Indicator Config",
        "error"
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

        // Map Excel data to floor format
        const floorsToImport = jsonData.map((row: any) => ({
          floorNumber: parseInt(row.FloorNumber || row.floorNumber, 10),
          name: row.Name || row.name || "",
          isActive: row.IsActive !== undefined ? row.IsActive : true,
        }));

        if (floorsToImport.length === 0) {
          showToastNotification("No valid data found in Excel file", "error");
          return;
        }

        // Use bulk API
        const result = await apiService.bulkCreateFloors(floorsToImport);

        // Show appropriate toast based on results
        if (result.created === 0) {
          showToastNotification(
            `Import failed. ${result.failed} floor(s) could not be created.`,
            "error"
          );
        } else if (result.failed > 0) {
          showToastNotification(
            `Partial import: ${result.created} created, ${result.failed} failed`,
            "error"
          );
        } else {
          showToastNotification(
            `Successfully imported ${result.created} floor(s)`,
            "success"
          );
        }
        fetchFloors();
      } catch (error: any) {
        console.error("Error importing Excel:", error);
        showToastNotification(
          error.message ||
            "Failed to import Excel file. Please check the format.",
          "error"
        );
      }
    };
    input.click();
  };

  return (
    <div className="space-y-6">
      {/* Header Section with consistent layout */}
      <div className="p-6 border-b border-gray-200">
        <div className="flex justify-between items-start mb-6">
          <div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              Floors Management
            </h2>
            <p className="text-sm text-gray-600">
              Manage hospital floors and their configurations
            </p>
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2 bg-black text-white rounded-lg text-sm font-medium hover:bg-gray-800 transition-colors flex items-center gap-2 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add New Floor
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
            onClick={downloadFloorsTemplate}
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
            placeholder="Search floors by name or number..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] focus:border-transparent"
          />
        </div>
      </div>

      {/* Floors Table */}
      {loading ? (
        <div className="p-12 text-center">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">Loading floors...</p>
        </div>
      ) : (
        <div className="overflow-x-auto bg-white rounded-lg shadow">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th
                  onClick={() => handleSort("floorNumber")}
                  className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass(
                    "floorNumber"
                  )}`}
                >
                  <div className="flex items-center gap-1">
                    Floor #
                    {getSortIcon("floorNumber") && (
                      <span className="text-gray-400">
                        {getSortIcon("floorNumber")}
                      </span>
                    )}
                  </div>
                </th>
                <th
                  onClick={() => handleSort("name")}
                  className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass(
                    "name"
                  )}`}
                >
                  <div className="flex items-center gap-1">
                    Name
                    {getSortIcon("name") && (
                      <span className="text-gray-400">
                        {getSortIcon("name")}
                      </span>
                    )}
                  </div>
                </th>
                <th
                  onClick={() => handleSort("stationCount")}
                  className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass(
                    "stationCount"
                  )}`}
                >
                  <div className="flex items-center gap-1">
                    Stations
                    {getSortIcon("stationCount") && (
                      <span className="text-gray-400">
                        {getSortIcon("stationCount")}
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
              {sortedData.map((floor) => (
                <tr key={floor.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">
                      {floor.floorNumber}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">
                      {floor.name || "-"}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">
                      {floor._count?.stations || 0}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => openEditModal(floor)}
                        className="text-blue-600 hover:text-blue-900 cursor-pointer"
                        title="Edit"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteFloor(floor.id)}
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
              No floors found matching your search.
            </div>
          )}
        </div>
      )}

      {/* Create Floor Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold">Add New Floor</h3>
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
                  Floor Number *
                </label>
                <input
                  type="number"
                  value={formData.floorNumber}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      floorNumber: parseInt(e.target.value, 10) || 1,
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                  placeholder="e.g., 1, 2, G, B1"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Floor Name *
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                  placeholder="e.g., First Floor, Ground Floor"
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
                  className="ml-2 text-sm text-gray-700"
                >
                  Active
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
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
                onClick={handleCreateFloor}
                className="px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors cursor-pointer text-sm"
              >
                Add Floor
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Floor Modal */}
      {showEditModal && selectedFloor && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold">Edit Floor</h3>
              <button
                onClick={() => {
                  setShowEditModal(false);
                  setSelectedFloor(null);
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
                  Floor Number *
                </label>
                <input
                  type="number"
                  value={formData.floorNumber}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      floorNumber: parseInt(e.target.value, 10) || 1,
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Floor Name *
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
                  className="ml-2 text-sm text-gray-700"
                >
                  Active
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => {
                  setShowEditModal(false);
                  setSelectedFloor(null);
                  resetForm();
                }}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer text-sm"
              >
                Cancel
              </button>
              <button
                onClick={handleUpdateFloor}
                className="px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors cursor-pointer text-sm"
              >
                Update Floor
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-900">
                Confirm Deletion
              </h3>
              <button
                onClick={() => {
                  setShowDeleteModal(false);
                  setFloorToDelete(null);
                }}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-gray-600 mb-6">
              Are you sure you want to delete this floor? This action cannot be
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
                  setFloorToDelete(null);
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

      {/* LED Indicator Config Section */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <div className="flex justify-between items-start mb-6">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">
                LED Dashboard Configurable Indicator
              </h2>
              <p className="text-sm text-gray-600">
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
                className="px-4 py-2 bg-black text-white rounded-lg text-sm font-medium hover:bg-gray-800 transition-colors flex items-center gap-2 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                Add Configuration
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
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
                        className={`px-2 py-1 text-xs font-medium rounded-full ${
                          config.isActive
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
                          className="text-blue-600 hover:text-blue-900 mr-4 cursor-pointer"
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
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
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
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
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
                    // Only allow numbers (no negative, no decimals)
                    if (value === "" || /^\d+$/.test(value)) {
                      setLedConfigFormData({
                        ...ledConfigFormData,
                        greenThreshold: value === "" ? 0 : parseInt(value, 10),
                      });
                    }
                  }}
                  onBlur={(e) => {
                    // Ensure value is not empty on blur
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
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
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
                    // Only allow numbers (no negative, no decimals)
                    if (value === "" || /^\d+$/.test(value)) {
                      const numValue = value === "" ? 0 : parseInt(value, 10);
                      // Ensure orange threshold is greater than green threshold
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
                    // Ensure value is valid on blur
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
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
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
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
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
                  className="w-4 h-4 text-[#0D5A96] border-gray-300 rounded focus:ring-[#0D5A96]"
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
                  className="px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors cursor-pointer"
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
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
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
                className="flex-1 px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors cursor-pointer"
              >
                Yes, Delete
              </button>
              <button
                onClick={() => {
                  setShowLEDDeleteModal(false);
                  setLedConfigToDelete(null);
                }}
                className="flex-1 px-4 py-2 bg-black text-white rounded-lg hover:bg-gray-800 transition-colors cursor-pointer"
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

export default FloorsDashboard;
