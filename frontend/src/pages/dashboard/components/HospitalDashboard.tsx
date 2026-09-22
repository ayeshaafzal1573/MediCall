import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
} from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Bell,
  Clock,
  BarChart3,
  Home,
  LogOut,
  Bed,
  Building2,
  Users,
  Cpu,
  DoorOpen,
  Layers,
  FileText,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  X,
  HeartPulse,
} from "lucide-react";
import OverviewDashboard from "./OverviewDashboard";
import CallsFrequencyDashboard from "./CallsFrequencyDashboard";
import CallsResponseTimeDashboard from "./CallsResponseTimeDashboard";
import LEDDashboard from "./LEDDashboard";
import BedsDashboard from "../../admin/components/BedsDashboard";
import RoomsDashboard from "../../admin/components/RoomsDashboard";
import StationsDashboard from "../../admin/components/StationsDashboard";
import FloorsDashboard from "../../admin/components/FloorsDashboard";
import ShiftTimingsConfigDashboard from "../../admin/components/ShiftTimingsConfigDashboard";
import ConnectionSettingsDashboard from "../../admin/components/ConnectionSettingsDashboard";
import StaffManagementDashboard from "../../admin/components/StaffManagementDashboard";
import DevicesDashboard from "../../admin/components/DevicesDashboard";
import ReportingDashboard from "../../admin/components/ReportingDashboard";
import { useAuth } from "../../auth/hooks/useAuth";
import { apiService } from "../../../services/api";
import { websocketService } from "../../../services/websocket";
import type { WebSocketMessage } from "../../../types";

type TabKey =
  | "overview"
  | "LED"
  | "frequency"
  | "response"
  | "beds"
  | "rooms"
  | "stations"
  | "floors"
  | "shift-timings"
  | "connection-settings"
  | "staff"
  | "devices"
  | "reporting";

interface NavItem {
  key: TabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const HospitalDashboard: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  // Initialize activeTab from URL to prevent flashing
  const getInitialTab = (): TabKey => {
    const path = location.pathname;
    const tabFromPath = path.split("/").pop() as TabKey;
    const validTabs: TabKey[] = [
      "overview",
      "LED",
      "frequency",
      "response",
      "beds",
      "rooms",
      "stations",
      "floors",
      "shift-timings",
      "connection-settings",
      "staff",
      "devices",
      "reporting",
    ];

    if (validTabs.includes(tabFromPath)) {
      return tabFromPath;
    }
    return "overview";
  };

  const [activeTab, setActiveTab] = useState<TabKey>(getInitialTab());
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showPendingRemarksModal, setShowPendingRemarksModal] = useState(false);
  const [pendingRemarksCalls, setPendingRemarksCalls] = useState<Array<{
    id: string;
    portId: string;
    portDisplayName: string | null;
    portDeviceId: string | null;
    deviceId: string | null;
    roomNumber: string | null;
    stationName: string | null;
    status: string;
    responseTimeSeconds: number | null;
    timestamp: string;
  }>>([]);
  const [remarkInputs, setRemarkInputs] = useState<Record<string, string>>({});
  const [selectedCallIds, setSelectedCallIds] = useState<Set<string>>(new Set());
  const [bulkRemark, setBulkRemark] = useState("");
  const [savingRemarks, setSavingRemarks] = useState<Record<string, boolean>>({});
  const [savingAll, setSavingAll] = useState(false);
  const [savingBulk, setSavingBulk] = useState(false);
  const [checkingPending, setCheckingPending] = useState(false);
  const totalPendingRemarks = useRef(0);
  const { user, logout } = useAuth();
  const sidebarRef = useRef<HTMLDivElement>(null);

  // Sync activeTab with URL on mount and location change (single effect, no conflicts)
  useEffect(() => {
    const path = location.pathname;
    const tabFromPath = path.split("/").pop() as TabKey;
    const validTabs: TabKey[] = [
      "overview",
      "LED",
      "frequency",
      "response",
      "beds",
      "rooms",
      "stations",
      "floors",
      "shift-timings",
      "connection-settings",
      "staff",
      "devices",
      "reporting",
    ];

    if (validTabs.includes(tabFromPath)) {
      setActiveTab(tabFromPath);
    } else if (path === "/dashboard" || path === "/dashboard/") {
      const defaultTab = "overview";
      setActiveTab(defaultTab);
      navigate(`/dashboard/${defaultTab}`, { replace: true });
    }
  }, [location.pathname, navigate]);

  // Toggle sidebar function
  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => !prev);
  }, []);

  // Keyboard shortcut for sidebar toggle (Ctrl+B or Cmd+B)
  useEffect(() => {
    const handleKeyPress = (event: KeyboardEvent): void => {
      // Check if input/textarea is focused to avoid conflicts
      const target = event.target as HTMLElement;
      if (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable
      ) {
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "b") {
        event.preventDefault();
        toggleSidebar();
      }
    };

    document.addEventListener("keydown", handleKeyPress);
    return () => {
      document.removeEventListener("keydown", handleKeyPress);
    };
  }, [toggleSidebar]);

  // WebSocket connection
  useEffect(() => {
    websocketService.connect();

    const handleConnected = (): void => {
      // Logic for connection if needed
    };

    const handleDisconnected = (): void => {
      // Logic for disconnection if needed
    };

    const handleMessage = (message: WebSocketMessage): void => {
      if (message.type === "MQTT_MESSAGE" && message.data) {
        // Process MQTT message and update real-time data
        if (message.topicInfo?.type === "event") {
          // Real-time event received - components will refresh on their own intervals
          // Could trigger a state update here if needed for immediate UI updates
        }
      }
    };

    const unsubscribeConnected = websocketService.on(
      "connected",
      handleConnected,
    );
    const unsubscribeDisconnected = websocketService.on(
      "disconnected",
      handleDisconnected,
    );
    const unsubscribeMessage = websocketService.on("message", handleMessage);

    return () => {
      unsubscribeConnected();
      unsubscribeDisconnected();
      unsubscribeMessage();
      websocketService.disconnect();
    };
  }, []);

  // Auto-dismiss modal when all remarks are saved
  useEffect(() => {
    if (showPendingRemarksModal && pendingRemarksCalls.length === 0) {
      setShowPendingRemarksModal(false);
    }
  }, [pendingRemarksCalls.length, showPendingRemarksModal]);

  const handleLogout = async (): Promise<void> => {
    if (user?.role === "SNI") {
      setCheckingPending(true);
      try {
        const result = await apiService.checkPendingRemarks();
        if (result.pendingCount > 0) {
          setPendingRemarksCalls(result.pendingCalls);
          totalPendingRemarks.current = result.pendingCalls.length;
          setRemarkInputs({});
          setBulkRemark("");
          setSavingRemarks({});
          setShowPendingRemarksModal(true);
          setCheckingPending(false);
          return;
        }
      } catch (err) {
        console.error("Error checking pending remarks:", err);
      }
      setCheckingPending(false);
    }
    logout();
  };

  const handleSaveAllRemarks = async () => {
    const entries = Object.entries(remarkInputs).filter(
      ([, val]) => val.trim(),
    );
    if (entries.length === 0) return;
    setSavingAll(true);
    try {
      const items = entries.map(([callId, remark]) => ({
        eventId: callId,
        remark: remark.trim(),
      }));
      await apiService.bulkUpdateRemarks(items);
      const savedIds = new Set(entries.map(([id]) => id));
      setPendingRemarksCalls((prev) => prev.filter((c) => !savedIds.has(c.id)));
    } catch (err) {
      console.error("Failed to bulk save remarks:", err);
    }
    setRemarkInputs({});
    setSavingAll(false);
  };

  // Regular navigation items (visible to all users)
  const regularNavItems: NavItem[] = [
    { key: "overview", label: "Overview", icon: Home },
    { key: "LED", label: "LED Dashboard", icon: Bell },
    { key: "frequency", label: "Calls Frequency", icon: BarChart3 },
    { key: "response", label: "Calls Response Time", icon: Clock },
    { key: "reporting", label: "Reporting", icon: FileText },
  ];

  // Admin navigation items
  const adminNavItems: NavItem[] = [
    { key: "devices", label: "Devices Management", icon: Cpu, adminOnly: true },
    { key: "beds", label: "Beds Management", icon: Bed, adminOnly: true },
    {
      key: "rooms",
      label: "Rooms Management",
      icon: DoorOpen,
      adminOnly: true,
    },
    {
      key: "stations",
      label: "Wards Management",
      icon: Building2,
      adminOnly: true,
    },
    {
      key: "floors",
      label: "Floors Management",
      icon: Layers,
      adminOnly: true,
    },
    { key: "staff", label: "Staff Management", icon: Users, adminOnly: true },
    {
      key: "shift-timings",
      label: "Shift Timings & LED Config",
      icon: Clock,
      adminOnly: true,
    },
    {
      key: "connection-settings",
      label: "Connection Settings",
      icon: Cpu,
      adminOnly: true,
    },
  ];

  // Combine nav items based on user role
  const isSearchable = (item: NavItem) =>
    ["overview", "LED", "frequency", "response"].includes(item.key);

  const navItems = useMemo(() => {
    if (!user) return regularNavItems;

    // Dynamic Role Logic
    const roleRef = user.roleRef;
    if (roleRef) {
      const isAdmin = roleRef.accessLevel >= 100;

      // Filter regular dashboards if restricted by shifts/stations
      const filteredRegular = regularNavItems.filter((item) => {
        if (roleRef.canAccessAllStations && roleRef.canAccessAllShifts)
          return true;
        return isSearchable(item);
      });

      if (isAdmin) return [...regularNavItems, ...adminNavItems];

      // High level managers (HON/HN level)
      if (roleRef.accessLevel >= 60) {
        return regularNavItems;
      }

      // SNI level or lower
      return filteredRegular;
    }

    // Fallback Legacy Logic
    if (user.role === "ADMIN") return [...regularNavItems, ...adminNavItems];
    if (user.role === "HON" || user.role === "HN") return regularNavItems;
    if (user.role === "SNI") return regularNavItems.filter(isSearchable);

    return regularNavItems;
  }, [user, regularNavItems, adminNavItems]);

  // Set default tab based on user role (only on initial load)
  const hasSetDefaultTab = useRef(false);
  useEffect(() => {
    if (!hasSetDefaultTab.current && user?.role) {
      if (user.role === "ADMIN" || (user.roleRef?.accessLevel ?? 0) >= 100) {
        setActiveTab("devices");
        navigate("/dashboard/devices");
      } else {
        setActiveTab("overview");
        navigate("/dashboard/overview");
      }
      hasSetDefaultTab.current = true;
    }
  }, [user?.role, user?.roleRef?.accessLevel, navigate]);

  // Get role-based initials
  const getRoleInitials = (role: string): string => {
    switch (role) {
      case "ADMIN":
        return "SA"; // Super Admin
      case "HON":
        return "HON"; // House of Nursing
      case "HN":
        return "HN"; // House Nursing
      case "SNI":
        return "SI"; // Shift Incharge
      default:
        return role.substring(0, 2).toUpperCase();
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Collapsible Sidebar */}
      <aside
        ref={sidebarRef}
        className={`bg-white shadow-xl border-r border-gray-200 flex flex-col sticky top-0 h-screen transition-all duration-300 ease-in-out z-50 ${sidebarCollapsed ? "w-20" : "w-64"
          }`}
      >
        {/* Logo Section with Toggle Button */}
        <div className="p-3 flex items-center justify-between border-b border-gray-200 min-h-[64px]">
          {!sidebarCollapsed ? (
            <>
              <div className="flex items-center justify-center flex-1 gap-2 cursor-pointer hover:opacity-80 transition-opacity"
                onClick={() => window.open("https://medicall.app", "_blank")} title="MediCall">
                <div className="h-9 w-9 rounded-lg bg-teal-600 flex items-center justify-center shrink-0">
                  <HeartPulse className="w-5 h-5 text-white" />
                </div>
                <div className="flex flex-col leading-tight">
                  <span className="text-lg font-bold text-teal-700">MediCall</span>
                  <span className="text-[10px] text-gray-500 uppercase tracking-wider">Nurse Calling System</span>
                </div>
              </div>
              <button
                onClick={toggleSidebar}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
                title="Collapse Sidebar (Ctrl+B)"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            </>
          ) : (
            <div className="w-full flex flex-col items-center gap-2">
              <div
                className="h-9 w-9 rounded-lg bg-teal-600 flex items-center justify-center cursor-pointer hover:opacity-80 transition-opacity"
                onClick={() => window.open("https://medicall.app", "_blank")}
                title="MediCall"
              >
                <HeartPulse className="w-5 h-5 text-white" />
              </div>
              <button
                onClick={toggleSidebar}
                className="p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
                title="Expand Sidebar (Ctrl+B)"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <nav
          className="flex-1 py-1 overflow-y-auto scrollbar-hide"
          style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
        >
          <ul className="space-y-0 px-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.key;
              return (
                <li key={item.key}>
                  <button
                    onClick={() => navigate(`/dashboard/${item.key}`)}
                    className={`group relative w-full text-left py-3 rounded-lg font-medium text-sm transition-all duration-200 flex items-center gap-3 cursor-pointer ${sidebarCollapsed ? "justify-center px-2" : "px-4"
                      } ${isActive
                        ? "bg-gradient-to-r from-teal-50 to-cyan-50 text-[#0F766E] shadow-sm"
                        : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                      }`}
                    title={sidebarCollapsed ? item.label : ""}
                  >
                    <Icon
                      className={`w-5 h-5 flex-shrink-0 transition-transform duration-200 ${isActive ? "scale-110" : "group-hover:scale-105"
                        }`}
                    />
                    {!sidebarCollapsed && (
                      <span className="flex-1 truncate">{item.label}</span>
                    )}
                    {sidebarCollapsed && isActive && (
                      <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-[#0D9488] rounded-r-full"></div>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Bottom section */}
        <div className="mt-auto border-t border-gray-200 bg-white">
          {/* User Profile Section */}
          {user && (
            <div className="relative">
              <button
                onClick={() => setShowUserMenu(!showUserMenu)}
                className={`w-full p-3 border-t border-gray-200 hover:bg-gray-50 transition-colors cursor-pointer ${sidebarCollapsed ? "flex justify-center" : ""
                  }`}
              >
                <div
                  className={`flex items-center gap-3 ${sidebarCollapsed ? "justify-center" : ""
                    }`}
                >
                  <div className="w-10 h-10 bg-gray-200 rounded-full flex items-center justify-center flex-shrink-0 text-gray-700 font-semibold text-sm">
                    {getRoleInitials(user.role)}
                  </div>
                  {!sidebarCollapsed && (
                    <div className="flex-1 min-w-0 text-left">
                      <p className="text-sm font-semibold text-gray-900 truncate">
                        {user.name}
                      </p>
                      <p className="text-xs text-gray-500 truncate">
                        {user.email}
                      </p>
                    </div>
                  )}
                </div>
              </button>

              {/* Logout Dropdown */}
              {showUserMenu && (
                <div
                  className={`absolute ${sidebarCollapsed
                      ? "left-full ml-2 bottom-0"
                      : "bottom-full left-0 right-0 mb-1"
                    } bg-white border border-gray-200 rounded-lg shadow-lg z-50`}
                >
                  <button
                    onClick={() => {
                      handleLogout();
                      setShowUserMenu(false);
                    }}
                    disabled={checkingPending}
                    className="w-full px-4 py-3 text-left text-sm text-red-600 hover:bg-red-50 rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {checkingPending ? (
                      <span className="w-4 h-4 border-2 border-red-600 border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <LogOut className="w-4 h-4" />
                    )}
                    <span>{checkingPending ? "Checking..." : "Logout"}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="sticky top-0 z-40 bg-gradient-to-r from-teal-700 via-teal-600 to-cyan-600 shadow-sm">
          <div className="flex items-center justify-between px-6 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-white/60 text-xs font-bold uppercase tracking-wider hidden md:inline">
                MediCall
              </span>
              <span className="text-white/40 hidden md:inline">/</span>
              <h1 className="text-white font-semibold text-lg truncate">
                {navItems.find((i) => i.key === activeTab)?.label || "Dashboard"}
              </h1>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 backdrop-blur-sm text-white text-xs font-semibold">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-300"></span>
                </span>
                LIVE
              </div>
              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/15 backdrop-blur-sm text-white text-sm">
                <div className="h-6 w-6 rounded-full bg-white/25 flex items-center justify-center text-xs font-bold">
                  {getRoleInitials(user.role)}
                </div>
                <span className="font-medium truncate max-w-[160px]">{user.name}</span>
              </div>
            </div>
          </div>
        </header>
        <div className="flex-1 overflow-auto">
          {activeTab === "overview" && <OverviewDashboard />}
          {activeTab === "LED" && <LEDDashboard />}
          {activeTab === "frequency" && <CallsFrequencyDashboard />}
          {activeTab === "response" && <CallsResponseTimeDashboard />}
          {activeTab === "beds" && <BedsDashboard />}
          {activeTab === "rooms" && <RoomsDashboard />}
          {activeTab === "stations" && <StationsDashboard />}
          {activeTab === "floors" && <FloorsDashboard />}
          {activeTab === "shift-timings" && <ShiftTimingsConfigDashboard />}
          {activeTab === "connection-settings" && <ConnectionSettingsDashboard />}
          {activeTab === "staff" && <StaffManagementDashboard />}
          {activeTab === "devices" && <DevicesDashboard />}
          {activeTab === "reporting" && <ReportingDashboard />}
        </div>
      </main>

      {/* Pending Remarks Modal */}
      {showPendingRemarksModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl mx-4 overflow-hidden">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-rose-50 to-white">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-full bg-rose-100 text-rose-600 shadow-sm">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Remarks Required</h3>
                  <p className="text-sm text-slate-500">
                    {pendingRemarksCalls.length} call{pendingRemarksCalls.length !== 1 ? "s" : ""} need remark{pendingRemarksCalls.length !== 1 ? "s" : ""} before logout
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  if (pendingRemarksCalls.length > 0) return;
                  setShowPendingRemarksModal(false);
                }}
                className={`p-1.5 rounded-lg transition-colors ${
                  pendingRemarksCalls.length > 0
                    ? "text-slate-300 cursor-not-allowed"
                    : "text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                }`}
                disabled={pendingRemarksCalls.length > 0}
                title={pendingRemarksCalls.length > 0 ? "Complete all remarks before closing" : "Close"}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Progress bar */}
            <div className="px-5 pt-4">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                <span>Progress</span>
                <span>{pendingRemarksCalls.length} remaining</span>
              </div>
              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-400 to-emerald-400 rounded-full transition-all duration-500"
                  style={{ width: `${totalPendingRemarks.current > 0 ? ((totalPendingRemarks.current - pendingRemarksCalls.length) / totalPendingRemarks.current) * 100 : 0}%` }}
                />
              </div>
            </div>

            <div className="p-5 max-h-[32rem] overflow-y-auto space-y-3">
              <p className="text-sm text-slate-600 mb-1">
                Calls exceeding the response time threshold — a remark is required for each:
              </p>

              {/* Bulk remark for selected calls */}
              <div className="p-3 bg-teal-50 rounded-xl border border-teal-200">
                <label className="text-xs font-semibold text-teal-700 mb-1.5 block">
                  Remark for Selected ({selectedCallIds.size} of {pendingRemarksCalls.length})
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder={selectedCallIds.size > 0 ? "Type a remark for selected calls..." : "Select calls above first..."}
                    value={bulkRemark}
                    onChange={(e) => setBulkRemark(e.target.value)}
                    className="flex-1 px-3 py-2 text-sm border border-teal-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                  />
                  <button
                    onClick={async () => {
                      const text = bulkRemark.trim();
                      if (!text || selectedCallIds.size === 0) return;
                      setSavingBulk(true);
                      try {
                        const selected = pendingRemarksCalls.filter((c) => selectedCallIds.has(c.id));
                        const items = selected.map((call) => ({
                          eventId: call.id,
                          remark: text,
                        }));
                        await apiService.bulkUpdateRemarks(items);
                        setPendingRemarksCalls((prev) => prev.filter((c) => !selectedCallIds.has(c.id)));
                        setSelectedCallIds(new Set());
                        setBulkRemark("");
                      } catch (err) {
                        console.error("Failed to bulk save remarks:", err);
                      }
                      setSavingBulk(false);
                    }}
                    disabled={!bulkRemark.trim() || savingBulk || selectedCallIds.size === 0}
                    className="px-3 py-2 text-sm font-semibold text-white bg-teal-600 rounded-lg hover:bg-teal-700 active:bg-teal-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap transition-colors"
                  >
                    {savingBulk ? "Applying..." : `Apply to Selected (${selectedCallIds.size})`}
                  </button>
                </div>
              </div>

              {pendingRemarksCalls.map((call) => (
                <div key={call.id} className="p-4 bg-white rounded-xl border border-rose-200 shadow-sm hover:shadow-md transition-shadow">
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedCallIds.has(call.id)}
                        onChange={(e) => {
                          setSelectedCallIds((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) {
                              next.add(call.id);
                            } else {
                              next.delete(call.id);
                            }
                            return next;
                          });
                        }}
                        className="mt-1 h-4 w-4 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488]/20 cursor-pointer"
                      />
                      <div className="mt-0.5 p-1.5 rounded-lg bg-rose-50 text-rose-500 shrink-0">
                        <Bell className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-800 truncate">
                          {call.portDeviceId || call.deviceId || "N/A"}
                        </p>
                        <div className="flex flex-wrap gap-x-2 gap-y-0.5 mt-0.5 text-xs text-slate-500">
                          {call.roomNumber && (
                            <span className="inline-flex items-center gap-1">
                              <DoorOpen className="w-3 h-3" />
                              Room {call.roomNumber}
                            </span>
                          )}
                          {call.stationName && (
                            <span className="inline-flex items-center gap-1">
                              <Building2 className="w-3 h-3" />
                              {call.stationName}
                            </span>
                          )}
                          {call.timestamp && (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {new Date(call.timestamp).toLocaleTimeString()}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 text-xs font-bold text-rose-700 bg-rose-50 px-2.5 py-1 rounded-full whitespace-nowrap border border-rose-200">
                      {call.responseTimeSeconds !== null
                        ? `${Math.floor(call.responseTimeSeconds / 60)}m ${call.responseTimeSeconds % 60}s`
                        : "N/A"}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <textarea
                      rows={2}
                      placeholder="Type your remark here..."
                      value={remarkInputs[call.id] || ""}
                      onChange={(e) =>
                        setRemarkInputs((prev) => ({ ...prev, [call.id]: e.target.value }))
                      }
                      className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 focus:border-[#0D9488] resize-none placeholder:text-slate-400"
                    />
                    <button
                      onClick={async () => {
                        const remark = remarkInputs[call.id]?.trim();
                        if (!remark) return;
                        setSavingRemarks((prev) => ({ ...prev, [call.id]: true }));
                        try {
                          await apiService.updateRemarks(call.id, remark);
                          setPendingRemarksCalls((prev) => prev.filter((c) => c.id !== call.id));
                          setSelectedCallIds((prev) => {
                            const next = new Set(prev);
                            next.delete(call.id);
                            return next;
                          });
                          setRemarkInputs((prev) => {
                            const next = { ...prev };
                            delete next[call.id];
                            return next;
                          });
                        } catch (err) {
                          console.error("Failed to save remark:", err);
                        } finally {
                          setSavingRemarks((prev) => ({ ...prev, [call.id]: false }));
                        }
                      }}
                      disabled={!remarkInputs[call.id]?.trim() || savingRemarks[call.id]}
                      className="self-stretch px-4 py-2 text-sm font-semibold text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] active:bg-[#115E59] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap transition-colors"
                    >
                      {savingRemarks[call.id] ? (
                        <span className="flex items-center gap-1">
                          <svg className="animate-spin h-3.5 w-3.5" viewBox="0 0 24 24" fill="none">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                          </svg>
                          Saving
                        </span>
                      ) : (
                        "Save"
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center gap-2">
              {pendingRemarksCalls.length > 0 && (
                <>
                  <button
                    onClick={() => {
                      if (selectedCallIds.size === pendingRemarksCalls.length) {
                        setSelectedCallIds(new Set());
                      } else {
                        setSelectedCallIds(new Set(pendingRemarksCalls.map((c) => c.id)));
                      }
                    }}
                    className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    {selectedCallIds.size === pendingRemarksCalls.length ? "Deselect All" : "Select All"}
                  </button>
                  <button
                    onClick={handleSaveAllRemarks}
                    disabled={savingAll || Object.values(remarkInputs).every((v) => !v.trim())}
                    className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  >
                    {savingAll ? "Saving All..." : `Save All (${Object.values(remarkInputs).filter((v) => v.trim()).length})`}
                  </button>
                </>
              )}
              <div className="ml-auto flex gap-2">
                <button
                  onClick={() => {
                    if (pendingRemarksCalls.length > 0) return;
                    setShowPendingRemarksModal(false);
                  }}
                  disabled={pendingRemarksCalls.length > 0}
                  className={`px-4 py-2 text-sm font-semibold rounded-lg border transition-colors ${
                    pendingRemarksCalls.length > 0
                      ? "text-slate-400 bg-slate-100 border-slate-200 cursor-not-allowed"
                      : "text-slate-600 bg-white border-slate-200 hover:bg-slate-50 cursor-pointer"
                  }`}
                >
                  {pendingRemarksCalls.length > 0 ? `${pendingRemarksCalls.length} remark(s) remaining` : "Close"}
                </button>
                <button
                  onClick={() => {
                    setShowPendingRemarksModal(false);
                    navigate("/dashboard/overview");
                    setActiveTab("overview");
                  }}
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#0D9488] rounded-lg hover:bg-[#0F766E] active:bg-[#115E59] cursor-pointer transition-colors"
                >
                  Add in Overview
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HospitalDashboard;
