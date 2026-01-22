import React, { useState, useEffect } from "react";
import {
  Search,
  Edit,
  Trash2,
  Plus,
  X,
  Shield,
  AlertCircle,
  Users,
  Lock,
} from "lucide-react";
import { apiService } from "../../../services/api";
import { Role } from "../../../types";
import Toast from "../../../components/Toast";
import { useTableSort } from "../../../hooks/useTableSort";

// Predefined access level options for staff roles
const ACCESS_LEVEL_OPTIONS = [
  {
    value: 100,
    label: "Administrator",
    description: "Full system access - Admin panel, user management",
  },
  {
    value: 80,
    label: "Head of Nursing",
    description: "All wards, all shifts, export capabilities",
  },
  {
    value: 60,
    label: "Head Nurse",
    description: "Assigned ward, all shifts, export capabilities",
  },
  {
    value: 40,
    label: "Shift Incharge",
    description: "Assigned ward and shift only",
  },
];

const RolesDashboard: React.FC = () => {
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [selectedRole, setSelectedRole] = useState<Role | null>(null);

  // Toast notification
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  // Form data
  const [formData, setFormData] = useState({
    code: "",
    name: "",
    description: "",
    accessLevel: 40, // Default to Shift Incharge level
    canAccessAllStations: false,
    canAccessAllShifts: false,
    isActive: true,
  });

  useEffect(() => {
    fetchRoles();
  }, []);

  const showToastNotification = (
    message: string,
    type: "success" | "error" = "success",
  ) => {
    setToastMessage(message);
    setToastType(type);
    setShowToast(true);
  };

  const fetchRoles = async () => {
    try {
      setLoading(true);
      const response = await apiService.getRoles();
      setRoles(response.roles as unknown as Role[]);
    } catch (error: any) {
      console.error("Error fetching roles:", error);
      showToastNotification(error.message || "Failed to fetch roles", "error");
    } finally {
      setLoading(false);
    }
  };

  const { sortedData, handleSort, getSortIcon } = useTableSort(roles, {
    key: "accessLevel",
    direction: "desc",
  });

  const filteredRoles = sortedData.filter(
    (role) =>
      role.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      role.code.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const handleCreateRole = async () => {
    try {
      if (!formData.code || !formData.name) {
        showToastNotification("Role Code and Name are required", "error");
        return;
      }

      if (!formData.accessLevel || formData.accessLevel < 1) {
        showToastNotification("Access Level is required", "error");
        return;
      }

      await apiService.createRole(formData);
      showToastNotification("Role created successfully");
      setShowCreateModal(false);
      resetForm();
      fetchRoles();
    } catch (error: any) {
      showToastNotification(error.message || "Failed to create role", "error");
    }
  };

  const handleUpdateRole = async () => {
    if (!selectedRole) return;
    try {
      await apiService.updateRole(selectedRole.id, formData);
      showToastNotification("Role updated successfully");
      setShowEditModal(false);
      resetForm();
      fetchRoles();
    } catch (error: any) {
      showToastNotification(error.message || "Failed to update role", "error");
    }
  };

  const handleDeleteRole = async () => {
    if (!selectedRole) return;
    try {
      await apiService.deleteRole(selectedRole.id);
      showToastNotification("Role deleted successfully");
      setShowDeleteModal(false);
      fetchRoles();
    } catch (error: any) {
      showToastNotification(error.message || "Failed to delete role", "error");
      setShowDeleteModal(false);
      // Refresh to get updated user counts
      fetchRoles();
    }
  };

  const resetForm = () => {
    setFormData({
      code: "",
      name: "",
      description: "",
      accessLevel: 40, // Default to Shift Incharge
      canAccessAllStations: false,
      canAccessAllShifts: false,
      isActive: true,
    });
    setSelectedRole(null);
  };

  const openEditModal = (role: Role) => {
    setSelectedRole(role);
    setFormData({
      code: role.code,
      name: role.name,
      description: role.description || "",
      accessLevel: role.accessLevel,
      canAccessAllStations: role.canAccessAllStations,
      canAccessAllShifts: role.canAccessAllShifts,
      isActive: role.isActive,
    });
    setShowEditModal(true);
  };

  const openDeleteModal = (role: Role) => {
    setSelectedRole(role);
    setShowDeleteModal(true);
  };

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 mb-1">Staff Roles</h2>
          <p className="text-sm text-gray-600">
            Manage dynamic staff roles and their access permissions
          </p>
        </div>
        <button
          onClick={() => {
            resetForm();
            setShowCreateModal(true);
          }}
          className="px-4 py-2 bg-[#4F90C0] text-white rounded-lg text-sm font-medium hover:opacity-90 transition-all flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add New Role
        </button>
      </div>

      {/* Filters & Search */}
      <div className="mb-6 flex flex-col md:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by role name or code..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4F90C0] focus:border-transparent transition-all"
          />
        </div>
      </div>

      {/* Roles Table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th
                  className="px-6 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider cursor-pointer group"
                  onClick={() => handleSort("code")}
                >
                  <div className="flex items-center gap-2">
                    Role {getSortIcon("code")}
                  </div>
                </th>
                <th
                  className="px-6 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider cursor-pointer group"
                  onClick={() => handleSort("name")}
                >
                  <div className="flex items-center gap-2">
                    Name {getSortIcon("name")}
                  </div>
                </th>
                <th
                  className="px-6 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider cursor-pointer group"
                  onClick={() => handleSort("accessLevel")}
                >
                  <div className="flex items-center gap-2">
                    Level {getSortIcon("accessLevel")}
                  </div>
                </th>
                <th className="px-6 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Permissions
                </th>
                <th className="px-6 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider">
                  Users
                </th>
                <th className="px-6 py-3 text-xs font-semibold text-gray-600 uppercase tracking-wider text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center">
                    <div className="flex justify-center flex-col items-center gap-3">
                      <div className="w-8 h-8 border-2 border-[#4F90C0] border-t-transparent rounded-full animate-spin"></div>
                      <p className="text-sm text-gray-500 font-medium">
                        Loading roles...
                      </p>
                    </div>
                  </td>
                </tr>
              ) : filteredRoles.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <div className="p-3 bg-gray-50 rounded-full">
                        <Users className="w-6 h-6 text-gray-400" />
                      </div>
                      <p className="text-sm text-gray-500 font-medium">
                        No roles found matching your search
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredRoles.map((role) => (
                  <tr
                    key={role.id}
                    className="hover:bg-gray-50/50 transition-colors group"
                  >
                    <td className="px-6 py-4">
                      <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-gray-100 text-gray-700">
                        {role.code}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div>
                        <div className="text-sm font-semibold text-gray-900">
                          {role.name}
                        </div>
                        {role.description && (
                          <div className="text-xs text-gray-500 truncate max-w-xs">
                            {role.description}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2">
                        <div className="w-12 bg-gray-100 rounded-full h-1.5 overflow-hidden">
                          <div
                            className="bg-[#4F90C0] h-full"
                            style={{
                              width: `${Math.min(role.accessLevel, 100)}%`,
                            }}
                          ></div>
                        </div>
                        <span className="text-sm font-medium text-gray-600">
                          {role.accessLevel}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1">
                        {role.canAccessAllStations && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-blue-50 text-blue-700 border border-blue-100">
                            All Wards
                          </span>
                        )}
                        {role.canAccessAllShifts && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-purple-50 text-purple-700 border border-purple-100">
                            All Shifts
                          </span>
                        )}
                        {!role.canAccessAllStations &&
                          !role.canAccessAllShifts && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-gray-50 text-gray-600 border border-gray-100">
                              Restricted
                            </span>
                          )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600 font-medium">
                      {(role as any)._count?.users || 0}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => openEditModal(role)}
                          disabled={role.code === "ADMIN"}
                          className={`p-1 rounded-md border border-transparent transition-colors ${role.code === "ADMIN" ? "text-gray-300 cursor-not-allowed" : "text-gray-400 hover:text-[#4F90C0] hover:bg-white hover:border-gray-200 cursor-pointer"}`}
                          title={
                            role.code === "ADMIN"
                              ? "Admin Role Locked"
                              : "Edit Role"
                          }
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        {/* Delete button - show for all non-ADMIN, non-system roles */}
                        {role.code !== "ADMIN" && !role.isSystemRole && (
                          <button
                            onClick={() => openDeleteModal(role)}
                            className="p-1 text-gray-400 hover:text-red-600 transition-colors rounded-md hover:bg-white border border-transparent hover:border-gray-200 cursor-pointer"
                            title="Delete Role"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                        {(role.code === "ADMIN" || role.isSystemRole) && (
                          <div
                            className="p-1 text-gray-300"
                            title="System Role (Locked)"
                          >
                            <Lock className="w-4 h-4" />
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Backdrop Utils */}
      {(showCreateModal || showEditModal || showDeleteModal) && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
          {/* Create Modal */}
          {showCreateModal && (
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden transform transition-all">
              <div className="mt-2 p-6 flex items-center justify-between border-b border-gray-100">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-blue-50 text-[#4F90C0] rounded-xl">
                    <Shield className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-gray-900">
                      Add New Role
                    </h3>
                    <p className="text-sm text-gray-500">
                      Define staff access levels
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto custom-scrollbar">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                      Role <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#4F90C0] focus:border-transparent transition-all"
                      placeholder="e.g. NURSE"
                      value={formData.code}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          code: e.target.value.toUpperCase(),
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                      Access Level <span className="text-red-500">*</span>
                    </label>
                    <select
                      className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#4F90C0] focus:border-transparent transition-all cursor-pointer"
                      value={formData.accessLevel}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          accessLevel: parseInt(e.target.value),
                        })
                      }
                    >
                      {ACCESS_LEVEL_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label} (Level {option.value})
                        </option>
                      ))}
                    </select>
                    <p className="text-[10px] text-gray-500 mt-1 italic">
                      {ACCESS_LEVEL_OPTIONS.find(
                        (o) => o.value === formData.accessLevel,
                      )?.description || "Select access level"}
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                    Display Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#4F90C0] focus:border-transparent transition-all"
                    placeholder="e.g. Registered Nurse"
                    value={formData.name}
                    onChange={(e) =>
                      setFormData({ ...formData, name: e.target.value })
                    }
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#4F90C0] focus:border-transparent transition-all resize-none"
                    placeholder="Briefly describe the responsibilities of this role..."
                    value={formData.description}
                    onChange={(e) =>
                      setFormData({ ...formData, description: e.target.value })
                    }
                  />
                </div>

                <div className="space-y-3 pt-2">
                  <h4 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2">
                    Permissions
                  </h4>
                  <div
                    className="flex items-center justify-between p-3 bg-gray-50 rounded-xl hover:bg-gray-100 cursor-pointer transition-colors"
                    onClick={() =>
                      setFormData({
                        ...formData,
                        canAccessAllStations: !formData.canAccessAllStations,
                      })
                    }
                  >
                    <div>
                      <p className="text-sm font-semibold text-gray-800">
                        All Ward Access
                      </p>
                      <p className="text-[10px] text-gray-500 italic">
                        User can view data from all hospital wards
                      </p>
                    </div>
                    <div
                      className={`w-10 h-6 flex items-center rounded-full p-1 transition-colors ${formData.canAccessAllStations ? "bg-green-500" : "bg-gray-300"}`}
                    >
                      <div
                        className={`bg-white w-4 h-4 rounded-full shadow-sm transform transition-transform ${formData.canAccessAllStations ? "translate-x-4" : ""}`}
                      ></div>
                    </div>
                  </div>

                  <div
                    className="flex items-center justify-between p-3 bg-gray-50 rounded-xl hover:bg-gray-100 cursor-pointer transition-colors"
                    onClick={() =>
                      setFormData({
                        ...formData,
                        canAccessAllShifts: !formData.canAccessAllShifts,
                      })
                    }
                  >
                    <div>
                      <p className="text-sm font-semibold text-gray-800">
                        All Shift Access
                      </p>
                      <p className="text-[10px] text-gray-500 italic">
                        User can view historical data for all shifts
                      </p>
                    </div>
                    <div
                      className={`w-10 h-6 flex items-center rounded-full p-1 transition-colors ${formData.canAccessAllShifts ? "bg-green-500" : "bg-gray-300"}`}
                    >
                      <div
                        className={`bg-white w-4 h-4 rounded-full shadow-sm transform transition-transform ${formData.canAccessAllShifts ? "translate-x-4" : ""}`}
                      ></div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-6 bg-gray-50 border-t border-gray-100 flex gap-3">
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 px-4 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-semibold hover:bg-gray-100 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleCreateRole}
                  className="flex-1 px-4 py-2.5 bg-[#4F90C0] text-white rounded-xl text-sm font-semibold hover:opacity-90 shadow-md shadow-blue-200 transition-all cursor-pointer"
                >
                  Create Role
                </button>
              </div>
            </div>
          )}

          {/* Edit Modal */}
          {showEditModal && selectedRole && (
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden transform transition-all">
              <div className="mt-2 p-6 flex items-center justify-between border-b border-gray-100">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-blue-50 text-[#4F90C0] rounded-xl">
                    <Edit className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-gray-900">
                      Edit Role
                    </h3>
                    <p className="text-sm text-gray-500">
                      Modify existing role settings
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowEditModal(false)}
                  className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto custom-scrollbar">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                      Role{" "}
                      {selectedRole.isSystemRole && (
                        <Lock className="inline w-3 h-3 text-[#4F90C0] ml-1" />
                      )}
                    </label>
                    <input
                      type="text"
                      disabled={selectedRole.isSystemRole}
                      className={`w-full px-4 py-2 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#4F90C0] focus:border-transparent transition-all ${
                        selectedRole.isSystemRole
                          ? "bg-gray-100 text-gray-500 border-gray-200 cursor-not-allowed"
                          : "bg-gray-50 border-gray-200"
                      }`}
                      value={formData.code}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          code: e.target.value.toUpperCase(),
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                      Access Level <span className="text-red-500">*</span>
                    </label>
                    <select
                      className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#4F90C0] focus:border-transparent transition-all cursor-pointer"
                      value={formData.accessLevel}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          accessLevel: parseInt(e.target.value),
                        })
                      }
                    >
                      {ACCESS_LEVEL_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label} (Level {option.value})
                        </option>
                      ))}
                    </select>
                    <p className="text-[10px] text-gray-500 mt-1 italic">
                      {ACCESS_LEVEL_OPTIONS.find(
                        (o) => o.value === formData.accessLevel,
                      )?.description || "Select access level"}
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                    Display Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#4F90C0] focus:border-transparent transition-all"
                    value={formData.name}
                    onChange={(e) =>
                      setFormData({ ...formData, name: e.target.value })
                    }
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1.5">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    className="w-full px-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#4F90C0] focus:border-transparent transition-all resize-none"
                    value={formData.description}
                    onChange={(e) =>
                      setFormData({ ...formData, description: e.target.value })
                    }
                  />
                </div>

                <div className="space-y-3 pt-2 border-t border-gray-50">
                  <h4 className="text-sm font-bold text-gray-900 border-b border-gray-100 pb-2">
                    Permissions
                  </h4>
                  <div
                    className="flex items-center justify-between p-3 bg-gray-50 rounded-xl hover:bg-gray-100 cursor-pointer transition-colors"
                    onClick={() =>
                      setFormData({
                        ...formData,
                        canAccessAllStations: !formData.canAccessAllStations,
                      })
                    }
                  >
                    <div>
                      <p className="text-sm font-semibold text-gray-800">
                        All Ward Access
                      </p>
                      <p className="text-[10px] text-gray-500 italic">
                        User can view data from all hospital wards
                      </p>
                    </div>
                    <div
                      className={`w-10 h-6 flex items-center rounded-full p-1 transition-colors ${formData.canAccessAllStations ? "bg-green-500" : "bg-gray-300"}`}
                    >
                      <div
                        className={`bg-white w-4 h-4 rounded-full shadow-sm transform transition-transform ${formData.canAccessAllStations ? "translate-x-4" : ""}`}
                      ></div>
                    </div>
                  </div>

                  <div
                    className="flex items-center justify-between p-3 bg-gray-50 rounded-xl hover:bg-gray-100 cursor-pointer transition-colors"
                    onClick={() =>
                      setFormData({
                        ...formData,
                        canAccessAllShifts: !formData.canAccessAllShifts,
                      })
                    }
                  >
                    <div>
                      <p className="text-sm font-semibold text-gray-800">
                        All Shift Access
                      </p>
                      <p className="text-[10px] text-gray-500 italic">
                        User can view historical data for all shifts
                      </p>
                    </div>
                    <div
                      className={`w-10 h-6 flex items-center rounded-full p-1 transition-colors ${formData.canAccessAllShifts ? "bg-green-500" : "bg-gray-300"}`}
                    >
                      <div
                        className={`bg-white w-4 h-4 rounded-full shadow-sm transform transition-transform ${formData.canAccessAllShifts ? "translate-x-4" : ""}`}
                      ></div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-6 bg-gray-50 border-t border-gray-100 flex gap-3">
                <button
                  onClick={() => setShowEditModal(false)}
                  className="flex-1 px-4 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-semibold hover:bg-gray-100 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleUpdateRole}
                  className="flex-1 px-4 py-2.5 bg-[#4F90C0] text-white rounded-xl text-sm font-semibold hover:opacity-90 shadow-md shadow-blue-200 transition-all cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </div>
          )}

          {/* Delete Modal */}
          {showDeleteModal && selectedRole && (
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 transform transition-all">
              <div className="flex flex-col items-center text-center gap-4">
                <div className="p-3 bg-red-50 text-red-600 rounded-full">
                  <AlertCircle className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-gray-900">
                    Delete Role?
                  </h3>
                  <p className="text-sm text-gray-500 mt-1">
                    Are you sure you want to delete the role{" "}
                    <span className="font-bold text-gray-700">
                      "{selectedRole.name}"
                    </span>
                    ?
                  </p>
                  {(selectedRole as any)._count?.users > 0 && (
                    <p className="text-sm text-amber-600 mt-2 bg-amber-50 px-3 py-2 rounded-lg">
                      ⚠️ This role has{" "}
                      <span className="font-bold">
                        {(selectedRole as any)._count.users}
                      </span>{" "}
                      user(s) assigned. You must reassign them before deleting.
                    </p>
                  )}
                </div>
                <div className="flex w-full gap-3 mt-4">
                  <button
                    onClick={() => setShowDeleteModal(false)}
                    className="flex-1 px-4 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-semibold hover:bg-gray-100 transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleDeleteRole}
                    className="flex-1 px-4 py-2.5 bg-[#4F90C0] text-white rounded-xl text-sm font-semibold hover:opacity-90 shadow-md shadow-blue-200 transition-all cursor-pointer"
                  >
                    Delete Role
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Toast Notification */}
      {showToast && (
        <Toast
          message={toastMessage}
          type={toastType}
          isVisible={showToast}
          onClose={() => setShowToast(false)}
        />
      )}
    </div>
  );
};

export default RolesDashboard;
