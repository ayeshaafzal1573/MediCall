import React, { useState, useEffect } from "react";
import {
  UserPlus,
  Edit,
  Trash2,
  Search,
  X,
  Download,
  Upload,
  Eye,
  EyeOff,
} from "lucide-react";
import { apiService } from "../../../services/api";
import type { User, Role } from "../../../types";
import { UserRole } from "../../../types";
import * as XLSX from "xlsx";
import { exportTableToPDF } from "../../../utils/pdfExport";
import { downloadStaffTemplate } from "../../../utils/excelTemplates";
import Toast from "../../../components/Toast";
import { useTableSort } from "../../../hooks/useTableSort";
import { useAuth } from "../../auth/hooks/useAuth";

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
  const [errorMessage] = useState("");

  // Auto-dismissing toast notification
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");
  const [roles, setRoles] = useState<Role[]>([]);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [userToDelete, setUserToDelete] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [formData, setFormData] = useState({
    email: "",
    password: "",
    name: "",
    role: UserRole.SNI,
    roleId: "",
    stationIds: [] as string[],
    shift: "",
  });

  useEffect(() => {
    fetchUsers();
    fetchStations();
    fetchRoles();
  }, []);

  const fetchRoles = async () => {
    try {
      const response = await apiService.getRoles();
      // Filter out ADMIN role so it doesn't appear in dropdowns
      const allRoles = response.roles as unknown as Role[];
      const filtered = allRoles.filter((r) => r.code !== "ADMIN");
      setRoles(filtered);
    } catch (error) {
      console.error("Error fetching roles:", error);
    }
  };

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

  const handleCreateUser = async (): Promise<void> => {
    try {
      // Ensure role is a valid legacy enum value, otherwise fallback to SNI
      // This is required because the DB role column is an Enum, but dynamic roles can have any code.
      const validLegacyRoles = ["ADMIN", "HON", "HN", "SNI"];
      const legacyRole = validLegacyRoles.includes(formData.role)
        ? formData.role
        : "SNI";

      const createData: any = {
        email: formData.email,
        password: formData.password,
        name: formData.name,
        role: legacyRole,
        stationIds: formData.stationIds,
        shift: formData.shift,
      };

      // Only include roleId if it's a valid non-empty string
      if (formData.roleId && formData.roleId.trim() !== "") {
        createData.roleId = formData.roleId;
      }

      await apiService.createUser(createData);
      showToastNotification("User created successfully");
      setShowCreateModal(false);
      setShowPassword(false);
      setFormData({
        email: "",
        password: "",
        name: "",
        role: UserRole.SNI,
        roleId: "",
        stationIds: [],
        shift: "",
      });
      fetchUsers();
    } catch (error: any) {
      showToastNotification(error.message || "Failed to create user", "error");
    }
  };

  const handleUpdateUser = async (): Promise<void> => {
    if (!selectedUser) return;
    try {
      const updateData: any = {
        name: formData.name,
        email: formData.email,
        role: formData.role,
        roleId: formData.roleId || undefined,
        stationIds: formData.stationIds,
        shift: formData.shift,
      };

      // Only include password if it's provided
      if (formData.password && formData.password.trim() !== "") {
        updateData.password = formData.password;
      }

      await apiService.updateUser(selectedUser.id, updateData);
      showToastNotification("User updated successfully");
      setShowEditModal(false);
      setShowEditPassword(false);
      setSelectedUser(null);
      fetchUsers();
    } catch (error: any) {
      showToastNotification(error.message || "Failed to update user", "error");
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
      showToastNotification(error.message || "Failed to delete user", "error");
    }
  };

  const openEditModal = (userToEdit: User): void => {
    setSelectedUser(userToEdit);

    // If no roleId set (legacy user), try to match by role code
    let roleId = userToEdit.roleId || "";
    let role = userToEdit.role;
    if (!roleId && role) {
      const matchedRole = roles.find((r) => r.code === role);
      if (matchedRole) {
        roleId = matchedRole.id;
      }
    }

    setFormData({
      email: userToEdit.email,
      password: "",
      name: userToEdit.name,
      role: role,
      roleId: roleId,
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
      "Assigned Wards":
        u.stationAssignments && u.stationAssignments.length > 0
          ? u.stationAssignments.map((a) => a.station?.name || "N/A").join(", ")
          : "-",
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Staff");
    XLSX.writeFile(
      workbook,
      `staff_${new Date().toISOString().split("T")[0]}.xlsx`,
    );
  };

  const handleExportPDF = () => {
    const headers = ["Name", "Email", "Role", "Shift", "Assigned Wards"];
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
      "Staff",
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
            role: (row.Role || row.role || "SNI").toUpperCase() as any,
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
            "error",
          );
        } else if (result.failed > 0) {
          showToastNotification(
            `Partial import: ${result.created} created, ${result.failed} failed`,
            "error",
          );
        } else {
          showToastNotification(
            `Successfully imported ${result.created} user(s)`,
            "success",
          );
        }
        fetchUsers();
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

  const filteredUsers = users.filter(
    (u, index, self) =>
      index === self.findIndex((t) => t.id === u.id) &&
      (u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.role.toLowerCase().includes(searchQuery.toLowerCase())),
  );

  // Add sorting support
  type SortableUser = User & {
    shiftValue: string;
    stationCount: number;
    roleAccessLevel: number; // For sorting by role hierarchy (Admin=100, HON=80, HN=60, SNI=40)
    sortPriority: number; // Composite sort: Role + Ward + Shift
  };

  // Helper function to extract ward number from station name (e.g., "Ward-1" -> 1)
  const extractWardNumber = (stationName: string | undefined): number => {
    if (!stationName) return 999; // No ward = sort last within role
    const match = stationName.match(/(\d+)/);
    return match ? parseInt(match[1], 10) : 999;
  };

  // Helper function to get shift order (Morning=1, Evening=2, Night=3)
  const getShiftOrder = (shift: string | undefined): number => {
    if (!shift) return 0; // No shift = sort first within ward
    const shiftUpper = shift.toUpperCase();
    if (shiftUpper === "MORNING") return 1;
    if (shiftUpper === "EVENING") return 2;
    if (shiftUpper === "NIGHT") return 3;
    return 4;
  };

  const sortableUsers: SortableUser[] = filteredUsers.map((u) => {
    const roleLevel =
      u.roleRef?.accessLevel ||
      (u.role === "ADMIN"
        ? 100
        : u.role === "HON"
          ? 80
          : u.role === "HN"
            ? 60
            : 40);

    // Get first station name for sorting
    const firstStationName = u.stationAssignments?.[0]?.station?.name;
    const wardNumber = extractWardNumber(firstStationName);
    const shiftOrder = getShiftOrder((u as any).shift);

    // Composite sort priority: higher = better
    // Role: 100-40 (descending), Ward: 1-99 (ascending), Shift: 1-3 (ascending)
    // Formula: (roleLevel * 10000) - (wardNumber * 100) - shiftOrder
    const sortPriority = roleLevel * 10000 - wardNumber * 100 - shiftOrder;

    return {
      ...u,
      shiftValue: (u as any).shift || "",
      stationCount: u.stationAssignments?.length || 0,
      roleAccessLevel: roleLevel,
      sortPriority,
    };
  });

  const { sortedData, handleSort, getSortIcon, getSortClass } =
    useTableSort<SortableUser>(sortableUsers, {
      key: "sortPriority",
      direction: "desc",
    });

  return (
    <div className="ncs-page space-y-5">
      <div className="ncs-panel">
        <div className="ncs-panel-header">
          <div className="flex flex-col xl:flex-row justify-between items-start gap-4 mb-5">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 mb-1">
                Staff Management
              </h2>
              <p className="text-sm text-slate-500">
                Manage hospital staff members and their role assignments
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {user?.role === "ADMIN" && (
                <button
                  onClick={() => setShowCreateModal(true)}
                  className="ncs-btn ncs-btn-primary"
                >
                  <UserPlus className="w-4 h-4" />
                  Add New Staff
                </button>
              )}
              <button
                onClick={handleExportExcel}
                className="ncs-btn ncs-btn-primary"
              >
                <Download className="w-4 h-4" />
                Export Excel
              </button>
              <button
                onClick={handleExportPDF}
                className="ncs-btn ncs-btn-primary"
              >
                <Download className="w-4 h-4" />
                Export PDF
              </button>
              <button
                onClick={handleImportExcel}
                className="ncs-btn ncs-btn-primary"
              >
                <Upload className="w-4 h-4" />
                Import Excel
              </button>
            </div>
          </div>
          <div className="flex justify-end mb-4">
            <button
              onClick={downloadStaffTemplate}
              className="text-sm font-semibold text-[#0F766E] hover:underline cursor-pointer"
            >
              Download Import Template
            </button>
          </div>

          {/* Search Bar */}
          <div className="relative group">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-teal-500 transition-colors duration-200 pointer-events-none" />

            <input
              type="text"
              placeholder="Search by name, email, or role..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="
      w-full h-12
      rounded-2xl
      border border-slate-200
      bg-white/90
      pl-12 pr-4
      text-sm text-slate-700
      placeholder:text-slate-400
      shadow-sm
      transition-all duration-200
      outline-none

      hover:border-slate-300
      focus:border-teal-500
      focus:ring-4 focus:ring-teal-100
      focus:shadow-md
    "
            />
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 border-4 border-teal-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-gray-600">Loading staff...</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="ncs-table">
              <thead>
                <tr>
                  <th
                    onClick={() => handleSort("name")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass("name")}`}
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
                    onClick={() => handleSort("email")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass("email")}`}
                  >
                    <div className="flex items-center gap-1">
                      Email
                      {getSortIcon("email") && (
                        <span className="text-gray-400">
                          {getSortIcon("email")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("sortPriority")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass("sortPriority")}`}
                  >
                    <div className="flex items-center gap-1">
                      Role
                      {getSortIcon("sortPriority") && (
                        <span className="text-gray-400">
                          {getSortIcon("sortPriority")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("shiftValue")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass("shiftValue")}`}
                  >
                    <div className="flex items-center gap-1">
                      Shift
                      {getSortIcon("shiftValue") && (
                        <span className="text-gray-400">
                          {getSortIcon("shiftValue")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("stationCount")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass("stationCount")}`}
                  >
                    <div className="flex items-center gap-1">
                      Assigned Wards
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
                        className={`px-2 py-1 text-xs font-medium rounded-full ${u.role === "ADMIN" || u.roleRef?.code === "ADMIN"
                          ? "bg-red-100 text-red-800"
                          : u.role === "HON" ||
                            u.role === "HN" ||
                            u.roleRef?.code === "HON" ||
                            u.roleRef?.code === "HN"
                            ? "bg-teal-100 text-teal-800"
                            : "bg-green-100 text-green-800"
                          }`}
                      >
                        {u.roleRef?.name || u.role.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {(u as any).shift || "-"}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500">
                      {u.stationAssignments && u.stationAssignments.length > 0
                        ? u.stationAssignments
                          .map(
                            (assignment) => assignment.station?.name || "N/A",
                          )
                          .join(", ")
                        : "-"}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openEditModal(u)}
                          className="text-teal-600 hover:text-teal-900 cursor-pointer"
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
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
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
                  Password *
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={formData.password}
                    onChange={(e) =>
                      setFormData({ ...formData, password: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Role *
                </label>
                <select
                  value={formData.roleId}
                  onChange={(e) => {
                    const selectedRoleId = e.target.value;
                    const selectedRole = roles.find(
                      (r) => r.id === selectedRoleId,
                    );
                    if (selectedRole) {
                      setFormData({
                        ...formData,
                        roleId: selectedRoleId,
                        role: selectedRole.code as UserRole,
                      });
                    } else {
                      setFormData({
                        ...formData,
                        roleId: "",
                        role: UserRole.SNI,
                      });
                    }
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  required
                >
                  <option value="">-- Select Role --</option>
                  {roles.map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name}
                    </option>
                  ))}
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
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D9488]"
                >
                  <option value="">-- Select Shift --</option>
                  <option value="MORNING">Morning</option>
                  <option value="EVENING">Evening</option>
                  <option value="NIGHT">Night</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Assigned Wards
                </label>
                <div className="border border-gray-300 rounded-lg p-2 max-h-[180px] overflow-y-auto space-y-1">
                  {stations.length === 0 ? (
                    <p className="text-sm text-gray-400 text-center py-2">No wards available</p>
                  ) : (
                    stations.map((station) => {
                      const isSelected = formData.stationIds.includes(station.id);
                      return (
                        <label
                          key={station.id}
                          className={`flex items-center gap-2 px-3 py-2 rounded-md cursor-pointer transition-colors ${isSelected
                              ? "bg-teal-50 border border-teal-200"
                              : "hover:bg-gray-50 border border-transparent"
                            }`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {
                              setFormData({
                                ...formData,
                                stationIds: isSelected
                                  ? formData.stationIds.filter((id) => id !== station.id)
                                  : [...formData.stationIds, station.id],
                              });
                            }}
                            className="w-4 h-4 text-[#0D9488] border-gray-300 rounded focus:ring-[#0D9488]"
                          />
                          <span className="text-sm text-gray-700">
                            {station.name} - Floor {station.floor?.floorNumber || "N/A"}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
                {formData.stationIds.length > 0 && (
                  <p className="text-xs text-gray-500 mt-1">
                    {formData.stationIds.length} ward(s) selected
                  </p>
                )}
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
                  style={{ backgroundColor: "#0F766E" }}
                  className="px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer text-sm"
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
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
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
                <div className="relative">
                  <input
                    type={showEditPassword ? "text" : "password"}
                    value={formData.password}
                    onChange={(e) =>
                      setFormData({ ...formData, password: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg pr-10"
                    placeholder="Enter new password (optional)"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEditPassword(!showEditPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700 cursor-pointer"
                  >
                    {showEditPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Role *
                </label>
                <select
                  value={formData.roleId}
                  onChange={(e) => {
                    const selectedRoleId = e.target.value;
                    const selectedRole = roles.find(
                      (r) => r.id === selectedRoleId,
                    );
                    if (selectedRole) {
                      setFormData({
                        ...formData,
                        roleId: selectedRoleId,
                        role: selectedRole.code as UserRole,
                      });
                    } else {
                      setFormData({
                        ...formData,
                        roleId: "",
                        role: UserRole.SNI,
                      });
                    }
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  required
                >
                  <option value="">-- Select Role --</option>
                  {roles.map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name}
                    </option>
                  ))}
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
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D9488]"
                >
                  <option value="">-- Select Shift --</option>
                  <option value="MORNING">Morning</option>
                  <option value="EVENING">Evening</option>
                  <option value="NIGHT">Night</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Assigned Wards
                </label>
                <div className="border border-gray-300 rounded-lg p-2 max-h-[180px] overflow-y-auto space-y-1">
                  {stations.length === 0 ? (
                    <p className="text-sm text-gray-400 text-center py-2">No wards available</p>
                  ) : (
                    stations.map((station) => {
                      const isSelected = formData.stationIds.includes(station.id);
                      return (
                        <label
                          key={station.id}
                          className={`flex items-center gap-2 px-3 py-2 rounded-md cursor-pointer transition-colors ${isSelected
                              ? "bg-teal-50 border border-teal-200"
                              : "hover:bg-gray-50 border border-transparent"
                            }`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {
                              setFormData({
                                ...formData,
                                stationIds: isSelected
                                  ? formData.stationIds.filter((id) => id !== station.id)
                                  : [...formData.stationIds, station.id],
                              });
                            }}
                            className="w-4 h-4 text-[#0D9488] border-gray-300 rounded focus:ring-[#0D9488]"
                          />
                          <span className="text-sm text-gray-700">
                            {station.name} - Floor {station.floor?.floorNumber || "N/A"}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
                {formData.stationIds.length > 0 && (
                  <p className="text-xs text-gray-500 mt-1">
                    {formData.stationIds.length} ward(s) selected
                  </p>
                )}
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
                  style={{ backgroundColor: "#0F766E" }}
                  className="px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer text-sm"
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
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50">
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
                style={{ backgroundColor: "#0F766E" }}
                className="flex-1 px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer"
              >
                Yes, Delete
              </button>
              <button
                onClick={() => {
                  setShowDeleteModal(false);
                  setUserToDelete(null);
                }}
                style={{ backgroundColor: "#0F766E" }}
                className="flex-1 px-4 py-2 text-white rounded-lg hover:opacity-90 transition-opacity cursor-pointer"
              >
                Cancel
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

export default StaffManagementDashboard;
