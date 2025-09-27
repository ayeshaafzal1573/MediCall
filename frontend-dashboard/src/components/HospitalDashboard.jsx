import React, { useState, useEffect, useRef } from "react";
import {
  Bell,
  BellRing,
  Clock,
  Users,
  Activity,
  AlertTriangle,
  CheckCircle,
  Phone,
  PhoneOff,
  Wifi,
  WifiOff,
  Settings,
  Download,
  Filter,
  Search,
  Calendar,
  BarChart3,
  TrendingUp,
  User,
  Bed,
  Building,
  Home,
} from "lucide-react";
import OverviewDashboard from "./OverviewDashboard";
import CallsFrequencyDashboard from "./CallsFrequencyDashboard";
import ResponseTimeDashboard from "./CallsResponseTimeDashboard";
import LEDDashboard from "./LEDDashboard";
import asaniLogo from "../assets/asani-logo.jpg";

const HospitalDashboard = () => {
  const [activeTab, setActiveTab] = useState("overview");
  const [realTimeData, setRealTimeData] = useState([]);
  const [wsConnected, setWsConnected] = useState(false);
  const wsRef = useRef(null);
  const reconnectTimeoutRef = useRef(null);
  const reconnectAttempts = useRef(0);
  const maxReconnectAttempts = 5;

  // WebSocket connection with improved error handling
  useEffect(() => {
    const connectWebSocket = () => {
      // Clear any existing reconnection timeout
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }

      // Don't attempt to connect if we've exceeded max attempts
      if (reconnectAttempts.current >= maxReconnectAttempts) {
        console.log(
          "❌ Max WebSocket reconnection attempts reached. Stopping reconnection attempts."
        );
        return;
      }

      try {
        const wsUrl = "ws://localhost:8765";
        wsRef.current = new WebSocket(wsUrl);

        wsRef.current.onopen = () => {
          console.log("✅ WebSocket connected");
          setWsConnected(true);
          reconnectAttempts.current = 0; // Reset attempts on successful connection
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

          // Only attempt to reconnect if it wasn't a manual close and we haven't exceeded attempts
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
              "❌ WebSocket connection failed after maximum attempts. Please check if the WebSocket server is running on localhost:8765"
            );
          }
        };

        wsRef.current.onerror = (err) => {
          console.error(
            "WebSocket connection error. Make sure the WebSocket server is running on localhost:8765"
          );
          setWsConnected(false);
        };
      } catch (error) {
        console.error("WebSocket connection failed:", error);
        setWsConnected(false);
      }
    };

    connectWebSocket();

    return () => {
      // Clear reconnection timeout on cleanup
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }

      // Close WebSocket connection
      if (wsRef.current) {
        wsRef.current.onclose = null; // Prevent reconnection attempt
        wsRef.current.close(1000); // Normal closure
      }
    };
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Left Sidebar */}
      <aside className="w-64 bg-white shadow-lg border-r border-gray-200 flex flex-col">
        <div className="p-4 flex items-center gap-2 border-b border-gray-200">
          <img
            src={asaniLogo}
            alt="Asani Logo"
            className="ml-5 w-40 h-15 rounded"
          />
        </div>
        <nav className="flex-1 overflow-y-auto">
          <ul className="space-y-1 p-4">
            <li>
              <button
                onClick={() => setActiveTab("overview")}
                className={`w-full text-left py-3 px-4 rounded-lg font-medium text-sm transition-colors flex items-center gap-3 ${
                  activeTab === "overview"
                    ? "bg-blue-50 text-blue-700 border-r-2 border-blue-700"
                    : "text-gray-600 hover:bg-gray-50"
                }`}
              >
                <Home className="w-4 h-4" />
                Overview
              </button>
            </li>
            <li>
              <button
                onClick={() => setActiveTab("LED")}
                className={`w-full text-left py-3 px-4 rounded-lg font-medium text-sm transition-colors flex items-center gap-3 ${
                  activeTab === "LED"
                    ? "bg-blue-50 text-blue-700 border-r-2 border-blue-700"
                    : "text-gray-600 hover:bg-gray-50"
                }`}
              >
                <Bell className="w-4 h-4" />
                LED Dashboard
              </button>
            </li>
            <li>
              <button
                onClick={() => setActiveTab("frequency")}
                className={`w-full text-left py-3 px-4 rounded-lg font-medium text-sm transition-colors flex items-center gap-3 ${
                  activeTab === "frequency"
                    ? "bg-blue-50 text-blue-700 border-r-2 border-blue-700"
                    : "text-gray-600 hover:bg-gray-50"
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                Calls Frequency
              </button>
            </li>
            <li>
              <button
                onClick={() => setActiveTab("response")}
                className={`w-full text-left py-3 px-4 rounded-lg font-medium text-sm transition-colors flex items-center gap-3 ${
                  activeTab === "response"
                    ? "bg-blue-50 text-blue-700 border-r-2 border-blue-700"
                    : "text-gray-600 hover:bg-gray-50"
                }`}
              >
                <Clock className="w-4 h-4" />
                Calls Response Time
              </button>
            </li>
          </ul>
        </nav>

        {/* Connection Status at Bottom */}
        <div className="p-4 border-t border-gray-200">
          <div className="text-sm text-gray-500 mb-2">MQTT Connection</div>
          <div
            className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm ${
              wsConnected
                ? "bg-green-50 text-green-700"
                : reconnectAttempts.current >= maxReconnectAttempts
                ? "bg-red-50 text-red-700"
                : "bg-yellow-50 text-yellow-700"
            }`}
          >
            <div
              className={`w-2 h-2 rounded-full ${
                wsConnected
                  ? "bg-green-500"
                  : reconnectAttempts.current >= maxReconnectAttempts
                  ? "bg-red-500"
                  : "bg-yellow-500"
              } ${
                !wsConnected && reconnectAttempts.current < maxReconnectAttempts
                  ? "animate-pulse"
                  : ""
              }`}
            ></div>
            {wsConnected
              ? "Connected"
              : reconnectAttempts.current >= maxReconnectAttempts
              ? "Connection Failed"
              : "Connecting..."}
          </div>
          {reconnectAttempts.current >= maxReconnectAttempts && (
            <div className="text-xs text-gray-500 mt-1">
              Check WebSocket server on port 8765
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col">
        {/* Header */}
        <header className="bg-white shadow-sm border-b border-gray-200">
          <div className="px-6 py-4 flex justify-between items-center">
            <div>
              <h2 className="text-xl font-semibold text-gray-800 capitalize">
                {activeTab === "nursebars"
                  ? "Nurse Response Analysis"
                  : activeTab}
              </h2>
              <p className="text-sm text-gray-600 mt-1">
                {new Date().toLocaleDateString("en-US", {
                  weekday: "long",
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
              </p>
            </div>
          </div>
        </header>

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
