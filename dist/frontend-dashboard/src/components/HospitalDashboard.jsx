import React, { useState, useEffect, useRef } from "react";
import {
  Bell,
  Clock,
  Users,
  Activity,
  BarChart3,
  TrendingUp,
  User,
  Home,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import OverviewDashboard from "./OverviewDashboard";
import CallsFrequencyDashboard from "./CallsFrequencyDashboard";
import ResponseTimeDashboard from "./CallsResponseTimeDashboard";
import LEDDashboard from "./LEDDashboard";
import asaniLogo from "../assets/asani-logo.jpg";
import { useAuth } from "./AuthContext";

const HospitalDashboard = () => {
  const [activeTab, setActiveTab] = useState("overview");
  const [realTimeData, setRealTimeData] = useState([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const wsRef = useRef(null);
  const reconnectTimeoutRef = useRef(null);
  const reconnectAttempts = useRef(0);
  const maxReconnectAttempts = 5;
  const { user, logout } = useAuth();

  // Keyboard shortcut for sidebar toggle
  useEffect(() => {
    const handleKeyPress = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "b") {
        event.preventDefault();
        setSidebarCollapsed(!sidebarCollapsed);
      }
    };

    document.addEventListener("keydown", handleKeyPress);
    return () => {
      document.removeEventListener("keydown", handleKeyPress);
    };
  }, [sidebarCollapsed]);

  // WebSocket connection
  useEffect(() => {
    const connectWebSocket = () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }

      if (reconnectAttempts.current >= maxReconnectAttempts) {
        console.log("❌ Max WebSocket reconnection attempts reached.");
        return;
      }

      try {
        const wsUrl = "ws://localhost:8765";
        wsRef.current = new WebSocket(wsUrl);

        wsRef.current.onopen = () => {
          console.log("✅ WebSocket connected");
          setWsConnected(true);
          reconnectAttempts.current = 0;
        };

        wsRef.current.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            setRealTimeData((prev) => [...prev, data]);
          } catch (err) {
            console.error("❌ Failed to parse WebSocket message", err);
          }
        };

        wsRef.current.onclose = (event) => {
          setWsConnected(false);
          if (
            event.code !== 1000 &&
            reconnectAttempts.current < maxReconnectAttempts
          ) {
            reconnectAttempts.current += 1;
            console.log(
              `⚠️ WebSocket disconnected (attempt ${reconnectAttempts.current}/${maxReconnectAttempts}). Reconnecting in 5s...`
            );
            reconnectTimeoutRef.current = setTimeout(() => {
              connectWebSocket();
            }, 5000);
          } else if (reconnectAttempts.current >= maxReconnectAttempts) {
            console.log(
              "❌ WebSocket connection failed after maximum attempts."
            );
          }
        };

        wsRef.current.onerror = (err) => {
          console.error("WebSocket connection error.");
          setWsConnected(false);
        };
      } catch (error) {
        console.error("WebSocket connection failed:", error);
        setWsConnected(false);
      }
    };

    connectWebSocket();

    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close(1000);
      }
    };
  }, []);

  const handleLogout = () => {
    logout();
  };

  const navItems = [
    { key: "overview", label: "Overview", icon: Home },
    { key: "LED", label: "LED Dashboard", icon: Bell },
    { key: "frequency", label: "Calls Frequency", icon: BarChart3 },
    { key: "response", label: "Calls Response Time", icon: Clock },
  ];

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Collapsible Sidebar */}
      <aside
        className={`bg-white shadow-lg border-r border-gray-200 flex flex-col sticky top-0 h-screen transition-all duration-300 ${
          sidebarCollapsed ? "w-20" : "w-64"
        }`}
      >
        <div className="p-4 flex items-center justify-between border-b border-gray-200">
          {!sidebarCollapsed && (
            <img
              src={asaniLogo}
              alt="Asani Logo"
              className="w-40 h-15 ml-5 rounded cursor-pointer"
              onClick={() => setSidebarCollapsed(true)}
            />
          )}
          {sidebarCollapsed && (
            <div className="w-8 h-8 flex items-center items-between">
              <Menu className="w-5 h-5 text-gray-600" />
            </div>
          )}
        </div>

        {/* User Info - Only show when expanded */}
        {!sidebarCollapsed && (
          <div className="p-4 border-b border-gray-200 bg-blue-50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center cursor-pointer">
                <User className="w-5 h-5 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900 truncate">
                  {user.name}
                </p>
                <p className="text-xs text-gray-500 capitalize">
                  {user.role}{" "}
                  {user.nursingStation && `• ${user.nursingStation}`}
                </p>
              </div>
            </div>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto">
          <ul className="space-y-1 p-4">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.key}>
                  <button
                    onClick={() => setActiveTab(item.key)}
                    className={`w-full text-left py-3 rounded-lg font-medium text-sm transition-colors flex items-center gap-3 cursor-pointer ${
                      sidebarCollapsed ? "justify-center px-3" : "px-4"
                    } ${
                      activeTab === item.key
                        ? "bg-blue-50 text-[#0D5A96] border-r-2 border-blue-700"
                        : "text-gray-600 hover:bg-gray-50"
                    }`}
                    title={sidebarCollapsed ? item.label : ""}
                  >
                    <Icon className="w-5 h-5 flex-shrink-0" />
                    {!sidebarCollapsed && item.label}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Bottom section */}
        <div className="mt-auto p-4 border-t border-gray-200 space-y-4 bg-white">
          {/* Connection Status */}
          <div>
            {!sidebarCollapsed && (
              <div className="text-sm text-gray-500 mb-2">MQTT Connection</div>
            )}
            <div
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm cursor-default ${
                sidebarCollapsed ? "justify-center" : ""
              } ${
                wsConnected
                  ? "bg-green-50 text-green-700"
                  : reconnectAttempts.current >= maxReconnectAttempts
                  ? "bg-red-50 text-red-700"
                  : "bg-yellow-50 text-yellow-700"
              }`}
              title={
                sidebarCollapsed
                  ? wsConnected
                    ? "Connected"
                    : "Disconnected"
                  : ""
              }
            >
              <div
                className={`w-2 h-2 rounded-full flex-shrink-0 ${
                  wsConnected
                    ? "bg-green-500"
                    : reconnectAttempts.current >= maxReconnectAttempts
                    ? "bg-red-500"
                    : "bg-yellow-500"
                } ${
                  !wsConnected &&
                  reconnectAttempts.current < maxReconnectAttempts
                    ? "animate-pulse"
                    : ""
                }`}
              ></div>
              {!sidebarCollapsed && (
                <>
                  {wsConnected
                    ? "Connected"
                    : reconnectAttempts.current >= maxReconnectAttempts
                    ? "Connection Failed"
                    : "Connecting..."}
                </>
              )}
            </div>
            {!sidebarCollapsed &&
              reconnectAttempts.current >= maxReconnectAttempts && (
                <div className="text-xs text-gray-500 mt-1">
                  Check WebSocket server on port 8765
                </div>
              )}
          </div>

          {/* Sidebar Toggle Button - Moved below Connection Status */}
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className={`w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-lg transition-colors border border-gray-200 cursor-pointer ${
              sidebarCollapsed ? "justify-center" : ""
            }`}
            title={
              sidebarCollapsed
                ? "Expand Sidebar (Ctrl+B)"
                : "Collapse Sidebar (Ctrl+B)"
            }
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4 flex-shrink-0" />
            ) : (
              <ChevronLeft className="w-4 h-4 flex-shrink-0" />
            )}
            {!sidebarCollapsed && (
              <span className="flex-1 text-left">
                Collapse Sidebar{" "}
                <span className="text-xs text-gray-400">(Ctrl+B)</span>
              </span>
            )}
          </button>

          {/* Logout Button */}
          <button
            onClick={handleLogout}
            className={`w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-lg transition-colors border border-gray-200 cursor-pointer ${
              sidebarCollapsed ? "justify-center" : ""
            }`}
            title={sidebarCollapsed ? "Sign Out" : ""}
          >
            <LogOut className="w-4 h-4 flex-shrink-0" />
            {!sidebarCollapsed && "Sign Out"}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Completely removed header to eliminate white space */}
        <main className="flex-1 px-6 py-8 overflow-y-auto">
          {activeTab === "overview" && (
            <OverviewDashboard realTimeData={realTimeData} />
          )}
          {activeTab === "LED" && <LEDDashboard realTimeData={realTimeData} />}
          {activeTab === "frequency" && (
            <CallsFrequencyDashboard realTimeData={realTimeData} />
          )}
          {activeTab === "response" && (
            <ResponseTimeDashboard realTimeData={realTimeData} />
          )}
        </main>
      </div>
    </div>
  );
};

export default HospitalDashboard;
