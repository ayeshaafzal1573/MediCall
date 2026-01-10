import React, { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Bell,
  Clock,
  BarChart3,
  Home,
  LogOut,
  User,
  ChevronLeft,
  ChevronRight,
  Bed,
  Building2,
  Users,
  Cpu,
  DoorOpen,
  Layers,
} from "lucide-react";
import OverviewDashboard from "./OverviewDashboard";
import CallsFrequencyDashboard from "./CallsFrequencyDashboard";
import CallsResponseTimeDashboard from "./CallsResponseTimeDashboard";
import LEDDashboard from "./LEDDashboard";
import BedsDashboard from "../../admin/components/BedsDashboard";
import RoomsDashboard from "../../admin/components/RoomsDashboard";
import StationsDashboard from "../../admin/components/StationsDashboard";
import FloorsDashboard from "../../admin/components/FloorsDashboard";
import StaffManagementDashboard from "../../admin/components/StaffManagementDashboard";
import DevicesDashboard from "../../admin/components/DevicesDashboard";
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
  | "staff"
  | "devices";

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
      "staff",
      "devices",
    ];

    if (validTabs.includes(tabFromPath)) {
      return tabFromPath;
    }
    return "overview";
  };

  const [activeTab, setActiveTab] = useState<TabKey>(getInitialTab());
  const [wsConnected, setWsConnected] = useState(false);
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
      "staff",
      "devices",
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
      setWsConnected(true);
    };

    const handleDisconnected = (): void => {
      setWsConnected(false);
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
      handleConnected
    );
    const unsubscribeDisconnected = websocketService.on(
      "disconnected",
      handleDisconnected
    );
    const unsubscribeMessage = websocketService.on("message", handleMessage);

    setWsConnected(websocketService.isConnected());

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

  // Admin navigation items
  const adminNavItems: NavItem[] = [
    { key: "beds", label: "Beds", icon: Bed, adminOnly: true },
    { key: "rooms", label: "Rooms", icon: DoorOpen, adminOnly: true },
    { key: "stations", label: "Stations", icon: Building2, adminOnly: true },
    { key: "floors", label: "Floors", icon: Layers, adminOnly: true },
    { key: "staff", label: "Staff Management", icon: Users, adminOnly: true },
    { key: "devices", label: "Devices", icon: Cpu, adminOnly: true },
  ];

  // Combine nav items based on user role
  const navItems =
    user?.role === "ADMIN"
      ? [...regularNavItems, ...adminNavItems] // ADMIN (Super User) sees all dashboards
      : user?.role === "HOUSE_OF_NURSING" || user?.role === "HOUSE_NURSING"
      ? regularNavItems // HON/HN see all regular dashboards (all wards or assigned ward)
      : user?.role === "SHIFT_INCHARGE" // SI sees filtered dashboards (assigned ward & shift)
      ? regularNavItems.filter((item) =>
          ["overview", "LED", "frequency", "response"].includes(item.key)
        )
      : regularNavItems;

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
      "staff",
      "devices",
    ];

    if (validTabs.includes(tabFromPath)) {
      setActiveTab(tabFromPath);
    }
  }, [location.pathname]);

  // Set default tab based on user role (only on initial load)
  const hasSetDefaultTab = useRef(false);
  useEffect(() => {
    if (!hasSetDefaultTab.current && user?.role && activeTab === "overview") {
      // All roles default to overview now
      setActiveTab("overview");
      navigate("/dashboard/overview");
      hasSetDefaultTab.current = true;
    }
  }, [user?.role, activeTab, navigate]);

  // Get role-based initials
  const getRoleInitials = (role: string): string => {
    switch (role) {
      case "ADMIN":
        return "SA"; // Super Admin
      case "HOUSE_OF_NURSING":
        return "HON"; // House of Nursing
      case "HOUSE_NURSING":
        return "HN"; // House Nursing
      case "SHIFT_INCHARGE":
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
        {/* Logo Section */}
        <div className="p-4 flex items-center justify-center border-b border-gray-200 min-h-[80px]">
          {!sidebarCollapsed ? (
            <div className="flex items-center justify-center w-full">
              <img
                src={asaniLogo}
                alt="Asani Logo"
                className="h-12 w-auto object-contain cursor-pointer hover:opacity-80 transition-opacity"
                onClick={() => window.open("https://asani.io", "_blank")}
              />
            </div>
          ) : (
            <div className="w-full flex items-center justify-center">
              <img
                src="/favicon.ico"
                alt="Logo"
                className="h-10 w-10 object-contain cursor-pointer hover:opacity-80 transition-opacity"
                onClick={() => window.open("https://asani.io", "_blank")}
              />
            </div>
          )}
        </div>

        <nav
          className="flex-1 py-1 overflow-y-auto scrollbar-hide"
          style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
        >
          <ul className="space-y-1 px-2">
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
                        ? "bg-gradient-to-r from-blue-50 to-cyan-50 text-[#0D5A96] border-r-4 border-[#0D5A96] shadow-sm"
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
          <div className="p-2">
            <div
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm cursor-default transition-colors ${
                sidebarCollapsed ? "justify-center px-2" : ""
              } ${
                wsConnected
                  ? "bg-green-50 text-green-700 border border-green-200"
                  : "bg-yellow-50 text-yellow-700 border border-yellow-200"
              }`}
              title={
                sidebarCollapsed
                  ? wsConnected
                    ? "WebSocket Connected"
                    : "WebSocket Disconnected"
                  : ""
              }
            >
              <div
                className={`w-2 h-2 rounded-full ${
                  wsConnected ? "bg-green-500" : "bg-yellow-500"
                } animate-pulse`}
              ></div>
              {!sidebarCollapsed && (
                <span className="font-medium">
                  {wsConnected ? "Connected" : "Disconnected"}
                </span>
              )}
            </div>
          </div>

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

          {/* Collapse/Expand Toggle */}
          <button
            onClick={toggleSidebar}
            className="w-full py-2 border-t border-gray-200 flex items-center justify-center text-gray-400 hover:text-gray-600 hover:bg-gray-50 transition-colors"
            title={
              sidebarCollapsed
                ? "Expand Sidebar (Ctrl+B)"
                : "Collapse Sidebar (Ctrl+B)"
            }
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-5 h-5" />
            ) : (
              <ChevronLeft className="w-5 h-5" />
            )}
          </button>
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
        {activeTab === "staff" && <StaffManagementDashboard />}
        {activeTab === "devices" && <DevicesDashboard />}
      </main>
    </div>
  );
};

export default HospitalDashboard;
