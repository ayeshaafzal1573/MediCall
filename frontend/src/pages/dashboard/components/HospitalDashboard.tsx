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
  Shield,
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
import RolesDashboard from "../../admin/components/StaffRolesDashboard";
import asaniLogo from "../../../assets/asani-logo.jpg";
import { useAuth } from "../../auth/hooks/useAuth";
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
  | "roles"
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
      "roles",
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
  const { user, logout } = useAuth();
  const sidebarRef = useRef<HTMLDivElement>(null);

  // Sync activeTab with URL on mount and location change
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
      "roles",
      "devices",
      "reporting",
    ];

    if (validTabs.includes(tabFromPath)) {
      setActiveTab(tabFromPath);
    } else if (path === "/dashboard" || path === "/dashboard/") {
      // Only redirect when at base dashboard path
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

  const handleLogout = (): void => {
    logout();
  };

  // Regular navigation items
  const regularNavItems: NavItem[] = [
    { key: "overview", label: "Overview", icon: Home },
    { key: "LED", label: "LED Dashboard", icon: Bell },
    { key: "frequency", label: "Calls Frequency", icon: BarChart3 },
    { key: "response", label: "Calls Response Time", icon: Clock },
  ];

  // Admin navigation items (order: Devices, Beds, Rooms, Wards, Floors, Staff, Staff Roles, Staff Activity, Shift Timings)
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
    { key: "roles", label: "Staff Roles", icon: Shield, adminOnly: true },
    {
      key: "reporting",
      label: "Staff Activity Report",
      icon: FileText,
      adminOnly: true,
    },
    {
      key: "shift-timings",
      label: "Shift Timings & LED Config",
      icon: Clock,
      adminOnly: true,
    },
    {
      key: "connection-settings",
      label: "Connection Settings",
      icon: Cpu, // Optional: change icon if needed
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

  // Sync activeTab with URL location changes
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
    }
  }, [location.pathname]);

  // Set default tab based on user role (only on initial load)
  const hasSetDefaultTab = useRef(false);
  useEffect(() => {
    if (!hasSetDefaultTab.current && user?.role) {
      // Admin users go to Devices Management by default
      if (user.role === "ADMIN" || (user.roleRef?.accessLevel ?? 0) >= 100) {
        setActiveTab("devices");
        navigate("/dashboard/devices");
      } else {
        // All other roles default to overview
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
        className={`bg-white shadow-xl border-r border-gray-200 flex flex-col sticky top-0 h-screen transition-all duration-300 ease-in-out z-50 ${
          sidebarCollapsed ? "w-20" : "w-64"
        }`}
      >
        {/* Logo Section with Toggle Button */}
        <div className="p-3 flex items-center justify-between border-b border-gray-200 min-h-[64px]">
          {!sidebarCollapsed ? (
            <>
              <div className="flex items-center justify-center flex-1">
                <img
                  src={asaniLogo}
                  alt="Asani Logo"
                  className="h-9 w-auto object-contain cursor-pointer hover:opacity-80 transition-opacity"
                  onClick={() => window.open("https://asani.io", "_blank")}
                />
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
              <img
                src="/favicon.ico"
                alt="NCS"
                className="h-7 w-7 object-contain cursor-pointer hover:opacity-80 transition-opacity"
                onClick={() => window.open("https://asani.io", "_blank")}
              />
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
                    className={`group relative w-full text-left py-3 rounded-lg font-medium text-sm transition-all duration-200 flex items-center gap-3 cursor-pointer ${
                      sidebarCollapsed ? "justify-center px-2" : "px-4"
                    } ${
                      isActive
                        ? "bg-gradient-to-r from-blue-50 to-cyan-50 text-[#0D5A96] shadow-sm"
                        : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                    }`}
                    title={sidebarCollapsed ? item.label : ""}
                  >
                    <Icon
                      className={`w-5 h-5 flex-shrink-0 transition-transform duration-200 ${
                        isActive ? "scale-110" : "group-hover:scale-105"
                      }`}
                    />
                    {!sidebarCollapsed && (
                      <span className="flex-1 truncate">{item.label}</span>
                    )}
                    {sidebarCollapsed && isActive && (
                      <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-[#0D5A96] rounded-r-full"></div>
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
                className={`w-full p-3 border-t border-gray-200 hover:bg-gray-50 transition-colors cursor-pointer ${
                  sidebarCollapsed ? "flex justify-center" : ""
                }`}
              >
                <div
                  className={`flex items-center gap-3 ${
                    sidebarCollapsed ? "justify-center" : ""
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
                  className={`absolute ${
                    sidebarCollapsed
                      ? "left-full ml-2 bottom-0"
                      : "bottom-full left-0 right-0 mb-1"
                  } bg-white border border-gray-200 rounded-lg shadow-lg z-50`}
                >
                  <button
                    onClick={() => {
                      handleLogout();
                      setShowUserMenu(false);
                    }}
                    className="w-full px-4 py-3 text-left text-sm text-red-600 hover:bg-red-50 rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Logout</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 overflow-auto">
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
        {activeTab === "roles" && <RolesDashboard />}
        {activeTab === "devices" && <DevicesDashboard />}
        {activeTab === "reporting" && <ReportingDashboard />}
      </main>
    </div>
  );
};

export default HospitalDashboard;
