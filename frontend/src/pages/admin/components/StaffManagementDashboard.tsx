import React, { useState, useEffect } from "react";
import {
  UserPlus,
  Edit,
  Trash2,
  Search,
  X,
  Download,
  Upload,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { apiService } from "../../../services/api";
import { useAuth } from "../../auth/hooks/useAuth";
import type { User } from "../../../types";
import { UserRole } from "../../../types";
import * as XLSX from "xlsx";
import { exportTableToPDF } from "../../../utils/pdfExport";
import { downloadStaffTemplate } from "../../../utils/excelTemplates";
import Toast from "../../../components/Toast";
import { useTableSort } from "../../../hooks/useTableSort";

const StaffManagementDashboard: React.FC = () => {
  const { user } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [stations, setStations] = useState<any[]>([]);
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
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [userToDelete, setUserToDelete] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    email: "",
    password: "",
    name: "",
    role: UserRole.SNI,
    stationIds: [] as string[],
    shift: "",
  });


  useEffect(() => {
    fetchUsers();
    fetchStations();
  }, []);

  const fetchUsers = async (): Promise<void> => {
    try {
      setLoading(true);
      const response = await apiService.getUsers();
      setUsers(response.users);
    } catch (error) {
      console.error("Error fetching users:", error);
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

  const handleCreateUser = async (): Promise<void> => {
    try {
      await apiService.createUser(formData as any);
      setShowCreateModal(false);
      setFormData({
        email: "",
        password: "",
        name: "",
        role: UserRole.SNI,
        stationIds: [],
        shift: "",
      });
      fetchUsers();
    } catch (error: any) {
      alert(error.message || "Failed to create user");
    }
  };

  const handleUpdateUser = async (): Promise<void> => {
    if (!selectedUser) return;
    try {
      const updateData: any = {
        name: formData.name,
        email: formData.email,
        role: formData.role,
        stationIds: formData.stationIds,
        shift: formData.shift,
      };

      // Only include password if it's provided
      if (formData.password && formData.password.trim() !== "") {
        updateData.password = formData.password;
      }

      await apiService.updateUser(selectedUser.id, updateData);
      setShowEditModal(false);
      setSelectedUser(null);
      fetchUsers();
    } catch (error: any) {
      alert(error.message || "Failed to update user");
    }
  };

  const handleDeleteUser = (userId: string) => {
    setUserToDelete(userId);
    setShowDeleteModal(true);
  };

  const confirmDelete = async () => {
    if (!userToDelete) return;
    try {
      await apiService.deleteUser(userToDelete);
      setShowDeleteModal(false);
      setUserToDelete(null);
      fetchUsers();
    } catch (error: any) {
      alert(error.message || "Failed to delete user");
    }
  };

  const openEditModal = (userToEdit: User): void => {
    setSelectedUser(userToEdit);
    setFormData({
      email: userToEdit.email,
      password: "",
      name: userToEdit.name,
      role: userToEdit.role,
      stationIds: userToEdit.stationAssignments?.map((a) => a.stationId) || [],
      shift: (userToEdit as any).shift || "",
    });
    setShowEditModal(true);
  };

  const handleExportExcel = () => {
    // Export only displayed columns - no IDs or hidden data
    const dataToExport = sortedData.map((u) => ({
      Name: u.name,
      Email: u.email,
      Role: u.role.replace(/_/g, " "),
      Shift: (u as any).shift || "-",
      "Assigned Stations":
        u.stationAssignments && u.stationAssignments.length > 0
          ? u.stationAssignments.map((a) => a.station?.name || "N/A").join(", ")
          : "-",
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Staff");
    XLSX.writeFile(
      workbook,
      `staff_${new Date().toISOString().split("T")[0]}.xlsx`
    );
  };

  const handleExportPDF = () => {
    const headers = ["Name", "Email", "Role", "Shift", "Assigned Stations"];
    const data = sortedData.map((u) => [
      u.name,
      u.email,
      u.role.replace(/_/g, " "),
      (u as any).shift || "-",
      u.stationAssignments && u.stationAssignments.length > 0
        ? u.stationAssignments.map((a) => a.station?.name || "N/A").join(", ")
        : "-",
    ]);
    exportTableToPDF(
      "Staff Management",
      "Hospital Staff Members",
      headers,
      data,
      "Staff"
    );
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

        // Map Excel data to staff format
        const staffToImport = jsonData.map((row: any) => {
          const stationNamesStr = row.StationNames || row.stationNames || "";
          const stationNamesList = stationNamesStr
            .toString()
            .split(",")
            .map((s: string) => s.trim())
            .filter(Boolean);

          const stationIds = stations
            .filter((s) => stationNamesList.includes(s.name))
            .map((s) => s.id);

          return {
            name: (row.Name || row.name || "").toString(),
            email: (row.Email || row.email || "").toString(),
            password: (
              row.Password ||
              row.password ||
              "Hospital@123"
            ).toString(),
            role: (
              row.Role ||
              row.role ||
              "SNI"
            ).toUpperCase() as any,
            shift: (row.Shift || row.shift || "").toUpperCase(),
            stationIds: stationIds,
          };
        });

        if (staffToImport.length === 0) {
          showToastNotification("No valid data found in Excel file", "error");
          return;
        }

        // Use bulk API
        const result = await apiService.bulkCreateUsers(staffToImport);

        // Show appropriate toast based on results
        if (result.created === 0) {
          showToastNotification(
            `Import failed. ${result.failed} user(s) could not be created.`,
            "error"
          );
        } else if (result.failed > 0) {
          showToastNotification(
            `Partial import: ${result.created} created, ${result.failed} failed`,
            "error"
          );
        } else {
          showToastNotification(
            `Successfully imported ${result.created} user(s)`,
            "success"
          );
        }
        fetchUsers();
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

  const filteredUsers = users.filter(
    (u) =>
      u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.role.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Add sorting support
  type SortableUser = User & {
    shiftValue: string;
    stationCount: number;
  };
  
  const sortableUsers: SortableUser[] = filteredUsers.map(u => ({
    ...u,
    shiftValue: (u as any).shift || '',
    stationCount: u.stationAssignments?.length || 0,
  }));

  const { sortedData, handleSort, sortConfig, getSortIcon, getSortClass } = useTableSort<SortableUser>(sortableUsers);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <div className="flex justify-between items-start mb-6">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">
                Staff Manager
              </h2>
              <p className="text-sm text-gray-600">
                Manage hospital staff members and their role assignments
              </p>
            </div>
            <div className="flex gap-3">
              {user?.role === "ADMIN" && (
                <button
                  onClick={() => setShowCreateModal(true)}
                  className="px-4 py-2 bg-black text-white rounded-lg text-sm font-medium hover:bg-[#EB9606] hover:text-black transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  Add New Staff
                </button>
              )}
              <button
                onClick={handleExportExcel}
                className="px-4 py-2 bg-black text-white rounded-lg text-sm font-medium hover:bg-[#EB9606] hover:text-black transition-colors cursor-pointer flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                Export Excel
              </button>
              <button
                onClick={handleExportPDF}
                className="px-4 py-2 bg-black text-white rounded-lg text-sm font-medium hover:bg-[#EB9606] hover:text-black transition-colors cursor-pointer flex items-center gap-2"
              >
                <Download className="w-4 h-4" />
                Export PDF
              </button>
              <button
                onClick={handleImportExcel}
                className="px-4 py-2 bg-black text-white rounded-lg text-sm font-medium hover:bg-[#EB9606] hover:text-black transition-colors flex items-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                Import Excel
              </button>
            </div>
          </div>
          <div className="flex justify-end mb-4">
            <button
              onClick={downloadStaffTemplate}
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
              placeholder="Search by name, email, or role..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] focus:border-transparent"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-gray-600">Loading staff...</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th 
                    onClick={() => handleSort('name')}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass('name')}`}
                  >
                    <div className="flex items-center gap-1">
                      Name
                      {getSortIcon('name') && <span className="text-gray-400">{getSortIcon('name')}</span>}
                    </div>
                  </th>
                  <th 
                    onClick={() => handleSort('email')}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass('email')}`}
                  >
                    <div className="flex items-center gap-1">
                      Email
                      {getSortIcon('email') && <span className="text-gray-400">{getSortIcon('email')}</span>}
                    </div>
                  </th>
                  <th 
                    onClick={() => handleSort('role')}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass('role')}`}
                  >
                    <div className="flex items-center gap-1">
                      Role
                      {getSortIcon('role') && <span className="text-gray-400">{getSortIcon('role')}</span>}
                    </div>
                  </th>
                  <th 
                    onClick={() => handleSort('shiftValue')}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass('shiftValue')}`}
                  >
                    <div className="flex items-center gap-1">
                      Shift
                      {getSortIcon('shiftValue') && <span className="text-gray-400">{getSortIcon('shiftValue')}</span>}
                    </div>
                  </th>
                  <th 
                    onClick={() => handleSort('stationCount')}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass('stationCount')}`}
                  >
                    <div className="flex items-center gap-1">
                      Assigned Stations
                      {getSortIcon('stationCount') && <span className="text-gray-400">{getSortIcon('stationCount')}</span>}
                    </div>
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {sortedData.map((u) => (
                  <tr key={u.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {u.name}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {u.email}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-1 text-xs font-medium rounded-full ${
                          u.role === "ADMIN"
                            ? "bg-red-100 text-red-800"
                            : u.role === "HOUSE_OF_NURSING" ||
                              u.role === "HOUSE_NURSING"
                            ? "bg-blue-100 text-blue-800"
                            : "bg-green-100 text-green-800"
                        }`}
                      >
                        {u.role.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {(u as any).shift || "-"}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      {u.stationAssignments && u.stationAssignments.length > 0
                        ? u.stationAssignments
                            .map(
                              (assignment) => assignment.station?.name || "N/A"
                            )
                            .join(", ")
                        : "-"}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openEditModal(u)}
                          className="text-blue-600 hover:text-blue-900 cursor-pointer"
                          title="Edit"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        {u.id !== user?.id && (
                          <button
                            onClick={() => handleDeleteUser(u.id)}
                            className="text-red-600 hover:text-red-900 cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create User Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold">Add New Staff Member</h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Name
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) =>
                    setFormData({ ...formData, email: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  value={formData.password}
                  onChange={(e) =>
                    setFormData({ ...formData, password: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Role
                </label>
                <select
                  value={formData.role}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      role: e.target.value as UserRole,
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                >
                  {user?.role === "ADMIN" && (
                    <>
                      <option value="HON">Head of Nursing</option>
                      <option value="HN">Head Nurse</option>
                    </>
                  )}
                  <option value="SNI">Shift Incharge</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Shift
                </label>
                <select
                  value={formData.shift}
                  onChange={(e) =>
                    setFormData({ ...formData, shift: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                >
                  <option value="">-- Select Shift --</option>
                  <option value="MORNING">Morning</option>
                  <option value="EVENING">Evening</option>
                  <option value="NIGHT">Night</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Assigned Stations
                </label>
                <select
                  multiple
                  value={formData.stationIds}
                  onChange={(e) => {
                    const selected = Array.from(
                      e.target.selectedOptions,
                      (option) => option.value
                    );
                    setFormData({ ...formData, stationIds: selected });
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] min-h-[120px]"
                >
                  {stations.map((station) => (
                    <option key={station.id} value={station.id}>
                      {station.name} - Floor{" "}
                      {station.floor?.floorNumber || "N/A"}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-1">
                  Hold Ctrl/Cmd to select multiple stations
                </p>
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer text-sm"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateUser}
                  className="px-4 py-2 bg-black text-white rounded-lg hover:bg-[#EB9606] hover:text-black transition-colors cursor-pointer text-sm"
                >
                  Add Staff
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit User Modal */}
      {showEditModal && selectedUser && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold">Edit Staff Member</h3>
              <button
                onClick={() => {
                  setShowEditModal(false);
                  setSelectedUser(null);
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
                  Name
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) =>
                    setFormData({ ...formData, email: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  placeholder="Enter email address"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Password (Leave blank to keep current password)
                </label>
                <input
                  type="password"
                  value={formData.password}
                  onChange={(e) =>
                    setFormData({ ...formData, password: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  placeholder="Enter new password (optional)"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Role
                </label>
                <select
                  value={formData.role}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      role: e.target.value as UserRole,
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                >
                  {user?.role === "ADMIN" && (
                    <>
                      <option value="HON">Head of Nursing</option>
                      <option value="HN">Head Nurse</option>
                    </>
                  )}
                  <option value="SNI">Shift Incharge</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Shift
                </label>
                <select
                  value={formData.shift}
                  onChange={(e) =>
                    setFormData({ ...formData, shift: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96]"
                >
                  <option value="">-- Select Shift --</option>
                  <option value="MORNING">Morning</option>
                  <option value="EVENING">Evening</option>
                  <option value="NIGHT">Night</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Assigned Stations
                </label>
                <select
                  multiple
                  value={formData.stationIds}
                  onChange={(e) => {
                    const selected = Array.from(
                      e.target.selectedOptions,
                      (option) => option.value
                    );
                    setFormData({ ...formData, stationIds: selected });
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] min-h-[120px]"
                >
                  {stations.map((station) => (
                    <option key={station.id} value={station.id}>
                      {station.name} - Floor{" "}
                      {station.floor?.floorNumber || "N/A"}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-1">
                  Hold Ctrl/Cmd to select multiple stations
                </p>
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  onClick={() => {
                    setShowEditModal(false);
                    setSelectedUser(null);
                  }}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer text-sm"
                >
                  Cancel
                </button>
                <button
                  onClick={handleUpdateUser}
                  className="px-4 py-2 bg-black text-white rounded-lg hover:bg-[#EB9606] hover:text-black transition-colors cursor-pointer text-sm"
                >
                  Update Staff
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
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-gray-900">
                Delete User?
              </h3>
              <button
                onClick={() => {
                  setShowDeleteModal(false);
                  setUserToDelete(null);
                }}
                className="text-gray-400 hover:text-gray-600 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-gray-600 mb-6">
              Are you sure you want to delete this user? This action cannot be
              undone.
            </p>
            <div className="flex gap-3">
              <button
                onClick={confirmDelete}
                className="flex-1 px-4 py-2 bg-black text-white rounded-lg hover:bg-[#EB9606] hover:text-black transition-colors cursor-pointer"
              >
                Yes, Delete
              </button>
              <button
                onClick={() => {
                  setShowDeleteModal(false);
                  setUserToDelete(null);
                }}
                className="flex-1 px-4 py-2 bg-black text-white rounded-lg hover:bg-[#EB9606] hover:text-black transition-colors cursor-pointer"
              >
                Cancel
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
                className="px-4 py-2 bg-black text-white rounded-lg hover:bg-[#EB9606] hover:text-black transition-colors cursor-pointer"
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

export default StaffManagementDashboard;
