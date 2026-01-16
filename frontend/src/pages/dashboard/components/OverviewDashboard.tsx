import React, { useState, useEffect, useMemo, useCallback } from "react";
import { Bell, Clock, Download, Activity, CheckCircle } from "lucide-react";
import { useAuth } from "../../auth/hooks/useAuth";
import { apiService } from "../../../services/api";
import { websocketService } from "../../../services/websocket";
import type {
  CallEvent,
  DashboardFilters,
  WebSocketMessage,
} from "../../../types";
import { Shift } from "../../../types";
import { exportOverviewToPDF } from "../../../utils/pdfExport";
import { exportOverviewToExcel } from "../../../utils/excelExport";

interface OverviewDashboardProps {
  realTimeData?: CallEvent[];
}

const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  realTimeData = [],
}) => {
  const { user } = useAuth();
  const [filteredData, setFilteredData] = useState<CallEvent[]>([]);
  const [responseTimeFilter, setResponseTimeFilter] = useState<
    "all" | "less3" | "3to5" | "5to10" | "more10"
  >("all");
  const [stats, setStats] = useState({
    activeCalls: 0,
    totalCallsToday: 0,
    avgResponseTime: 0,
    completionRate: 0,
  });
  const [loading, setLoading] = useState(true);
  const [filterLoading, setFilterLoading] = useState(false);
  const [now, setNow] = useState<Date>(new Date());
  const [callMap, setCallMap] = useState<Map<string, CallEvent>>(new Map());

  // Get current shift
  const getCurrentShift = useCallback((): Shift => {
    const now = new Date();
    const hour = now.getHours();
    const minute = now.getMinutes();
    const currentMinutes = hour * 60 + minute;

    const morningStart = 8 * 60 + 30; // 08:30
    const eveningStart = 14 * 60 + 30; // 14:30
    const nightStart = 20 * 60 + 30; // 20:30

    if (currentMinutes >= morningStart && currentMinutes < eveningStart) {
      return Shift.MORNING;
    } else if (currentMinutes >= eveningStart && currentMinutes < nightStart) {
      return Shift.EVENING;
    } else {
      return Shift.NIGHT;
    }
  }, []);

  // Get shift timing for display
  const getShiftTiming = useCallback((shift: Shift): string => {
    switch (shift) {
      case "MORNING":
        return "08:30 AM - 02:30 PM";
      case "EVENING":
        return "02:30 PM - 08:30 PM";
      case "NIGHT":
        return "08:30 PM - 08:30 AM";
      default:
        return "";
    }
  }, []);

  // Track previous filter to detect changes
  const prevFilterRef = React.useRef<string>(responseTimeFilter);

  // Fetch dashboard data
  useEffect(() => {
    const fetchData = async (): Promise<void> => {
      try {
        // Show loading state when switching filters
        const isFilterChange =
          prevFilterRef.current !== responseTimeFilter && !loading;
        if (loading) {
          setLoading(true);
        } else if (isFilterChange) {
          // When switching filters, show loading in the table
          setFilterLoading(true);
        }
        prevFilterRef.current = responseTimeFilter;

        const filters: DashboardFilters = {
          responseTimeFilter,
        };

        // Add station filter for SHIFT_INCHARGE
        if (user?.role === "SHIFT_INCHARGE" && user.stationAssignments?.[0]) {
          filters.stationId = user.stationAssignments[0].stationId;
        }

        const response = await apiService.getOverview(filters);
        setStats(response.stats);

        // Always update filteredData with the response
        setFilteredData(response.activeCalls);

        // Update call map with fresh data (only for active calls when filter is 'all')
        if (responseTimeFilter === "all") {
          // When showing active calls, update the map with fresh data
          // This ensures real-time updates work correctly
          const newMap = new Map<string, CallEvent>();
          response.activeCalls.forEach((call) => {
            // Only add active calls to the map
            if (call.status === "PENDING" || call.status === "IN_PROGRESS") {
              newMap.set(call.id, call);
            }
          });
          setCallMap(newMap);
        } else {
          // When showing resolved calls, clear the map (no real-time updates needed)
          setCallMap(new Map());
        }
      } catch (error) {
        console.error("Error fetching overview data:", error);
      } finally {
        setLoading(false);
        setFilterLoading(false);
      }
    };

    fetchData();
    // Refresh stats every 30 seconds (but calls update via WebSocket) - only if filter is 'all'
    if (responseTimeFilter === "all") {
      const interval = setInterval(() => {
        fetchData();
      }, 30000);
      return () => clearInterval(interval);
    }
  }, [responseTimeFilter, user]);

  // WebSocket real-time updates for call events - ONLY for "All Responses" filter
  useEffect(() => {
    // Only enable WebSocket updates when filter is "all" (All Responses)
    if (responseTimeFilter !== "all") {
      // Clear call map when switching away from "all" filter
      setCallMap(new Map());
      return;
    }

    const handleMQTTMessage = (message: WebSocketMessage): void => {
      if (message.type !== "MQTT_MESSAGE" || !message.topicInfo) return;

      const { type, deviceId, unitNum } = message.topicInfo;

      // Only process event messages (CALL/RESET)
      if (type !== "event") return;

      const data = message.data || {};
      const status = data.s;
      const isActive = status === 1;

      // When a call is reset (status=0), remove it from active calls
      // When a call is active (status=1), we'll need to fetch the full call details
      if (!isActive) {
        // Call was reset - remove from map
        setCallMap((prevMap) => {
          const newMap = new Map(prevMap);
          // Find and remove the call for this device/unit
          for (const [id, call] of newMap.entries()) {
            if (
              call.deviceId === deviceId &&
              call.port?.portNumber === unitNum
            ) {
              newMap.delete(id);
              break;
            }
          }
          return newMap;
        });

        // Refresh stats (KPI cards) immediately after a reset (no delay for real-time updates)
        const filters: DashboardFilters = { responseTimeFilter: "all" };
        if (user?.role === "SHIFT_INCHARGE" && user.stationAssignments?.[0]) {
          filters.stationId = user.stationAssignments[0].stationId;
        }
        apiService
          .getOverview(filters)
          .then((response) => {
            setStats(response.stats);
            // Also update filteredData to keep table in sync
            setFilteredData(response.activeCalls);
          })
          .catch(console.error);
      } else {
        // New call - fetch full call details immediately for real-time update
        const filters: DashboardFilters = { responseTimeFilter: "all" };
        if (user?.role === "SHIFT_INCHARGE" && user.stationAssignments?.[0]) {
          filters.stationId = user.stationAssignments[0].stationId;
        }

        apiService
          .getOverview(filters)
          .then((response) => {
            setStats(response.stats);

            // Update call map immediately for real-time display
            setCallMap((prevMap) => {
              const newMap = new Map(prevMap);
              response.activeCalls.forEach((call) => {
                newMap.set(call.id, call);
              });
              return newMap;
            });
            setFilteredData(response.activeCalls);
          })
          .catch((error) => {
            console.error("Error fetching new call:", error);
          });
      }
    };

    const unsubscribe = websocketService.on("MQTT_MESSAGE", handleMQTTMessage);
    return () => {
      unsubscribe();
    };
  }, [responseTimeFilter, user]);

  // Tick "now" every second so wait times update smoothly without refetch
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Format timestamp to local time (fix timezone issue)
  // Database stores timestamps as UTC (from hardware), we need to display in local time
  const formatTimestamp = useCallback((timestamp: string): string => {
    // JavaScript Date automatically handles timezone conversion
    // If timestamp is stored as UTC in DB, new Date() will convert to local time
    const date = new Date(timestamp);

    // Get local time components (Date methods automatically convert from UTC to local)
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    // Format: MM/DD/YYYY, HH:MM:SS AM/PM
    const hour12 = date.getHours() % 12 || 12;
    const minutes = String(date.getMinutes()).padStart(2, "0");
    const seconds = String(date.getSeconds()).padStart(2, "0");
    const ampm = date.getHours() >= 12 ? "PM" : "AM";
    return `${month}/${day}/${year}, ${hour12}:${minutes}:${seconds} ${ampm}`;
  }, []);

  // Format wait time - timer that starts from logged time
  const formatWaitTime = useCallback(
    (timestamp: string): string => {
      const callTime = new Date(timestamp);
      let diffMs = now.getTime() - callTime.getTime();
      if (Number.isNaN(callTime.getTime())) return "0:00";
      if (diffMs < 0) diffMs = 0; // Clamp negative values to zero
      const diffMins = Math.floor(diffMs / 60000);
      const diffSecs = Math.floor((diffMs % 60000) / 1000);
      return `${diffMins}:${diffSecs.toString().padStart(2, "0")}`;
    },
    [now]
  );

  // Get wait time color
  const getWaitTimeColor = useCallback(
    (timestamp: string): string => {
      const callTime = new Date(timestamp);
      if (Number.isNaN(callTime.getTime())) {
        return "bg-gray-100 text-gray-500";
      }
      const diffMins = Math.max(
        0,
        Math.floor((now.getTime() - callTime.getTime()) / 60000)
      );

      if (diffMins < 3) return "bg-yellow-100 text-yellow-800";
      if (diffMins < 5) return "bg-orange-100 text-orange-800";
      return "bg-red-100 text-red-800";
    },
    [now]
  );

  const currentShift = getCurrentShift();
  const currentTime = new Date().toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });
  const currentDate = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  // Use callMap for real-time updates, fallback to filteredData
  const activeCallsList = useMemo(() => {
    return Array.from(callMap.values());
  }, [callMap]);

  // Sort data based on filter
  // CRITICAL: Table count MUST match card count when filter is 'all'
  // Card uses stats.activeCalls from COUNT query, table uses filteredData (same query result)
  // When filter is 'all', both should show the exact same count
  const sortedData = useMemo(() => {
    if (responseTimeFilter === "all") {
      // For "All Responses", use filteredData (from API) to ensure sync with card
      // filteredData comes from the same query that generates stats.activeCalls
      // Filter to ensure only active calls are shown
      const activeCallsFromAPI = [...filteredData].filter((call) => {
        return call.status === "PENDING" || call.status === "IN_PROGRESS";
      });

      // Use real-time data (activeCallsList) only if:
      // 1. It exists and has the same count as stats.activeCalls
      // 2. All calls in the list are active (PENDING/IN_PROGRESS)
      // 3. The count matches filteredData count
      if (
        activeCallsList.length > 0 &&
        activeCallsList.length === stats.activeCalls &&
        activeCallsList.length === activeCallsFromAPI.length
      ) {
        const allActiveInList = activeCallsList.every(
          (call) => call.status === "PENDING" || call.status === "IN_PROGRESS"
        );
        if (allActiveInList) {
          // Use real-time data (all counts match and data is valid)
          return [...activeCallsList].sort((a, b) => {
            return (
              new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
            );
          });
        }
      }

      // Default to API data (filteredData) to ensure sync with card
      // This ensures table count always matches card count
      return activeCallsFromAPI.sort((a, b) => {
        return (
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );
      });
    } else {
      // For resolved calls filters, use filteredData directly (backend already filtered by response time and current shift)
      // Backend query filters by: status='RESOLVED', responseTimeSeconds range, and current shift timestamp
      return [...filteredData]
        .filter((call) => {
          // Backend already filtered by responseTimeSeconds range and current shift, just verify status
          return (
            call.status === "RESOLVED" &&
            call.responseTimeSeconds !== null &&
            call.responseTimeSeconds !== undefined
          );
        })
        .sort((a, b) => {
          return (
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
          );
        });
    }
  }, [activeCallsList, filteredData, responseTimeFilter, stats.activeCalls]);

  // Active calls count should always come from stats (not from sortedData)
  // sortedData can be filtered resolved calls, but stats.activeCalls is always accurate
  const activeCallsCount = useMemo(() => {
    return stats.activeCalls;
  }, [stats.activeCalls]);

  const responseTimeFilters = [
    { label: "All Responses", value: "all" as const },
    { label: "Less than 3 mins", value: "less3" as const },
    { label: "3-5 mins", value: "3to5" as const },
    { label: "5-10 mins", value: "5to10" as const },
    { label: "More than 10 mins", value: "more10" as const },
  ];

  return (
    <div className="space-y-6 px-6 py-6">
      {/* Header */}
      <div className="flex justify-between items-start mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">
            Overview Dashboard
          </h1>
          <p className="text-sm text-gray-600">
            Real-time monitoring of hospital call activities
          </p>
        </div>

        <div className="flex items-center gap-6">
          {/* Shift Card */}
          <div className="bg-blue-50 border border-blue-200 px-5 py-3 rounded-2xl text-center">
            <div className="text-xs font-semibold tracking-wide text-[#4F90C0]">
              CURRENT SHIFT
            </div>
            <div className="text-sm font-semibold mt-1 text-[#4F90C0]">
              {getShiftTiming(currentShift)}
            </div>
          </div>

          {/* Time */}
          <div className="text-right">
            <div className="text-lg font-semibold text-gray-900">
              {currentTime}
            </div>
            <div className="text-sm text-gray-500">{currentDate}</div>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
        {/* Active Calls Card */}
        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-red-500">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <p className="text-sm text-gray-600 mb-2">Active Calls</p>
              <p className="text-3xl font-bold text-red-600 mb-2">
                {activeCallsCount}
              </p>
              <p className="text-xs text-gray-500">
                Require immediate attention
              </p>
            </div>
            <Bell className="w-12 h-12 text-red-500 flex-shrink-0" />
          </div>
        </div>

        {/* Total Calls Card */}
        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-blue-500">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <p className="text-sm text-gray-600 mb-2">Total Calls</p>
              <p className="text-3xl font-bold text-blue-600 mb-2">
                {stats.totalCallsToday}
              </p>
              <p className="text-xs text-gray-500">
                {currentShift} shift ({getShiftTiming(currentShift)})
              </p>
            </div>
            <Activity className="w-12 h-12 text-blue-500 flex-shrink-0" />
          </div>
        </div>

        {/* Avg Response Time Card */}
        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-green-500">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <p className="text-sm text-gray-600 mb-2">Avg Response Time</p>
              <p className="text-3xl font-bold text-green-600 mb-2">
                {stats.avgResponseTime.toFixed(1)} min
              </p>
              <p className="text-xs text-gray-500">Average response time</p>
            </div>
            <Clock className="w-12 h-12 text-green-500 flex-shrink-0" />
          </div>
        </div>

        {/* Completion Rate Card */}
        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-purple-500">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <p className="text-sm text-gray-600 mb-2">Completion Rate</p>
              <p className="text-3xl font-bold text-purple-600 mb-2">
                {stats.completionRate.toFixed(0)}%
              </p>
              <p className="text-xs text-gray-500">
                {stats.totalCallsToday > 0
                  ? `${Math.round(
                      (stats.completionRate / 100) * stats.totalCallsToday
                    )} of ${stats.totalCallsToday} calls resolved`
                  : "No calls today"}
              </p>
            </div>
            <CheckCircle className="w-12 h-12 text-purple-500 flex-shrink-0" />
          </div>
        </div>
      </div>

      {/* Active Calls Section */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-xl font-semibold text-gray-900">
                {responseTimeFilter === "all"
                  ? "Active Calls"
                  : "Resolved Calls"}
              </h2>
              <p className="text-sm text-gray-600 mt-1">
                {responseTimeFilter === "all"
                  ? "Showing all pending calls • Sorted by latest"
                  : `Showing resolved calls ${
                      responseTimeFilters
                        .find((f) => f.value === responseTimeFilter)
                        ?.label.toLowerCase() || ""
                    } • Sorted by timestamp`}
              </p>
            </div>
            <div className="flex gap-3">
              <select
                value={responseTimeFilter}
                onChange={(e) =>
                  setResponseTimeFilter(
                    e.target.value as typeof responseTimeFilter
                  )
                }
                className="px-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 cursor-pointer"
              >
                {responseTimeFilters.map((filter) => (
                  <option key={filter.value} value={filter.value}>
                    {filter.label}
                  </option>
                ))}
              </select>
              {user?.role === "ADMIN" && (
                <>
                  <button
                    onClick={() => {
                      const filterLabel =
                        responseTimeFilters.find(
                          (f) => f.value === responseTimeFilter
                        )?.label || "All Responses";
                      exportOverviewToExcel(sortedData, filterLabel);
                    }}
                    style={{ backgroundColor: "#4F90C0" }}
                    className="px-4 py-2 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Export Excel
                  </button>
                  <button
                    onClick={() => {
                      const filterLabel =
                        responseTimeFilters.find(
                          (f) => f.value === responseTimeFilter
                        )?.label || "All Responses";
                      const currentShift = getShiftTiming(getCurrentShift());
                      const currentDate = new Date().toLocaleString("en-US", {
                        weekday: "long",
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      });
                      exportOverviewToPDF(
                        stats,
                        sortedData,
                        filterLabel,
                        currentShift,
                        currentDate
                      );
                    }}
                    style={{ backgroundColor: "#4F90C0" }}
                    className="px-4 py-2 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Export PDF
                  </button>
                </>
              )}
              {(user?.role === "SHIFT_INCHARGE" ||
                user?.role === "HOUSE_OF_NURSING") && (
                <button
                  onClick={() => {
                    const filterLabel =
                      responseTimeFilters.find(
                        (f) => f.value === responseTimeFilter
                      )?.label || "All Responses";
                    const currentShift = getShiftTiming(getCurrentShift());
                    const currentDate = new Date().toLocaleString("en-US", {
                      weekday: "long",
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    });
                    exportOverviewToPDF(
                      stats,
                      sortedData,
                      filterLabel,
                      currentShift,
                      currentDate
                    );
                  }}
                  style={{ backgroundColor: "#4F90C0" }}
                  className="px-4 py-2 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Export PDF
                </button>
              )}
            </div>
          </div>
        </div>

        {loading || filterLoading ? (
          <div className="p-12 text-center">
            <div
              className="w-12 h-12 border-4 rounded-full animate-spin mx-auto mb-4"
              style={{ borderColor: "#4F90C0", borderTopColor: "transparent" }}
            ></div>
            <p className="text-gray-600">
              Loading {responseTimeFilter === "all" ? "active" : "resolved"}{" "}
              calls...
            </p>
          </div>
        ) : sortedData.length === 0 ? (
          <div className="p-12 text-center">
            <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-4" />
            <p className="text-gray-600">
              {responseTimeFilter === "all"
                ? "No active calls at the moment"
                : "No resolved calls found for this filter"}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Location
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Room
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Type
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Station
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Time Logged
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    {responseTimeFilter === "all"
                      ? "Wait Time"
                      : "Response Time"}
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {sortedData.map((call) => {
                  return (
                    <tr key={call.id}>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <div
                            className={`w-2 h-2 rounded-full mr-2 ${
                              call.priority === "HIGH" ||
                              call.priority === "CRITICAL"
                                ? "bg-red-500"
                                : "bg-gray-400"
                            }`}
                          ></div>
                          <span className="text-sm font-medium text-gray-900">
                            {call.port?.portId || call.portId}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {call.room?.roomNumber || "N/A"}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {typeof (call.room?.roomType as any) === "object"
                          ? (call.room?.roomType as any)?.name ||
                            (call.room?.roomType as any)?.code ||
                            "N/A"
                          : call.room?.roomType || "N/A"}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800 rounded-full">
                          {call.station?.name || "N/A"}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {formatTimestamp(call.timestamp)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-1 text-xs font-medium rounded-full ${
                            call.status === "PENDING"
                              ? "bg-yellow-100 text-yellow-800"
                              : call.status === "IN_PROGRESS"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-green-100 text-green-800"
                          }`}
                        >
                          {call.status === "PENDING"
                            ? "In Progress"
                            : call.status === "IN_PROGRESS"
                            ? "In Progress"
                            : "Resolved"}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {responseTimeFilter === "all" ? (
                          <div
                            className={`px-3 py-1 rounded-lg text-sm font-medium flex items-center gap-1 ${getWaitTimeColor(
                              call.timestamp
                            )}`}
                          >
                            <Clock className="w-3 h-3" />
                            {formatWaitTime(call.timestamp)}
                          </div>
                        ) : (
                          <div className="px-3 py-1 rounded-lg text-sm font-medium flex items-center gap-1 bg-green-100 text-green-800">
                            <Clock className="w-3 h-3" />
                            {call.responseTimeSeconds !== null &&
                            call.responseTimeSeconds !== undefined
                              ? `${Math.floor(
                                  call.responseTimeSeconds / 60
                                )} min ${call.responseTimeSeconds % 60} sec`
                              : "N/A"}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="p-4 border-t border-gray-200 flex justify-between items-center text-sm text-gray-600">
          <span>
            Showing {sortedData.length}{" "}
            {responseTimeFilter === "all" ? "active" : "resolved"} call
            {sortedData.length !== 1 ? "s" : ""}
          </span>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-red-500"></div>
              <span>Urgent</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-gray-400"></div>
              <span>Normal</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OverviewDashboard;
