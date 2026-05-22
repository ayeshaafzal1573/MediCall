import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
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
import { useShiftTimings } from "../../../hooks/useShiftTimings";
import { formatRoom } from "../../../utils/formatRoom";
import { UniversalDropdown } from "../../../components/UniversalDropdown";

interface OverviewDashboardProps {
  realTimeData?: CallEvent[];
}

const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  realTimeData = [],
}) => {
  const { user } = useAuth();
  const { getCurrentShift, getShiftTimingDisplay: getShiftTiming } =
    useShiftTimings();

  const [filteredData, setFilteredData] = useState<CallEvent[]>([]);
  const [responseTimeFilter, setResponseTimeFilter] = useState<
    "all" | "less3" | "3to5" | "5to10" | "more10"
  >("all");
  const [stats, setStats] = useState({
    activeCalls: 0,
    totalCallsToday: 0,
    avgResponseTime: 0,
    completionRate: 0,
    onTimeCallsCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [filterLoading, setFilterLoading] = useState(false);
  const [selectedRooms, setSelectedRooms] = useState<string[]>([]);
  const [allRooms, setAllRooms] = useState<string[]>([]);
  const [now, setNow] = useState<Date>(new Date());
  const [callMap, setCallMap] = useState<Map<string, CallEvent>>(new Map());

  // Track previous filter to detect changes
  const prevFilterRef = useRef<string>(responseTimeFilter);

  // Fetch all rooms on mount to populate the custom multi-select
  useEffect(() => {
    const fetchRooms = async (): Promise<void> => {
      try {
        const response = await apiService.getRooms();
        if (response && response.rooms) {
          const roomNumbers = response.rooms
            .map((r: any) => r.roomNumber)
            .filter(Boolean);
          setAllRooms(Array.from(new Set(roomNumbers)).sort() as string[]);
        }
      } catch (err) {
        console.error("Error fetching rooms:", err);
      }
    };
    fetchRooms();
  }, []);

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
          // We filter rooms client-side to allow multi-choice selection and avoid backend Zod validation failures
        };

        // Add station filter for SNI
        if (user?.role === "SNI" && user.stationAssignments?.[0]) {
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
    if (responseTimeFilter !== "all") {
      setCallMap(new Map());
      return;
    }

    let isMounted = true;

    const handleMQTTMessage = (message: WebSocketMessage): void => {
      if (!isMounted) return;
      if (message.type !== "MQTT_MESSAGE" || !message.topicInfo) return;

      const { type, deviceId, unitNum } = message.topicInfo;

      if (type !== "event") return;

      const data = message.data || {};
      const status = data.s;
      const isActive = status === 1;

      console.log(
        `[Overview] MQTT Event: device=${deviceId}, unit=${unitNum}, status=${status}, isActive=${isActive}`,
      );

      const filters: DashboardFilters = { responseTimeFilter: "all" };
      if (user?.role === "SNI" && user.stationAssignments?.[0]) {
        filters.stationId = user.stationAssignments[0].stationId;
      }

      if (!isActive) {
        // Optimistically remove from UI
        setCallMap((prevMap) => {
          const newMap = new Map(prevMap);
          for (const [id, call] of newMap.entries()) {
            if (
              call.deviceId === deviceId &&
              call.port?.portNumber === unitNum
            ) {
              newMap.delete(id);
              console.log(`[Overview] Removed call ${id} from map`);
              break;
            }
          }
          return newMap;
        });
      }

      // Fetch fresh data - NO DELAY (Node.js already delayed the broadcast)
      apiService
        .getOverview(filters)
        .then((response) => {
          if (!isMounted) return;

          console.log(
            `[Overview] API response: ${response.activeCalls.length} active calls, stats.activeCalls=${response.stats.activeCalls}`,
          );

          setStats(response.stats);
          setFilteredData(response.activeCalls);

          const newMap = new Map<string, CallEvent>();
          response.activeCalls.forEach((call) => {
            if (call.status === "PENDING" || call.status === "IN_PROGRESS") {
              newMap.set(call.id, call);
            }
          });
          setCallMap(newMap);
        })
        .catch((error) => {
          console.error("[Overview] Error fetching data:", error);
        });
    };

    const unsubscribe = websocketService.on("MQTT_MESSAGE", handleMQTTMessage);

    console.log(
      `[Overview] WebSocket listener attached, total listeners: ${websocketService.getListenerCount(
        "MQTT_MESSAGE",
      )}`,
    );

    return () => {
      isMounted = false;
      unsubscribe();
      console.log(
        `[Overview] WebSocket listener cleaned up, remaining: ${websocketService.getListenerCount(
          "MQTT_MESSAGE",
        )}`,
      );
    };
  }, [responseTimeFilter, user]);

  // Derive unique room options from data
  const roomOptions = useMemo(() => {
    const set = new Set<string>();
    filteredData.forEach((call) => {
      if (call.room?.roomNumber) set.add(call.room.roomNumber);
    });
    return Array.from(set).sort();
  }, [filteredData]);

  const roomList = useMemo(() => {
    return allRooms.length > 0 ? allRooms : roomOptions;
  }, [allRooms, roomOptions]);

  const roomDropdownItems = useMemo(
    () =>
      roomList.map((room) => ({
        id: room,
        displayName: `Room ${formatRoom(room)}`,
      })),
    [roomList],
  );

  // Tick "now" every second so wait times update smoothly without refetch
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Format timestamp to local time (fix timezone issue)
  const formatTimestamp = useCallback((timestamp: string): string => {
    const date = new Date(timestamp);
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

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
    [now],
  );

  // Get wait time color
  const getWaitTimeColor = useCallback(
    (timestamp: string): string => {
      const callTime = new Date(timestamp);
      if (Number.isNaN(callTime.getTime())) {
        return "bg-slate-50 text-slate-400 border-slate-200/50";
      }
      const diffMins = Math.max(
        0,
        Math.floor((now.getTime() - callTime.getTime()) / 60000),
      );

      if (diffMins < 3) return "bg-amber-50 text-amber-800 border-amber-100";
      if (diffMins < 5) return "bg-orange-50 text-orange-800 border-orange-100";
      return "bg-rose-50 text-rose-800 border-rose-100 animate-pulse";
    },
    [now],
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
  const sortedData = useMemo(() => {
    if (responseTimeFilter === "all") {
      // For "All Responses", use filteredData (from API) to ensure sync with card
      const activeCallsFromAPI = [...filteredData].filter((call) => {
        return call.status === "PENDING" || call.status === "IN_PROGRESS";
      });

      if (
        activeCallsList.length > 0 &&
        activeCallsList.length === stats.activeCalls &&
        activeCallsList.length === activeCallsFromAPI.length
      ) {
        const allActiveInList = activeCallsList.every(
          (call) => call.status === "PENDING" || call.status === "IN_PROGRESS",
        );
        if (allActiveInList) {
          // Use real-time data
          return [...activeCallsList].sort((a, b) => {
            return (
              new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
            );
          });
        }
      }

      // Default to API data to ensure sync with card
      return activeCallsFromAPI.sort((a, b) => {
        return (
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );
      });
    } else {
      // For resolved calls filters, use filteredData directly
      return [...filteredData]
        .filter((call) => {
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

  // Locally filtered displayed data
  const displayedData = useMemo(() => {
    if (selectedRooms.length === 0) return sortedData;
    return sortedData.filter((call) => {
      return call.room?.roomNumber && selectedRooms.includes(call.room.roomNumber);
    });
  }, [sortedData, selectedRooms]);

  // Dynamically calculated stats based on selected room filter
  const displayedStats = useMemo(() => {
    if (selectedRooms.length === 0) {
      return {
        activeCalls: stats.activeCalls,
        totalCallsToday: stats.totalCallsToday,
        avgResponseTime: stats.avgResponseTime,
        completionRate: stats.completionRate,
        onTimeCallsCount: stats.onTimeCallsCount,
      };
    }

    const roomCalls = filteredData.filter(
      (call) => call.room?.roomNumber && selectedRooms.includes(call.room.roomNumber)
    );

    const activeCallsCountVal = roomCalls.filter(
      (call) => call.status === "PENDING" || call.status === "IN_PROGRESS"
    ).length;

    const totalCalls = roomCalls.length;

    const resolvedCalls = roomCalls.filter(
      (call) => call.status === "RESOLVED"
    );

    const onTimeCalls = resolvedCalls.filter(
      (call) => call.responseTimeSeconds !== null && call.responseTimeSeconds !== undefined && call.responseTimeSeconds < 300
    ).length;

    const totalResponseTime = resolvedCalls.reduce(
      (acc, call) => acc + (call.responseTimeSeconds || 0),
      0
    );

    const avgResponseTime = resolvedCalls.length > 0
      ? (totalResponseTime / resolvedCalls.length) / 60
      : 0;

    const completionRate = totalCalls > 0
      ? (resolvedCalls.length / totalCalls) * 100
      : 0;

    return {
      activeCalls: activeCallsCountVal,
      totalCallsToday: totalCalls,
      avgResponseTime,
      completionRate,
      onTimeCallsCount: onTimeCalls,
    };
  }, [filteredData, selectedRooms, stats]);

  const activeCallsCount = useMemo(() => {
    return displayedStats.activeCalls;
  }, [displayedStats.activeCalls]);

  const responseTimeFilters = [
    { label: "All Responses", value: "all" as const },
    { label: "Less than 3 mins", value: "less3" as const },
    { label: "3-5 mins", value: "3to5" as const },
    { label: "5-10 mins", value: "5to10" as const },
    { label: "More than 10 mins", value: "more10" as const },
  ];

  return (
    <div className="space-y-6 px-6 py-6 bg-slate-50/30 min-h-screen">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Overview Dashboard
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time monitoring of hospital call activities
          </p>
        </div>

        <div className="flex items-center gap-4 sm:gap-6 self-stretch sm:self-auto justify-between sm:justify-start">
          {/* Shift Card */}
          <div className=" border-blue-250 px-5 py-2.5 rounded-2xl text-center shadow-2xs">
            <div className="text-[10px] font-bold tracking-wider text-dark uppercase">
              Current Shift
            </div>
            <div className="text-sm font-bold mt-0.5 text-dark">
              {getShiftTiming(currentShift)}
            </div>
          </div>

          {/* Time */}
          <div className="text-right">
            <div className="text-lg font-bold text-slate-900 tabular-nums">
              {currentTime}
            </div>
            <div className="text-xs font-medium text-slate-400 mt-0.5">{currentDate}</div>
          </div>
        </div>
      </div>

        {/* Summary Cards - aligned with overall UI */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 mb-6 max-w-7xl mx-auto">
          {/* Active Calls Card */}
        <div className=" bg-white rounded-lg shadow p-6 flex flex-col justify-between relative overflow-hidden group">
           
            <div className="flex items-start justify-between">
              <div>
              <p className="text-sm text-gray-600">Active Calls</p>
                <p className="text-3xl font-bold text-red-600 mb-1 ">
                  {activeCallsCount}
                </p>
              </div>
              <div className="p-3 text-red-500  ">
                <Bell className="w-6 h-6" />
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-50 flex items-center justify-between text-xs text-slate-500">
              <span>Immediate attention</span>
              <span className="font-semibold text-red-600 bg-red-50 px-2 py-0.5 rounded-full">Urgent</span>
            </div>
          </div>

          {/* Total Calls Card */}
        <div className="bg-white rounded-lg shadow p-6 flex flex-col justify-between relative overflow-hidden group">
            
            <div className="flex items-start justify-between">
              <div>
              <p className="text-sm text-gray-600">Total Calls</p>
                <p className="text-3xl font-bold text-blue-600 ">
                  {displayedStats.totalCallsToday}
                </p>
              </div>
              <div className="p-3 text-blue-500">
                <Activity className="w-6 h-6" />
              </div>
            </div>
          <div className="mt-4 pt-2 border-t border-slate-100 flex items-center gap-3">

            <span className="text-xs text-gray-600">
              {currentShift} Shift
            </span>

            <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-1 py-1 rounded-full text-center">
              {getShiftTiming(currentShift)}
            </span>

          </div>
        </div>{/* Avg Response Time Card */}
        <div className="bg-white rounded-lg shadow p-6 flex flex-col justify-between relative overflow-hidden group">

          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm text-gray-600">Avg Response</p>
              <p className="text-3xl font-bold text-emerald-600">
                {displayedStats.avgResponseTime.toFixed(1)}
                <span className="text-sm ml-1">min</span>
              </p>
            </div>

            <div className="p-3 text-emerald-500">
              <Clock className="w-6 h-6" />
            </div>
          </div>

          <div className="mt-2 pt-3 border-t border-slate-50 flex items-center justify-between text-xs text-slate-500">
            <span>Average timing</span>
            <span className="font-semibold text-emerald-600 bg-emerald-50 px-1 py-0.5 rounded-full text-center">
              Target &lt; 5m
            </span>
          </div>
        </div>

        {/* Completion Rate Card */}
        <div className="bg-white rounded-lg shadow p-6 flex flex-col justify-between relative overflow-hidden group">

          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm text-gray-600">Completion Rate</p>
              <p className="text-3xl font-bold text-purple-600">
                {displayedStats.completionRate.toFixed(0)}%
              </p>
            </div>

            <div className="p-3 text-purple-500">
              <CheckCircle className="w-6 h-6" />
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-50 flex items-center justify-between text-xs text-slate-500">
            <span>
              {displayedStats.totalCallsToday > 0
                ? `${Math.round(
                  (displayedStats.completionRate / 100) *
                  displayedStats.totalCallsToday
                )} / ${displayedStats.totalCallsToday} resolved`
                : "No calls today"}
            </span>
          </div>
        </div>

        {/* On-Time Calls Card */}
        <div className="bg-white rounded-lg shadow p-6 flex flex-col justify-between relative overflow-hidden group">

          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm text-gray-600">On-Time Calls %</p>
              <p className="text-3xl font-bold text-indigo-600">
                {displayedStats.totalCallsToday > 0
                  ? (
                    (displayedStats.onTimeCallsCount /
                      displayedStats.totalCallsToday) *
                    100
                  ).toFixed(1)
                  : "0.0"}
                %
              </p>
            </div>

            <div className="p-3 text-indigo-500">
              <Activity className="w-6 h-6" />
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-50 flex items-center justify-between text-xs text-slate-500">
            <span>Within 5 minutes</span>

            <span className="font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
              {displayedStats.onTimeCallsCount} calls
            </span>
          </div>
        </div>

       
        

         
        </div>

      {/* Active Calls Section */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-100 bg-slate-50/20">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {responseTimeFilter === "all"
                  ? "Active Calls"
                  : "Resolved Calls"}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {responseTimeFilter === "all"
                  ? "Showing all active/pending nurse calls • Sorted by latest"
                  : `Showing resolved calls ${
                      responseTimeFilters
                        .find((f) => f.value === responseTimeFilter)
                        ?.label.toLowerCase() || ""
                    } • Sorted by timestamp`}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
              <UniversalDropdown
                label="Room"
                items={roomDropdownItems}
                selected={selectedRooms}
                onChange={setSelectedRooms}
                className="w-full sm:w-52"
              />

              {/* Response-time Filter */}
              <div className="w-full sm:w-56">
                <select
                  value={responseTimeFilter}
                  onChange={(e) =>
                    setResponseTimeFilter(
                      e.target.value as typeof responseTimeFilter,
                    )
                  }
                  className="w-full"
                >
                  {responseTimeFilters.map((filter) => (
                    <option key={filter.value} value={filter.value}>
                      {filter.label}
                    </option>
                  ))}
                </select>
              </div>

              {user?.role === "SNI" ? (
                <button
                  onClick={() => {
                    const filterLabel =
                      responseTimeFilters.find(
                        (f) => f.value === responseTimeFilter,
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
                      displayedStats,
                      displayedData,
                      filterLabel,
                      currentShift,
                      currentDate,
                    );
                  }}
                  className="px-4 py-2.5  text-white rounded-xl text-sm font-semibold "
                >
                  <Download className="w-4 h-4" />
                  Export PDF
                </button>
              ) : user?.role === "ADMIN" || user?.role === "HON" || user?.role === "HN" ? (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      const filterLabel =
                        responseTimeFilters.find(
                          (f) => f.value === responseTimeFilter,
                        )?.label || "All Responses";
                      exportOverviewToExcel(displayedData, filterLabel);
                    }}
                    className="px-4 py-2.5 bg-[#4F90C0] text-white rounded-xl text-sm font-semibold shadow-sm hover:shadow hover:-translate-y-0.5 transition-all duration-200 flex items-center gap-2 cursor-pointer border-0"
                  >
                    <Download className="w-4 h-4" />
                    Export Excel
                  </button>
                  <button
                    onClick={() => {
                      const filterLabel =
                        responseTimeFilters.find(
                          (f) => f.value === responseTimeFilter,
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
                        displayedStats,
                        displayedData,
                        filterLabel,
                        currentShift,
                        currentDate,
                      );
                    }}
                    className="px-4 py-2.5 bg-[#4F90C0] hover:bg-[#4F90C0]/90 text-white rounded-xl text-sm font-semibold shadow-sm hover:shadow hover:-translate-y-0.5 transition-all duration-200 flex items-center gap-2 cursor-pointer border-0"
                  >
                    <Download className="w-4 h-4" />
                    Export PDF
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {loading || filterLoading ? (
          <div className="py-24 text-center">
            <div
              className="w-12 h-12 border-4 rounded-full animate-spin mx-auto mb-4"
              style={{ borderColor: "#4F90C0", borderTopColor: "transparent" }}
            ></div>
            <p className="text-sm text-slate-500 font-medium">
              Loading {responseTimeFilter === "all" ? "active" : "resolved"} calls...
            </p>
          </div>
        ) : displayedData.length === 0 ? (
          <div className="py-20 text-center max-w-md mx-auto">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-emerald-50 text-emerald-500 mb-4 shadow-2xs border border-emerald-100/50">
              <CheckCircle className="w-8 h-8 stroke-[1.5]" />
            </div>
            <h3 className="text-base font-bold text-slate-950 mb-1">
              {responseTimeFilter === "all"
                ? "All Quiet • Excellent!"
                : "No Records Found"}
            </h3>
            <p className="text-sm text-slate-400">
              {responseTimeFilter === "all"
                ? "There are currently no active/pending nurse calls. All requests have been resolved."
                : "We couldn't find any resolved calls fitting the selected criteria for this shift."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-slate-50/75 border-b border-slate-100">
                  <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Location
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Room
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Type
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Station
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Time Logged
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-wider">
                    {responseTimeFilter === "all"
                      ? "Wait Time"
                      : "Response Time"}
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-100">
                {displayedData.map((call) => {
                  return (
                    <tr key={call.id} className="hover:bg-slate-50/40 transition-colors duration-150">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <div className="relative flex h-2.5 w-2.5">
                            {(call.priority === "HIGH" || call.priority === "CRITICAL") && (
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                            )}
                            <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                              call.priority === "HIGH" || call.priority === "CRITICAL"
                                ? "bg-red-500"
                                : "bg-slate-400"
                            }`}></span>
                          </div>
                          <span className="text-sm font-semibold text-slate-800 font-mono tracking-tight">
                            {call.port?.portId || call.portId}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-slate-700">
                        {call.room?.roomNumber ? formatRoom(call.room.roomNumber) : "N/A"}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-500">
                        {typeof (call.room?.roomType as any) === "object"
                          ? (call.room?.roomType as any)?.name ||
                            (call.room?.roomType as any)?.code ||
                            "N/A"
                          : call.room?.roomType || "N/A"}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-50 text-slate-600 border border-slate-200/50 shadow-3xs">
                          {call.station?.name || "N/A"}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-400">
                        {formatTimestamp(call.timestamp)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                            call.status === "PENDING"
                              ? "bg-amber-50 text-amber-800 border-amber-100"
                              : call.status === "IN_PROGRESS"
                                ? "bg-blue-50 text-blue-800 border-blue-100"
                                : "bg-emerald-50 text-emerald-800 border-emerald-100"
                          }`}
                        >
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
                      <td className="px-6 py-4 whitespace-nowrap">
                        {responseTimeFilter === "all" ? (
                          <div
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shadow-3xs border ${
                              getWaitTimeColor(call.timestamp)
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5" />
                            {formatWaitTime(call.timestamp)}
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-100 shadow-3xs">
                            <Clock className="w-3.5 h-3.5" />
                            {call.responseTimeSeconds !== null &&
                            call.responseTimeSeconds !== undefined
                              ? `${Math.floor(
                                  call.responseTimeSeconds / 60,
                                )}m ${call.responseTimeSeconds % 60}s`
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

        <div className="p-4 border-t border-slate-100 flex justify-between items-center text-xs font-semibold text-slate-500 bg-slate-50/10">
          <span>
            Showing {displayedData.length}{" "}
            {responseTimeFilter === "all" ? "active" : "resolved"} call
            {displayedData.length !== 1 ? "s" : ""}
          </span>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-red-500 shadow-xs shadow-red-200"></div>
              <span>Urgent Priority</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-slate-400"></div>
              <span>Normal Priority</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OverviewDashboard;
