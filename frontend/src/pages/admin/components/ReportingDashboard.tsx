import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Download,
  Search,
  FileText,
  MessageSquare,
  Phone,
  Clock,
  X,
  Check,
} from "lucide-react";
import { apiService } from "../../../services/api";
import * as XLSX from "xlsx";
import { exportTableToPDF } from "../../../utils/pdfExport";
import { generateAllCharts } from "../../../utils/chartGenerator";
import Toast from "../../../components/Toast";
import { useTableSort } from "../../../hooks/useTableSort";
import { formatRoom } from "../../../utils/formatRoom";
import { UniversalDropdown } from "../../../components/UniversalDropdown";
import { useAuth } from "../../auth/hooks/useAuth";
import type { CallEvent } from "../../../types";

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
    roleRef?: {
      name: string;
      code: string;
    } | null;
  };
}

interface AuditLog {
  id: string;
  callEventId: string;
  previousRemark: string | null;
  updatedRemark: string;
  updatedAt: string;
  updatedByUser: {
    id: string;
    name: string;
    email: string;
  };
  callEvent?: {
    id: string;
    timestamp: string;
    port?: {
      device?: {
        room?: { roomNumber: string; displayName?: string };
        station?: { name: string };
      };
    };
  };
}

type ReportingTab = "activity" | "audit" | "calls";

// Interface for enriched call logs with wait time
interface CallLogEntry extends CallEvent {
  waitTimeDisplay?: string;
  shiftInchargeName?: string;
}

const ReportingDashboard: React.FC = () => {
  const { user } = useAuth();
  const isHN = user?.role === "HN" || user?.role === "SNI" || user?.role === "HON";
  const isSNI = user?.role === "SNI";
  // Only ADMIN sees activity & audit tabs; HN, SNI, HON only see Call Logs
  const [activeTab, setActiveTab] = useState<ReportingTab>(isHN ? "calls" : "activity");
  const [loginLogs, setLoginLogs] = useState<LoginLog[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [callEvents, setCallEvents] = useState<CallEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [timePeriod, setTimePeriod] = useState<"24h" | "7d" | "30d" | "custom">("24h");
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  // Call Logs specific filters
  const [selectedRooms, setSelectedRooms] = useState<string[]>([]);
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [selectedShift, setSelectedShift] = useState<string>("all");
  const [selectedIncharge, setSelectedIncharge] = useState<string>("all");
  const [selectedResponseTime, setSelectedResponseTime] = useState<string>("all");
  const [roomOptions, setRoomOptions] = useState<Array<{ id: string; displayName: string }>>([]);
  const [inchargeOptions, setInchargeOptions] = useState<Array<{ id: string; displayName: string }>>([]);

  // Column selection modal state
  const CALL_LOG_COLUMNS = [
    { key: "room", label: "Room" },
    { key: "type", label: "Room Type" },
    { key: "station", label: "Ward/Station" },
    { key: "shift", label: "Shift" },
    { key: "incharge", label: "Shift Incharge" },
    { key: "timestamp", label: "Time Logged" },
    { key: "status", label: "Status" },
    { key: "responseTime", label: "Response Time" },
    { key: "remarks", label: "Remarks" },
  ];
  const [showColumnModal, setShowColumnModal] = useState(false);
  const [pendingExportType, setPendingExportType] = useState<"excel" | "pdf" | null>(null);
  const [selectedColumns, setSelectedColumns] = useState<string[]>(CALL_LOG_COLUMNS.map((c) => c.key));

  // Format helpers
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

  const formatTimestamp = (timestamp: string): string => {
    const date = new Date(timestamp);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    const hour12 = date.getHours() % 12 || 12;
    const minutes = String(date.getMinutes()).padStart(2, "0");
    const seconds = String(date.getSeconds()).padStart(2, "0");
    const ampm = date.getHours() >= 12 ? "PM" : "AM";
    return `${month}/${day}/${year}, ${hour12}:${minutes}:${seconds} ${ampm}`;
  };

  const formatDuration = (seconds: number | null): string => {
    if (!seconds) return "N/A";
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hours > 0) return `${hours}h ${minutes}m ${secs}s`;
    if (minutes > 0) return `${minutes}m ${secs}s`;
    return `${secs}s`;
  };

  const formatResponseTime = (call: CallEvent): string => {
    if (call.responseTimeSeconds !== null && call.responseTimeSeconds !== undefined) {
      return `${Math.floor(call.responseTimeSeconds / 60)}m ${call.responseTimeSeconds % 60}s`;
    }
    return "-";
  };

  const getLocationLabel = (call: CallEvent): string => {
    const portNumber =
      call.port?.portNumber ||
      (call as any).portNumber ||
      (typeof call.port?.portId === "string"
        ? call.port.portId.match(/(?:^|-)U(\d+)(?:-|$)/)?.[1]
        : undefined);

    if (call.room?.roomNumber && portNumber) {
      return `${formatRoom(call.room.roomNumber)} - U${portNumber}`;
    }
    if (call.deviceId && portNumber) {
      return `${call.deviceId} - U${portNumber}`;
    }
    return call.port?.portId || (call as any).portId || call.deviceId || "N/A";
  };

  const getRoomTypeDisplay = (call: CallEvent): string => {
    return typeof (call.room?.roomType as any) === "object"
      ? (call.room?.roomType as any)?.name || (call.room?.roomType as any)?.code || "N/A"
      : call.room?.roomType || "N/A";
  };

  const getShiftInchargeName = (call: CallEvent): string => {
    return (call as any).loggedByUser?.name || call.assignedNurseName || "";
  };

  // Update dates when time period changes
  useEffect(() => {
    if (timePeriod !== "custom") {
      const now = new Date();
      const end = new Date(now);
      end.setHours(23, 59, 59, 999);

      let start = new Date(now);
      switch (timePeriod) {
        case "24h":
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

  const fetchLoginLogs = useCallback(async () => {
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
  }, [startDate, endDate]);

  const fetchAuditLogs = useCallback(async () => {
    try {
      setLoading(true);
      const response = await apiService.getAllAuditLogs({
        startDate,
        endDate,
      });
      setAuditLogs(response.auditLogs || []);
    } catch (error) {
      console.error("Error fetching audit logs:", error);
      showToastNotification("Failed to fetch audit logs", "error");
      setAuditLogs([]);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

  const fetchCallEvents = useCallback(async () => {
    try {
      setLoading(true);
      const params: any = {
        startDate,
        endDate,
        eventType: "CALL",
        status: "all",
      };
      if (selectedRooms.length > 0) {
        params.roomId = selectedRooms.join(",");
      }
      if (selectedShift !== "all") {
        params.shift = selectedShift;
      }
      if (selectedIncharge !== "all") {
        params.loggedByUserId = selectedIncharge;
      }
      if (selectedResponseTime !== "all") {
        params.responseTimeFilter = selectedResponseTime;
      }

      const response = await apiService.getEvents(params);
      setCallEvents(response.events || []);
    } catch (error) {
      console.error("Error fetching call events:", error);
      showToastNotification("Failed to fetch call events", "error");
      setCallEvents([]);
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, selectedRooms, selectedShift, selectedIncharge, selectedResponseTime]);

  useEffect(() => {
    if (activeTab === "activity") {
      fetchLoginLogs();
    } else if (activeTab === "audit") {
      fetchAuditLogs();
    } else {
      fetchCallEvents();
    }
  }, [startDate, endDate, activeTab, fetchLoginLogs, fetchAuditLogs, fetchCallEvents]);

  // Fetch rooms and incharges for Call Logs filters
  useEffect(() => {
    const fetchFilterData = async () => {
      try {
        const [roomsRes, usersRes] = await Promise.all([
          apiService.getRooms(),
          apiService.getUsers({ role: "SNI" }),
        ]);
        const rooms = roomsRes.rooms || [];
        setRoomOptions(
          rooms.map((r: any) => ({
            id: r.id,
            displayName: `Room ${formatRoom(r.roomNumber)}`,
          }))
        );
        setInchargeOptions(
          (usersRes.users || []).map((u: any) => ({
            id: u.id,
            displayName: u.name,
          }))
        );
      } catch (error) {
        console.error("Error fetching filter data:", error);
      }
    };
    if (activeTab === "calls") {
      fetchFilterData();
    }
  }, [activeTab]);

  const showToastNotification = (message: string, type: "success" | "error" = "success") => {
    setToastMessage(message);
    setToastType(type);
    setShowToast(true);
  };

  // Deduplicate login logs: keep only the most recent session per user
  const dedupedLogs = useMemo(() => {
    const byUser = new Map<string, LoginLog>();
    for (const log of loginLogs) {
      const uid = log.userId;
      const existing = byUser.get(uid);
      if (!existing || new Date(log.loginAt) > new Date(existing.loginAt)) {
        byUser.set(uid, log);
      }
    }
    return Array.from(byUser.values());
  }, [loginLogs]);

  const filteredLogs = dedupedLogs.filter(
    (log) =>
      log.user.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.user.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.user.role.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (log.ipAddress && log.ipAddress.toLowerCase().includes(searchQuery.toLowerCase())),
  );

  const filteredAuditLogs = auditLogs.filter(
    (log) =>
      log.updatedByUser.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.updatedByUser.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (log.updatedRemark || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (log.previousRemark || "").toLowerCase().includes(searchQuery.toLowerCase()),
  );

  // Login log sorting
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

  const { sortedData: sortedLoginLogs, handleSort: handleLoginSort, getSortIcon: getLoginSortIcon, getSortClass: getLoginSortClass } =
    useTableSort<SortableLog>(sortableLogs);

  // Audit log sorting
  type SortableAuditLog = AuditLog & {
  updaterName: string;
  updaterEmail: string;
  updatedRemarkText: string;
  previousRemarkText: string;
  escalationReason: string;
  escalationInCharge: string;
};

  const sortableAuditLogs: SortableAuditLog[] = filteredAuditLogs.map((log) => ({
    ...log,
    updaterName: log.updatedByUser.name,
    updaterEmail: log.updatedByUser.email,
    updatedRemarkText: log.updatedRemark || "N/A",
    previousRemarkText: log.previousRemark || "N/A",
    callEventStationName: (log.callEvent as any)?.station?.name || "N/A",
    escalationReason: (log as any).escalation?.reason || "N/A",
    escalationInCharge: (log as any).escalation?.inCharge || "N/A",
  }));

  const { sortedData: sortedAuditLogs, handleSort: handleAuditSort, getSortIcon: getAuditSortIcon, getSortClass: getAuditSortClass } =
    useTableSort<SortableAuditLog>(sortableAuditLogs);

  // Build enriched call logs with display fields
  const dedupedCallEvents = useMemo(() => {
    const map = new Map<string, CallEvent>();
    callEvents.forEach((c) => {
      if (!map.has(c.id) || new Date(c.timestamp) > new Date(map.get(c.id)!.timestamp)) {
        map.set(c.id, c);
      }
    });
    return Array.from(map.values());
  }, [callEvents]);

  const enrichedCallLogs: CallLogEntry[] = useMemo(() => {
    return dedupedCallEvents.map((call) => ({
      ...call,
      shiftInchargeName: getShiftInchargeName(call),
      waitTimeDisplay: formatResponseTime(call),
    }));
  }, [dedupedCallEvents]);

  // Apply local search
  const filteredCallLogs = useMemo(() => {
    if (!searchQuery.trim()) return enrichedCallLogs;
    const q = searchQuery.toLowerCase();
    return enrichedCallLogs.filter((call) =>
      getLocationLabel(call).toLowerCase().includes(q) ||
      (call.room?.roomNumber || "").toLowerCase().includes(q) ||
      getRoomTypeDisplay(call).toLowerCase().includes(q) ||
      (call.station?.name || "").toLowerCase().includes(q) ||
      (call.shiftInchargeName || "").toLowerCase().includes(q) ||
      (call.status || "").toLowerCase().includes(q) ||
      (call.remarks || "").toLowerCase().includes(q)
    );
  }, [enrichedCallLogs, searchQuery]);

  // Status filter
  const filteredByStatus = useMemo(() => {
    if (selectedStatus === "all") return filteredCallLogs;
    return filteredCallLogs.filter((call) => call.status === selectedStatus);
  }, [filteredCallLogs, selectedStatus]);

  // Sorting for call logs
  const { sortedData: sortedCallLogs, handleSort: handleCallSort, getSortIcon: getCallSortIcon } =
    useTableSort<CallLogEntry>(filteredByStatus, { key: "timestamp", direction: "desc" }, "call-logs-table");

  const handleExportExcel = () => {
    if (activeTab === "calls") {
      // Show column selection modal first
      setPendingExportType("excel");
      setShowColumnModal(true);
      return;
    }
    if (activeTab === "activity") {
      const dataToExport = filteredLogs.map((log) => ({
        User: log.user.name,
        Email: log.user.email,
        Role: log.user.roleRef?.name || log.user.role.replace(/_/g, " "),
        "Login Time": formatDateTime(log.loginAt),
        "Logout Time": formatDateTime(log.logoutAt),
        "Session Duration": formatDuration(log.sessionDuration),
        "IP Address": log.ipAddress || "N/A",
      }));

      const worksheet = XLSX.utils.json_to_sheet(dataToExport);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Login Logs");
      XLSX.writeFile(workbook, `user_login_logs_${new Date().toISOString().split("T")[0]}.xlsx`);
    } else if (activeTab === "audit") {
      const dataToExport = filteredAuditLogs.map((log) => ({
        "Updated By": log.updatedByUser.name,
        Email: log.updatedByUser.email,
        "Previous Remark": log.previousRemark || "(none)",
        "Updated Remark": log.updatedRemark,
        Location: log.callEvent?.port?.device?.room
          ? `${log.callEvent.port.device.room.roomNumber || "N/A"}`
          : "N/A",
        Ward: (log.callEvent as any)?.station?.name || "N/A",
        "Escalation Reason": log.escalationReason,
        "Escalation In‑Charge": log.escalationInCharge,
        "Updated At": formatDateTime(log.updatedAt),
      }));

      const worksheet = XLSX.utils.json_to_sheet(dataToExport);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Remarks Audit Logs");
      XLSX.writeFile(workbook, `remarks_audit_logs_${new Date().toISOString().split("T")[0]}.xlsx`);
    }
    showToastNotification("Excel exported successfully", "success");
  };

  const handleExportPDF = async () => {
    if (activeTab === "calls") {
      // Show column selection modal first
      setPendingExportType("pdf");
      setShowColumnModal(true);
      return;
    }
    if (activeTab === "activity") {
      const headers = ["User", "Email", "Role", "Login Time", "Logout Time", "Duration", "IP Address"];
      const data = sortedLoginLogs.map((log) => [
        log.user.name,
        log.user.email,
        log.user.roleRef?.name || log.user.role.replace(/_/g, " "),
        formatDateTime(log.loginAt),
        formatDateTime(log.logoutAt),
        formatDuration(log.sessionDuration),
        log.ipAddress || "N/A",
      ]);
      await exportTableToPDF("User Login/Logout Report", "User Activity Logs", headers, data, "Login Logs");
    } else if (activeTab === "audit") {
      const headers = ["Updated By", "Previous Remark", "Updated Remark", "Ward", "Escalation Reason", "Escalation In‑Charge", "Updated At"];
      const data = sortedAuditLogs.map((log) => [
        log.updatedByUser.name,
        log.previousRemark || "(none)",
        log.updatedRemark,
        (log.callEvent as any)?.station?.name || "N/A",
        log.escalationReason,
        log.escalationInCharge,
        formatDateTime(log.updatedAt),
      ]);
      await exportTableToPDF("Remarks Audit Report", "Remarks Change History", headers, data, "Remarks Audit Logs");
    }
    showToastNotification("PDF exported successfully", "success");
  };

  // Perform the actual export after column selection is confirmed
  const doExportWithColumns = async (cols: string[]) => {
    const colValueMap: Record<string, (call: CallLogEntry) => string> = {
      room: (c) => (c.room?.roomNumber ? formatRoom(c.room.roomNumber) : "N/A"),
      type: (c) => getRoomTypeDisplay(c),
      station: (c) => c.station?.name || "N/A",
      shift: (c) => c.shift || "N/A",
      incharge: (c) => getShiftInchargeName(c) || "N/A",
      timestamp: (c) => formatTimestamp(c.timestamp),
      status: (c) => c.status === "PENDING" || c.status === "IN_PROGRESS" ? "In Progress" : "Resolved",
      responseTime: (c) => formatResponseTime(c),
      remarks: (c) => c.remarks || "N/A",
    };
    const colLabelMap: Record<string, string> = {
      room: "Room",
      type: "Room Type",
      station: "Ward/Station",
      shift: "Shift",
      incharge: "Shift Incharge",
      timestamp: "Time Logged",
      status: "Status",
      responseTime: "Response Time",
      remarks: "Remarks",
    };
    if (pendingExportType === "excel") {
      const dataToExport = sortedCallLogs.map((call) => {
        const row: Record<string, string> = {};
        cols.forEach((col) => {
          row[colLabelMap[col]] = colValueMap[col]?.(call) ?? "";
        });
        return row;
      });
      const worksheet = XLSX.utils.json_to_sheet(dataToExport);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Call Logs");
      XLSX.writeFile(workbook, `call_logs_${new Date().toISOString().split("T")[0]}.xlsx`);
      showToastNotification("Excel exported successfully", "success");
    } else if (pendingExportType === "pdf") {
      const headers = cols.map((c) => colLabelMap[c]);
      const data = sortedCallLogs.map((call) => cols.map((col) => colValueMap[col]?.(call) ?? ""));
      try {
        const charts = await generateAllCharts(sortedCallLogs);
        await exportTableToPDF("Call Logs Report", "All Nurse Call Records", headers, data, "Call Logs", charts);
        showToastNotification("PDF exported successfully", "success");
      } catch (err) {
        console.error("PDF export error:", err);
        showToastNotification("PDF export failed", "error");
      }
    }
    setShowColumnModal(false);
    setPendingExportType(null);
  };

  const clearFilters = () => {
    setStartDate("");
    setEndDate("");
    setSearchQuery("");
    setTimePeriod("24h");
    setSelectedRooms([]);
    setSelectedStatus("all");
    setSelectedShift("all");
    setSelectedIncharge("all");
    setSelectedResponseTime("all");
  };

  const handleTimePeriodChange = (period: "24h" | "7d" | "30d" | "custom") => {
    setTimePeriod(period);
  };

  const handleDateChange = (type: "start" | "end", value: string) => {
    if (type === "start") setStartDate(value);
    else setEndDate(value);
    if (timePeriod !== "custom") setTimePeriod("custom");
  };

  // Regenerate call events when filters change
  useEffect(() => {
    if (activeTab === "calls" && startDate && endDate) {
      fetchCallEvents();
    }
  }, [activeTab, startDate, endDate, fetchCallEvents]);

  const renderCallLogsTab = () => (
    <>
      {/* Filters specific to Call Logs */}
      <div className={`grid gap-2 mb-4 p-5 ${isSNI ? "grid-cols-2 sm:grid-cols-2 xl:grid-cols-4" : "grid-cols-2 sm:grid-cols-2 xl:grid-cols-6"}`}>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Shift</label>
          <select
            value={selectedShift}
            onChange={(e) => setSelectedShift(e.target.value)}
            className="w-full"
          >
            <option value="all">All Shifts</option>
            <option value="MORNING">Morning</option>
            <option value="EVENING">Evening</option>
            <option value="NIGHT">Night</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="w-full"
          >
            <option value="all">All Status</option>
            <option value="PENDING">Pending</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Response Time</label>
          <select
            value={selectedResponseTime}
            onChange={(e) => setSelectedResponseTime(e.target.value)}
            className="w-full"
          >
            <option value="all">All Responses</option>
            <option value="less3">Less than 3 mins</option>
            <option value="3to5">3-5 mins</option>
            <option value="5to10">5-10 mins</option>
            <option value="more10">More than 10 mins</option>
          </select>
        </div>
        {!isSNI && (
          <>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Shift Incharge</label>
              <select
                value={selectedIncharge}
                onChange={(e) => setSelectedIncharge(e.target.value)}
                className="w-full"
              >
                <option value="all">All Incharges</option>
                {inchargeOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>{opt.displayName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Room</label>
              <UniversalDropdown
                label="Room"
                items={roomOptions}
                selected={selectedRooms}
                onChange={setSelectedRooms}
              />
            </div>
          </>
        )}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1 opacity-0 pointer-events-none">Clear</label>
          <button
            onClick={() => {
              setSelectedRooms([]);
              setSelectedStatus("all");
              setSelectedShift("all");
              if (!isSNI) setSelectedIncharge("all");
              setSelectedResponseTime("all");
            }}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer"
          >
            Clear Filters
          </button>
        </div>
      </div>

      {loading ? (
        <div className="p-12 text-center">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">Loading call logs...</p>
        </div>
      ) : sortedCallLogs.length === 0 ? (
        <div className="p-12 text-center text-gray-500">No call logs found matching your criteria.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="ncs-table min-w-[1400px]">
            <thead>
              <tr>
                {[
                  { key: "room.roomNumber", label: "Room" },
                  { key: "room.roomType", label: "Type" },
                  { key: "station.name", label: "Station" },
                  { key: "shift", label: "Shift" },
                  { key: "shiftInchargeName", label: "Shift Incharge" },
                  { key: "timestamp", label: "Time Logged" },
                  { key: "status", label: "Status" },
                  { key: "responseTimeSeconds", label: "Wait/Response Time" },
                  { key: "remarks", label: "Remarks" },
                ].map((col) => (
                  <th
                    key={col.key}
                    onClick={() => handleCallSort(col.key)}
                    className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer select-none hover:text-gray-700"
                  >
                    <div className="flex items-center gap-1">
                      {col.label}
                      {getCallSortIcon(col.key) && (
                        <span className="text-gray-400">{getCallSortIcon(col.key)}</span>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {sortedCallLogs.map((call) => (
                <tr key={call.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-700">
                    {call.room?.roomNumber ? formatRoom(call.room.roomNumber) : "N/A"}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                    {getRoomTypeDisplay(call)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-50 text-slate-600 border border-slate-200/50">
                      {call.station?.name || "N/A"}
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                      call.shift === "MORNING" ? "bg-green-50 text-green-700" :
                      call.shift === "EVENING" ? "bg-orange-50 text-orange-700" :
                      "bg-purple-50 text-purple-700"
                    }`}>
                      {call.shift === "MORNING" ? "Morning" : call.shift === "EVENING" ? "Evening" : "Night"}
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600">
                    {getShiftInchargeName(call) || "N/A"}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-400">
                    {formatTimestamp(call.timestamp)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                      call.status === "PENDING"
                        ? "bg-amber-50 text-amber-800 border-amber-100"
                        : call.status === "IN_PROGRESS"
                          ? "bg-blue-50 text-blue-800 border-blue-100"
                          : "bg-emerald-50 text-emerald-800 border-emerald-100"
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        call.status === "PENDING"
                          ? "bg-amber-500 animate-pulse"
                          : call.status === "IN_PROGRESS"
                            ? "bg-blue-500 animate-pulse"
                            : "bg-emerald-500"
                      }`} />
                      {call.status === "PENDING"
                        ? "In Progress"
                        : call.status === "IN_PROGRESS"
                          ? "In Progress"
                          : "Resolved"}
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-100 shadow-3xs">
                      <Clock className="w-3.5 h-3.5" />
                      {formatResponseTime(call)}
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-600 max-w-[200px] truncate">
                    {call.remarks || "N/A"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );

  return (
    <div className="ncs-page space-y-5">
      <div className="ncs-panel">
        <div className="ncs-panel-header">
          {/* Tab selector */}
          <div className="flex gap-1 bg-slate-100 rounded-lg p-1 mb-4 w-fit">
            {!isHN && (
              <button
                onClick={() => setActiveTab("activity")}
                className={`px-4 py-2 text-sm font-semibold rounded-md transition-all cursor-pointer ${
                  activeTab === "activity"
                    ? "bg-white shadow text-slate-900"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                Staff Activity
              </button>
            )}
            {!isHN && (
              <button
                onClick={() => setActiveTab("audit")}
                className={`px-4 py-2 text-sm font-semibold rounded-md transition-all cursor-pointer ${
                  activeTab === "audit"
                    ? "bg-white shadow text-slate-900"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                <MessageSquare className="w-4 h-4 inline mr-1.5" />
                Remarks Audit
              </button>
            )}
            <button
              onClick={() => setActiveTab("calls")}
              className={`px-4 py-2 text-sm font-semibold rounded-md transition-all cursor-pointer ${
                activeTab === "calls"
                  ? "bg-white shadow text-slate-900"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <Phone className="w-4 h-4 inline mr-1.5" />
              Call Logs
            </button>
          </div>

          <div className="flex flex-col lg:flex-row justify-between items-start gap-4 mb-5">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 mb-1">
                {activeTab === "activity"
                  ? "Staff Activity Report"
                  : activeTab === "audit"
                    ? "Remarks Audit History"
                    : "Call Logs Report"}
              </h2>
              <p className="text-sm text-slate-500">
                {activeTab === "activity"
                  ? "Track staff login and logout activities. Each row represents a separate login session."
                  : activeTab === "audit"
                    ? "Track all remarks changes and updates"
                    : "View and export complete nurse call records with all fields"}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={handleExportExcel} className="ncs-btn ncs-btn-primary">
                <Download className="w-4 h-4" />
                Export Excel
              </button>
              <button onClick={handleExportPDF} className="ncs-btn ncs-btn-primary">
                <FileText className="w-4 h-4" />
                Export PDF
              </button>
            </div>
          </div>

          {/* Time Period and Date Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Time Period</label>
              <select
                value={timePeriod}
                onChange={(e) => handleTimePeriodChange(e.target.value as "24h" | "7d" | "30d" | "custom")}
                className="w-full"
              >
                <option value="24h">Last 24 hrs</option>
                <option value="7d">Last 7d</option>
                <option value="30d">Last 30d</option>
                <option value="custom">Custom Range</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => handleDateChange("start", e.target.value)}
                className="ncs-input"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">End Date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => handleDateChange("end", e.target.value)}
                className="ncs-input"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1 opacity-0 pointer-events-none">Clear</label>
              <button onClick={clearFilters} className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors cursor-pointer">
                Clear Filters
              </button>
            </div>
          </div>

          {/* Tab-specific filters and content */}
          {activeTab !== "calls" && (
            <div className="relative group">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-blue-500 transition-colors duration-200 pointer-events-none" />
              <input
                type="text"
                placeholder={
                  activeTab === "activity"
                    ? "Search by name, email, role, or IP address..."
                    : "Search by user, remark content..."
                }
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-12 rounded-2xl border border-slate-200 bg-white/90 pl-12 pr-4 text-sm text-slate-700 placeholder:text-slate-400 shadow-sm transition-all duration-200 outline-none hover:border-slate-300 focus:border-blue-500 focus:ring-4 focus:ring-blue-100 focus:shadow-md"
              />
            </div>
          )}
        </div>

        {activeTab === "calls" ? (
          renderCallLogsTab()
        ) : loading ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-gray-600">Loading data...</p>
          </div>
        ) : activeTab === "activity" ? (
          /* Login Logs Table */
          <div className="overflow-x-auto">
            <table className="ncs-table">
              <thead>
                <tr>
                  {[
                    { key: "userName", label: "User" },
                    { key: "userEmail", label: "Email" },
                    { key: "userRole", label: "Role" },
                    { key: "loginAt", label: "Login Time" },
                    { key: "logoutAt", label: "Logout Time" },
                    { key: "sessionDuration", label: "Duration" },
                  ].map((col) => (
                    <th
                      key={col.key}
                      onClick={() => handleLoginSort(col.key)}
                      className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getLoginSortClass(col.key)}`}
                    >
                      <div className="flex items-center gap-1">
                        {col.label}
                        {getLoginSortIcon(col.key) && (
                          <span className="text-gray-400">{getLoginSortIcon(col.key)}</span>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {sortedLoginLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{log.user.name}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{log.user.email}</td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                        log.user.role === "ADMIN" ? "bg-red-100 text-red-800"
                          : log.user.role === "HON" || log.user.role === "HN" ? "bg-blue-100 text-blue-800"
                            : "bg-green-100 text-green-800"
                      }`}>
                        {log.user.roleRef?.name || log.user.role.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{formatDateTime(log.loginAt)}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{formatDateTime(log.logoutAt)}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{formatDuration(log.sessionDuration)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {sortedLoginLogs.length === 0 && (
              <div className="p-12 text-center text-gray-500">No login logs found matching your search.</div>
            )}
          </div>
        ) : (
          /* Audit Logs Table */
          <div className="overflow-x-auto">
            <table className="ncs-table">
              <thead>
                <tr>
                  {[
                    { key: "updaterName", label: "Updated By" },
                    { key: "previousRemarkText", label: "Previous Remark" },
                    { key: "updatedRemarkText", label: "Updated Remark" },
                    { key: "callEventStationName", label: "Ward" },
                    { key: "escalationReason", label: "Escalation Reason" },
                    { key: "escalationInCharge", label: "Escalation In‑Charge" },
                    { key: "updatedAt", label: "Date & Time" },
                  ].map((col) => (
                    <th
                      key={col.key}
                      onClick={() => handleAuditSort(col.key)}
                      className={`px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getAuditSortClass(col.key)}`}
                    >
                      <div className="flex items-center gap-1">
                        {col.label}
                        {getAuditSortIcon(col.key) && (
                          <span className="text-gray-400">{getAuditSortIcon(col.key)}</span>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {sortedAuditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {log.updatedByUser.name}
                      <div className="text-xs text-gray-400">{log.updatedByUser.email}</div>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-500 max-w-[200px]">
                      <span className="line-through text-gray-400">
                        {log.previousRemark || "(none)"}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-700 font-medium max-w-[200px]">
                      {log.updatedRemark}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {(log.callEvent as any)?.station?.name || "N/A"}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {log.escalationReason}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {log.escalationInCharge}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {formatDateTime(log.updatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {sortedAuditLogs.length === 0 && (
              <div className="p-12 text-center text-gray-500">No audit logs found matching your search.</div>
            )}
          </div>
        )}
      </div>

      {/* Column Selection Modal for Exports */}
      {showColumnModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-full bg-blue-100 text-blue-600">
                  <Download className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    Select Columns to Export
                  </h3>
                  <p className="text-sm text-slate-500">
                    {pendingExportType === "excel" ? "Excel" : "PDF"} — Call Logs
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowColumnModal(false);
                  setPendingExportType(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-medium text-slate-700">
                  {selectedColumns.length} of {CALL_LOG_COLUMNS.length} selected
                </span>
                <button
                  onClick={() => {
                    if (selectedColumns.length === CALL_LOG_COLUMNS.length) {
                      setSelectedColumns([]);
                    } else {
                      setSelectedColumns(CALL_LOG_COLUMNS.map((c) => c.key));
                    }
                  }}
                  className="text-sm text-blue-600 hover:text-blue-800 font-medium cursor-pointer"
                >
                  {selectedColumns.length === CALL_LOG_COLUMNS.length
                    ? "Deselect All"
                    : "Select All"}
                </button>
              </div>

              <div className="space-y-2">
                {CALL_LOG_COLUMNS.map((col) => (
                  <label
                    key={col.key}
                    className="flex items-center gap-3 p-3 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <div
                      className={`w-5 h-5 rounded flex items-center justify-center border transition-colors ${
                        selectedColumns.includes(col.key)
                          ? "bg-blue-600 border-blue-600 text-white"
                          : "border-slate-300 bg-white"
                      }`}
                    >
                      {selectedColumns.includes(col.key) && (
                        <Check className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <input
                      type="checkbox"
                      checked={selectedColumns.includes(col.key)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedColumns((prev) => [...prev, col.key]);
                        } else {
                          setSelectedColumns((prev) =>
                            prev.filter((k) => k !== col.key)
                          );
                        }
                      }}
                      className="sr-only"
                    />
                    <span className="text-sm font-medium text-slate-700">
                      {col.label}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2">
              <button
                onClick={() => {
                  setShowColumnModal(false);
                  setPendingExportType(null);
                }}
                className="px-4 py-2 text-sm font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (selectedColumns.length === 0) return;
                  doExportWithColumns(selectedColumns);
                  setShowColumnModal(false);
                  setPendingExportType(null);
                }}
                disabled={selectedColumns.length === 0}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#0D5A96] rounded-lg hover:bg-[#0A4A7A] active:bg-[#083A6A] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                Export {pendingExportType === "excel" ? "Excel" : "PDF"}
              </button>
            </div>
          </div>
        </div>
      )}

      <Toast message={toastMessage} type={toastType} isVisible={showToast} onClose={() => setShowToast(false)} />
    </div>
  );
};

export default ReportingDashboard;