import React, { useState, useEffect } from "react";
import {
  Download,
  Search,
  FileText,
  Calendar,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { apiService } from "../../../services/api";
import * as XLSX from "xlsx";
import { exportTableToPDF } from "../../../utils/pdfExport";
import Toast from "../../../components/Toast";
import { useTableSort } from "../../../hooks/useTableSort";

interface LoginLog {
  id: string;
  userId: string;
  loginAt: string;
  logoutAt: string | null;
  sessionDuration: number | null;
  ipAddress: string | null;
  userAgent: string | null;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
}

const ReportingDashboard: React.FC = () => {
  const [loginLogs, setLoginLogs] = useState<LoginLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [timePeriod, setTimePeriod] = useState<"24h" | "7d" | "30d" | "custom">(
    "24h"
  );
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  // Update dates when time period changes
  useEffect(() => {
    if (timePeriod !== "custom") {
      const now = new Date();
      const end = new Date(now);
      end.setHours(23, 59, 59, 999); // End of today

      let start = new Date(now);

      switch (timePeriod) {
        case "24h":
          // Subtract 24 hours in milliseconds
          start = new Date(now.getTime() - 24 * 60 * 60 * 1000);
          break;
        case "7d":
          start.setDate(now.getDate() - 7);
          start.setHours(0, 0, 0, 0);
          break;
        case "30d":
          start.setDate(now.getDate() - 30);
          start.setHours(0, 0, 0, 0);
          break;
      }

      setStartDate(start.toISOString().split("T")[0]);
      setEndDate(end.toISOString().split("T")[0]);
    }
  }, [timePeriod]);

  useEffect(() => {
    fetchLoginLogs();
  }, [startDate, endDate]);

  const fetchLoginLogs = async () => {
    try {
      setLoading(true);
      const params: any = {};
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      const response = await apiService.getLoginLogs(params);
      setLoginLogs(response.loginLogs || []);
    } catch (error) {
      console.error("Error fetching login logs:", error);
      showToastNotification("Failed to fetch login logs", "error");
      setLoginLogs([]);
    } finally {
      setLoading(false);
    }
  };

  const showToastNotification = (
    message: string,
    type: "success" | "error" = "success"
  ) => {
    setToastMessage(message);
    setToastType(type);
    setShowToast(true);
  };

  const formatDuration = (seconds: number | null): string => {
    if (!seconds) return "N/A";
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hours > 0) {
      return `${hours}h ${minutes}m ${secs}s`;
    } else if (minutes > 0) {
      return `${minutes}m ${secs}s`;
    } else {
      return `${secs}s`;
    }
  };

  const formatDateTime = (dateString: string | null): string => {
    if (!dateString) return "N/A";
    return new Date(dateString).toLocaleString("en-US", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  };

  const filteredLogs = loginLogs.filter(
    (log) =>
      log.user.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.user.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.user.role.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (log.ipAddress &&
        log.ipAddress.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  // Add sorting support - create a sortable data structure
  type SortableLog = LoginLog & {
    userName: string;
    userEmail: string;
    userRole: string;
  };

  const sortableLogs: SortableLog[] = filteredLogs.map((log) => ({
    ...log,
    userName: log.user.name,
    userEmail: log.user.email,
    userRole: log.user.role,
  }));

  const { sortedData, handleSort, sortConfig, getSortIcon, getSortClass } =
    useTableSort<SortableLog>(sortableLogs);

  const handleExportExcel = () => {
    const dataToExport = filteredLogs.map((log) => ({
      User: log.user.name,
      Email: log.user.email,
      Role: log.user.role.replace(/_/g, " "),
      "Login Time": formatDateTime(log.loginAt),
      "Logout Time": formatDateTime(log.logoutAt),
      "Session Duration": formatDuration(log.sessionDuration),
      "IP Address": log.ipAddress || "N/A",
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Login Logs");
    XLSX.writeFile(
      workbook,
      `user_login_logs_${new Date().toISOString().split("T")[0]}.xlsx`
    );
    showToastNotification("Excel exported successfully", "success");
  };

  const handleExportPDF = () => {
    const headers = [
      "User",
      "Email",
      "Role",
      "Login Time",
      "Logout Time",
      "Duration",
      "IP Address",
    ];
    const data = sortedData.map((log) => [
      log.user.name,
      log.user.email,
      log.user.role.replace(/_/g, " "),
      formatDateTime(log.loginAt),
      formatDateTime(log.logoutAt),
      formatDuration(log.sessionDuration),
      log.ipAddress || "N/A",
    ]);

    exportTableToPDF(
      "User Login/Logout Report",
      "User Activity Logs",
      headers,
      data,
      "Login Logs"
    );
    showToastNotification("PDF exported successfully", "success");
  };

  const clearFilters = () => {
    setStartDate("");
    setEndDate("");
    setSearchQuery("");
    setTimePeriod("24h");
  };

  const handleTimePeriodChange = (period: "24h" | "7d" | "30d" | "custom") => {
    setTimePeriod(period);
    if (period === "custom") {
      // Don't auto-update dates when custom is selected
      return;
    }
  };

  const handleDateChange = (type: "start" | "end", value: string) => {
    if (type === "start") {
      setStartDate(value);
    } else {
      setEndDate(value);
    }
    // If dates are manually changed, switch to custom mode
    if (timePeriod !== "custom") {
      setTimePeriod("custom");
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <div className="flex justify-between items-start mb-6">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">
                Staff Activity Report
              </h2>
              <p className="text-sm text-gray-600">
                Track staff login and logout activities
              </p>
            </div>
            <div className="flex gap-3">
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
                <FileText className="w-4 h-4" />
                Export PDF
              </button>
            </div>
          </div>

          {/* Time Period Dropdown and Date Filters */}
          <div className="flex justify-start items-end gap-4 mb-4 flex-wrap">
            <div className="w-[140px]">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Time Period
              </label>
              <select
                value={timePeriod}
                onChange={(e) =>
                  handleTimePeriodChange(
                    e.target.value as "24h" | "7d" | "30d" | "custom"
                  )
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] focus:border-transparent bg-white text-sm cursor-pointer hover:border-gray-400 transition-colors"
              >
                <option value="24h">Last 24 hrs</option>
                <option value="7d">Last 7d</option>
                <option value="30d">Last 30d</option>
                <option value="custom">Custom Range</option>
              </select>
            </div>
            <div className="w-[180px]">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Start Date
              </label>
              <div className="relative">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => handleDateChange("start", e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] focus:border-transparent cursor-pointer hover:border-gray-400 transition-colors"
                />
              </div>
            </div>
            <div className="w-[180px]">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                End Date
              </label>
              <div className="relative">
                <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => handleDateChange("end", e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] focus:border-transparent cursor-pointer hover:border-gray-400 transition-colors"
                />
              </div>
            </div>
            <div className="w-[140px]">
              <label className="block text-sm font-medium text-gray-700 mb-1 opacity-0 pointer-events-none">
                Clear Filters
              </label>
              <button
                onClick={clearFilters}
                className="w-full px-3 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer text-sm font-medium hover:border-gray-400"
              >
                Clear Filters
              </button>
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 pointer-events-none" />
            <input
              type="text"
              placeholder="Search by name, email, role, or IP address..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] focus:border-transparent cursor-text hover:border-gray-400 transition-colors"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-gray-600">Loading login logs...</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th
                    onClick={() => handleSort("userName")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass(
                      "userName"
                    )}`}
                  >
                    <div className="flex items-center gap-1">
                      User
                      {getSortIcon("userName") && (
                        <span className="text-gray-400">
                          {getSortIcon("userName")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("userEmail")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass(
                      "userEmail"
                    )}`}
                  >
                    <div className="flex items-center gap-1">
                      Email
                      {getSortIcon("userEmail") && (
                        <span className="text-gray-400">
                          {getSortIcon("userEmail")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("userRole")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass(
                      "userRole"
                    )}`}
                  >
                    <div className="flex items-center gap-1">
                      Role
                      {getSortIcon("userRole") && (
                        <span className="text-gray-400">
                          {getSortIcon("userRole")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("loginAt")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass(
                      "loginAt"
                    )}`}
                  >
                    <div className="flex items-center gap-1">
                      Login Time
                      {getSortIcon("loginAt") && (
                        <span className="text-gray-400">
                          {getSortIcon("loginAt")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("logoutAt")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass(
                      "logoutAt"
                    )}`}
                  >
                    <div className="flex items-center gap-1">
                      Logout Time
                      {getSortIcon("logoutAt") && (
                        <span className="text-gray-400">
                          {getSortIcon("logoutAt")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("sessionDuration")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass(
                      "sessionDuration"
                    )}`}
                  >
                    <div className="flex items-center gap-1">
                      Duration
                      {getSortIcon("sessionDuration") && (
                        <span className="text-gray-400">
                          {getSortIcon("sessionDuration")}
                        </span>
                      )}
                    </div>
                  </th>
                  <th
                    onClick={() => handleSort("ipAddress")}
                    className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getSortClass(
                      "ipAddress"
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
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {sortedData.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {log.user.name}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {log.user.email}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-1 text-xs font-medium rounded-full ${
                          log.user.role === "ADMIN"
                            ? "bg-red-100 text-red-800"
                            : log.user.role === "HOUSE_OF_NURSING" ||
                              log.user.role === "HOUSE_NURSING"
                            ? "bg-blue-100 text-blue-800"
                            : "bg-green-100 text-green-800"
                        }`}
                      >
                        {log.user.role.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatDateTime(log.loginAt)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatDateTime(log.logoutAt)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatDuration(log.sessionDuration)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {log.ipAddress || "N/A"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {sortedData.length === 0 && (
              <div className="p-12 text-center text-gray-500">
                No login logs found matching your search.
              </div>
            )}
          </div>
        )}
      </div>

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

export default ReportingDashboard;
