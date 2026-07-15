import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { Bell, Clock, Download, Activity, CheckCircle, Search, Pencil, AlertTriangle } from "lucide-react";
import EscalationModal from "./EscalationModal";
import { useAuth } from "../../auth/hooks/useAuth";
import { apiService } from "../../../services/api";
import { websocketService } from "../../../services/websocket";
import type {
  CallEvent,
  DashboardFilters,
  WebSocketMessage,
} from "../../../types";
import { exportOverviewToExcel } from "../../../utils/excelExport";
import { generateAllCharts } from "../../../utils/chartGenerator";
import { exportTableToPDF } from "../../../utils/pdfExport";
import { useShiftTimings } from "../../../hooks/useShiftTimings";
import { useTableSort } from "../../../hooks/useTableSort";
import { formatRoom } from "../../../utils/formatRoom";
import { UniversalDropdown } from "../../../components/UniversalDropdown";

interface OverviewDashboardProps {
  realTimeData?: CallEvent[];
}

const OverviewDashboard: React.FC<OverviewDashboardProps> = () => {
  const { user } = useAuth();
  const { getCurrentShift, getShiftTimingDisplay: getShiftTiming } =
    useShiftTimings();

  const [filteredData, setFilteredData] = useState<CallEvent[]>([]);
  const [filters, setFilters] = useState<DashboardFilters>({
    responseTimeFilter: "all",
  });
  const [selectedShiftFilter, setSelectedShiftFilter] = useState<string>("all");
  const shiftFilterOptions = [
    { label: "All Shifts", value: "all" },
    { label: "Morning", value: "MORNING" },
    { label: "Evening", value: "EVENING" },
    { label: "Night", value: "NIGHT" },
  ];
  const [dateRangePreset, setDateRangePreset] = useState<
    "current" | "24h" | "7d" | "30d" | "custom"
  >("current");
  const [stats, setStats] = useState({
    activeCalls: 0,
    totalCalls: 0,
    avgResponseTime: 0,
    completionRate: 0,
    onTimeCallsCount: 0,
  });
  const [perUserMetrics, setPerUserMetrics] = useState<
    Array<{ userId: string | null; userName: string; avgResponseTimeSeconds: number; callCount: number }>
  >([]);
  const [responseTimeThreshold, setResponseTimeThreshold] = useState(300);
  const [loading, setLoading] = useState(true);
  const [filterLoading, setFilterLoading] = useState(false);
  const [selectedRooms, setSelectedRooms] = useState<string[]>([]);
  const [allRooms, setAllRooms] = useState<string[]>([]);
  const [now, setNow] = useState<Date>(new Date());
  const [callMap, setCallMap] = useState<Map<string, CallEvent>>(new Map());
  const [searchQuery, setSearchQuery] = useState("");
  const [editingRemarks, setEditingRemarks] = useState<Record<string, string>>({});
  const [savingRemarks, setSavingRemarks] = useState<Record<string, boolean>>({});
  const [isEditingRemarks, setIsEditingRemarks] = useState<Record<string, boolean>>({});
  const [escalationModalOpen, setEscalationModalOpen] = useState(false);
  const [escalationCallEvent, setEscalationCallEvent] = useState<CallEvent | null>(null);
  const [nurses, setNurses] = useState<Array<{ id: string; name: string }>>([]);
  const [outlierThreshold, setOutlierThreshold] = useState(300);
  const [escalationRefresh, setEscalationRefresh] = useState(0);

  const activeFilter = filters.responseTimeFilter || "all";
  const handleFilterChange = (value: string) => {
    setFilters((prev) => ({ ...prev, responseTimeFilter: value as typeof activeFilter }));
  };

  // Track previous filter to detect changes
  const prevFilterRef = useRef<string>(activeFilter);

  // Update date range based on preset
  useEffect(() => {
    if (dateRangePreset === "current") {
      setFilters((prev) => {
        const { dateRange: _, ...rest } = prev;
        return rest;
      });
      return;
    }

    const now = new Date();
    let start: Date;

    switch (dateRangePreset) {
      case "24h":
        start = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        break;
      case "7d":
        start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case "30d":
        start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      default:
        return;
    }

    setFilters((prev) => ({
      ...prev,
      dateRange: {
        start: start.toISOString().split("T")[0],
        end: now.toISOString().split("T")[0],
      },
    }));
  }, [dateRangePreset]);

  // Fetch all rooms on mount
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

    // Fetch outlier threshold and nurses for escalation
    const fetchEscalationData = async () => {
      try {
        const [thresholdRes, nursesRes] = await Promise.all([
          apiService.getOutlierThreshold(),
          apiService.getUsers({ role: "SNI" }),
        ]);
        if (thresholdRes?.threshold) {
          setOutlierThreshold(thresholdRes.threshold);
        }
        setNurses((nursesRes.users || []).map((u: any) => ({ id: u.id, name: u.name })));
      } catch (err) {
        console.error("Error fetching escalation data:", err);
      }
    };
    fetchEscalationData();
  }, []);

  // Fetch dashboard data
  useEffect(() => {
    const fetchData = async (): Promise<void> => {
      try {
        const currentFilter = filters.responseTimeFilter || "all";
        const isFilterChange =
          prevFilterRef.current !== currentFilter && !loading;
        if (loading) {
          setLoading(true);
        } else if (isFilterChange) {
          setFilterLoading(true);
        }
        prevFilterRef.current = currentFilter;

        const queryFilters: any = {
          ...filters,
        };

        // Add shift filter
        if (selectedShiftFilter !== "all") {
          queryFilters.shift = selectedShiftFilter;
        }

        // Add station filter for SNI
        if (user?.role === "SNI" && user.stationAssignments?.[0]) {
          queryFilters.stationId = [user.stationAssignments[0].stationId];
        }

        const response = await apiService.getOverview(queryFilters);
        setStats((prev) => ({
          ...prev,
          ...response.stats,
          onTimeCallsCount:
            (response.stats as any).onTimeCallsCount ?? prev.onTimeCallsCount,
        }));

        setFilteredData(response.activeCalls);

        // Set per-user metrics
        if ((response as any).perUserMetrics) {
          setPerUserMetrics((response as any).perUserMetrics);
        }

        // Set response time threshold from backend config
        if ((response as any).config?.responseTimeThreshold) {
          setResponseTimeThreshold((response as any).config.responseTimeThreshold);
        }

        if (currentFilter === "all") {
          const newMap = new Map<string, CallEvent>();
          response.activeCalls.forEach((call) => {
            if (call.status === "PENDING" || call.status === "IN_PROGRESS") {
              newMap.set(call.id, call);
            }
          });
          setCallMap(newMap);
        } else {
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
    if ((filters.responseTimeFilter || "all") === "all") {
      const interval = setInterval(fetchData, 30000);
      return () => clearInterval(interval);
    }
  }, [filters, user, escalationRefresh]);

  // WebSocket real-time updates
  useEffect(() => {
    if ((filters.responseTimeFilter || "all") !== "all") {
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

      const wsFilters: DashboardFilters = {
        responseTimeFilter: "all",
        dateRange: filters.dateRange,
      };
      if (user?.role === "SNI" && user.stationAssignments?.[0]) {
        wsFilters.stationId = [user.stationAssignments[0].stationId];
      }

      if (!isActive) {
        setCallMap((prevMap) => {
          const newMap = new Map(prevMap);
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
      }

      apiService
        .getOverview(wsFilters)
        .then((response) => {
          if (!isMounted) return;

          setStats((prev) => ({
            ...prev,
            ...response.stats,
            onTimeCallsCount:
              (response.stats as any).onTimeCallsCount ?? prev.onTimeCallsCount,
          }));
          setFilteredData(response.activeCalls);

          if ((response as any).perUserMetrics) {
            setPerUserMetrics((response as any).perUserMetrics);
          }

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

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [filters.responseTimeFilter, filters.dateRange, user]);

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

  // Tick "now" every second
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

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

  const formatWaitTime = useCallback(
    (timestamp: string): string => {
      const callTime = new Date(timestamp);
      let diffMs = now.getTime() - callTime.getTime();
      if (Number.isNaN(callTime.getTime())) return "0:00";
      if (diffMs < 0) diffMs = 0;
      const diffMins = Math.floor(diffMs / 60000);
      const diffSecs = Math.floor((diffMs % 60000) / 1000);
      return `${diffMins}:${diffSecs.toString().padStart(2, "0")}`;
    },
    [now],
  );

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

  const getLocationLabel = useCallback((call: CallEvent): string => {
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
  }, []);

  const handleSaveRemark = useCallback(async (eventId: string) => {
    const remark = editingRemarks[eventId]?.trim();
    if (!remark) return;
    setSavingRemarks((prev) => ({ ...prev, [eventId]: true }));
    try {
      await apiService.updateRemarks(eventId, remark);
      setFilteredData((prev) =>
        prev.map((call) =>
          call.id === eventId ? { ...call, remarks: remark } : call,
        ),
      );
      setCallMap((prevMap) => {
        const newMap = new Map(prevMap);
        const call = newMap.get(eventId);
        if (call) {
          newMap.set(eventId, { ...call, remarks: remark });
        }
        return newMap;
      });
      setEditingRemarks((prev) => {
        const next = { ...prev };
        delete next[eventId];
        return next;
      });
      setIsEditingRemarks((prev) => {
        const next = { ...prev };
        delete next[eventId];
        return next;
      });
    } catch (err) {
      console.error("Failed to save remark:", err);
    } finally {
      setSavingRemarks((prev) => ({ ...prev, [eventId]: false }));
    }
  }, [editingRemarks]);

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
    if (activeFilter === "all") {
      if (
        activeCallsList.length > 0 &&
        activeCallsList.every((c) => c.status === "PENDING" || c.status === "IN_PROGRESS")
      ) {
        const merged = [...activeCallsList];
        const activeIds = new Set(activeCallsList.map((c) => c.id));
        filteredData
          .filter((c) => !activeIds.has(c.id))
          .forEach((c) => merged.push(c));
        return merged.sort(
          (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
        );
      }
      return [...filteredData].sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
      );
    } else {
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
  }, [activeCallsList, filteredData, activeFilter, stats.activeCalls]);

  // Locally filtered displayed data with all filters
  const displayedData = useMemo(() => {
    let data = sortedData;

    // Room filter
    if (selectedRooms.length > 0) {
      data = data.filter((call) =>
        call.room?.roomNumber && selectedRooms.includes(call.room.roomNumber)
      );
    }

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      data = data.filter((call) =>
        getLocationLabel(call).toLowerCase().includes(q) ||
        (call.room?.roomNumber || "").toLowerCase().includes(q) ||
        (call.station?.name || "").toLowerCase().includes(q) ||
        (call.deviceId || "").toLowerCase().includes(q) ||
        (typeof (call.room?.roomType as any) === "object"
          ? ((call.room?.roomType as any)?.name || (call.room?.roomType as any)?.code || "")
          : call.room?.roomType || ""
        ).toLowerCase().includes(q) ||
        (call.remarks || "").toLowerCase().includes(q)
      );
    }

    return data;
  }, [sortedData, selectedRooms, searchQuery]);

  // Dynamically calculated stats based on selected room filter
  const displayedStats = useMemo(() => {
    if (selectedRooms.length === 0) {
      return {
        activeCalls: Number(stats.activeCalls || 0),
        totalCalls: Number(stats.totalCalls || 0),
        avgResponseTime: Number(stats.avgResponseTime || 0),
        completionRate: Number(stats.completionRate || 0),
        onTimeCallsCount: Number(stats.onTimeCallsCount || 0),
      };
    }

    const roomCalls = displayedData;

    const activeCallsCountVal = roomCalls.filter(
      (call) => call.status === "PENDING" || call.status === "IN_PROGRESS"
    ).length;

    const totalCalls = roomCalls.length;

    const resolvedCalls = roomCalls.filter(
      (call) => call.status === "RESOLVED"
    );

    const onTimeCalls = resolvedCalls.filter(
      (call) =>
        call.responseTimeSeconds !== null &&
        call.responseTimeSeconds !== undefined &&
        call.responseTimeSeconds <= responseTimeThreshold
    ).length;

    // Average includes ALL resolved calls
    const validResolvedCalls = resolvedCalls.filter(
      (call) =>
        call.responseTimeSeconds !== null &&
        call.responseTimeSeconds !== undefined
    );

    const totalResponseTime = validResolvedCalls.reduce(
      (acc, call) => acc + (call.responseTimeSeconds || 0),
      0
    );

    const avgResponseTime = validResolvedCalls.length > 0
      ? Math.round(((totalResponseTime / validResolvedCalls.length) / 60) * 10) / 10
      : 0;

    const completionRate = totalCalls > 0
      ? (resolvedCalls.length / totalCalls) * 100
      : 0;

    return {
      activeCalls: activeCallsCountVal,
      totalCalls,
      avgResponseTime,
      completionRate,
      onTimeCallsCount: onTimeCalls,
    };
  }, [displayedData, selectedRooms, stats, responseTimeThreshold]);

  const activeCallsCount = useMemo(() => {
    return displayedStats.activeCalls;
  }, [displayedStats.activeCalls]);

  // Add wait time seconds for sorting
  const dataWithWaitTime = useMemo(() => {
    return displayedData.map((call) => ({
      ...call,
      waitTimeSeconds:
        call.status === "PENDING" || call.status === "IN_PROGRESS"
          ? (now.getTime() - new Date(call.timestamp).getTime()) / 1000
          : (call.responseTimeSeconds ?? 0),
    }));
  }, [displayedData, now]);

  const { sortedData: tableSortedData, handleSort, getSortIcon } =
    useTableSort(dataWithWaitTime, { key: "waitTimeSeconds", direction: "desc" }, "overview-table");

  const responseTimeFilters = [
    { label: "All Responses", value: "all" as const },
    { label: "Less than 3 mins", value: "less3" as const },
    { label: "3-5 mins", value: "3to5" as const },
    { label: "5-10 mins", value: "5to10" as const },
    { label: "More than 10 mins", value: "more10" as const },
  ];

  // Get shift incharge name for a call
  const getShiftInchargeName = useCallback((call: CallEvent): string => {
    return call.loggedByUser?.name || call.assignedNurseName || "";
  }, []);

  return (
    <div className="ncs-page space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Overview Dashboard
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Real-time monitoring of hospital call activities
          </p>
        </div>

        <div className="flex items-center gap-3 self-stretch sm:self-auto justify-between sm:justify-start">
          <div className="ncs-card px-5 py-2.5 text-center">
            <div className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              Current Shift
            </div>
            <div className="text-sm font-bold mt-0.5 text-slate-900">
              {getShiftTiming(currentShift)}
            </div>
          </div>

          <div className="text-right">
            <div className="text-lg font-bold text-slate-900 tabular-nums">
              {currentTime}
            </div>
            <div className="text-xs font-medium text-slate-400 mt-0.5">{currentDate}</div>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {/* Active Calls Card */}
        <div className="ncs-card p-5 flex flex-col justify-between relative overflow-hidden group min-h-[140px]">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-500">Active Calls</p>
              <p className="text-3xl font-bold text-red-600 mb-1">{activeCallsCount}</p>
            </div>
            <div className="p-3 text-red-500"><Bell className="w-6 h-6" /></div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-50 flex items-center justify-between text-xs text-slate-500">
            <span>Immediate attention</span>
            <span className="font-semibold text-red-600 bg-red-50 px-2 py-0.5 rounded-full">Urgent</span>
          </div>
        </div>

        {/* Total Calls Card */}
        <div className="ncs-card p-5 flex flex-col justify-between relative overflow-hidden group min-h-[140px]">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-500">Total Calls</p>
              <p className="text-3xl font-bold text-blue-600">{displayedStats.totalCalls}</p>
            </div>
            <div className="p-3 text-blue-500"><Activity className="w-6 h-6" /></div>
          </div>
          <div className="mt-4 pt-2 border-t border-slate-100 flex items-center gap-3">
            <span className="text-xs text-gray-600">{currentShift} Shift</span>
            <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-1 py-1 rounded-full text-center">
              {getShiftTiming(currentShift)}
            </span>
          </div>
        </div>

        {/* Avg Response Time Card */}
        <div className="ncs-card p-5 flex flex-col justify-between relative overflow-hidden group min-h-[140px]">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-500">Avg Response</p>
              <p className="text-3xl font-bold text-emerald-600">
                {displayedStats.avgResponseTime.toFixed(1)}
                <span className="text-sm ml-1">min</span>
              </p>
            </div>
            <div className="p-3 text-emerald-500"><Clock className="w-6 h-6" /></div>
          </div>
          <div className="mt-2 pt-3 border-t border-slate-50 flex items-center justify-between text-xs text-slate-500">
            <span>Average timing</span>
            <span className="font-semibold text-emerald-600 bg-emerald-50 px-1 py-0.5 rounded-full text-center">
              Target {'<'} {responseTimeThreshold >= 60 ? `${Math.floor(responseTimeThreshold / 60)}m` : `${responseTimeThreshold}s`}
            </span>
          </div>
        </div>

        {/* Completion Rate Card */}
        <div className="ncs-card p-5 flex flex-col justify-between relative overflow-hidden group min-h-[140px]">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-500">Completion Rate</p>
              <p className="text-3xl font-bold text-purple-600">
                {displayedStats.completionRate.toFixed(0)}%
              </p>
            </div>
            <div className="p-3 text-purple-500"><CheckCircle className="w-6 h-6" /></div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-50 flex items-center justify-between text-xs text-slate-500">
            <span>
              {displayedStats.totalCalls > 0
                ? `${Math.round((displayedStats.completionRate / 100) * displayedStats.totalCalls)} / ${displayedStats.totalCalls} resolved`
                : "No calls today"}
            </span>
          </div>
        </div>

        {/* On-Time Calls Card */}
        <div className="ncs-card p-5 flex flex-col justify-between relative overflow-hidden group min-h-[140px]">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-500">On-Time Calls %</p>
              <p className="text-3xl font-bold text-indigo-600">
                {displayedStats.totalCalls > 0
                  ? ((displayedStats.onTimeCallsCount / displayedStats.totalCalls) * 100).toFixed(1)
                  : "0.0"}
                %
              </p>
            </div>
            <div className="p-3 text-indigo-500"><Activity className="w-6 h-6" /></div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-50 flex items-center justify-between text-xs text-slate-500">
            <span>Within {Math.floor(responseTimeThreshold / 60)} minutes</span>
            <span className="font-semibold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
              {displayedStats.onTimeCallsCount} calls
            </span>
          </div>
        </div>
      </div>

      {/* Per-User Metrics */}
      {perUserMetrics.length > 0 && (
        <div className="ncs-card p-4">
          <h3 className="text-sm font-bold text-slate-700 mb-3">Per-User Avg Response Time</h3>
          <div className="flex flex-wrap gap-3">
            {perUserMetrics.map((m) => (
              <div key={m.userId} className="flex items-center gap-2 bg-slate-50 rounded-lg px-3 py-2 border border-slate-100">
                <span className="text-xs font-semibold text-slate-700">{m.userName}</span>
                <span className="text-xs font-bold text-emerald-600">
                  {(m.avgResponseTimeSeconds / 60).toFixed(1)}m
                </span>
                <span className="text-[10px] text-slate-400">({m.callCount} calls)</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search Bar */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type="text"
          placeholder="Search location, room, ward..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="h-[42px] w-full rounded-xl border border-slate-200 pl-9 pr-4 py-2 text-sm text-slate-700 outline-none focus:border-[#4F90C0] focus:ring-2 focus:ring-[#4F90C0]/25"
        />
      </div>

      {/* Active Calls Section */}
      <div className="ncs-panel">
        <div className="ncs-panel-header">
          <div className="flex flex-col gap-4 2xl:flex-row 2xl:items-center 2xl:justify-between">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-slate-900">
                {activeFilter === "all" ? "Active Calls" : "Resolved Calls"}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {activeFilter === "all"
                  ? "Showing all active/pending nurse calls - sorted by latest"
                  : `Showing resolved calls ${responseTimeFilters
                      .find((f) => f.value === activeFilter)
                      ?.label.toLowerCase() || ""} - sorted by timestamp`}
              </p>
            </div>

            <div className="flex w-full flex-col gap-3 2xl:w-auto 2xl:flex-row 2xl:items-center 2xl:justify-end">
              <div className="flex w-full flex-col gap-3 sm:flex-row sm:flex-wrap 2xl:w-auto 2xl:flex-nowrap 2xl:items-center 2xl:justify-end">
                {/* Date Range Preset */}
                <div className="w-full sm:w-44">
                  <select
                    value={dateRangePreset}
                    onChange={(e) => setDateRangePreset(e.target.value as typeof dateRangePreset)}
                    className="w-full"
                  >
                    <option value="current">Current Shift</option>
                    <option value="24h">Last 24 Hours</option>
                    <option value="7d">Last 7 Days</option>
                    <option value="30d">Last 30 Days</option>
                    <option value="custom">Custom Range</option>
                  </select>
                </div>

                {/* Custom Date Range */}
                {dateRangePreset === "custom" && (
                  <>
                    <input
                      type="date"
                      value={filters.dateRange?.start || ""}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          dateRange: {
                            start: e.target.value,
                            end: prev.dateRange?.end || new Date().toISOString().split("T")[0],
                          },
                        }))
                      }
                      className="h-[42px] w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 outline-none focus:border-[#4F90C0] focus:ring-2 focus:ring-[#4F90C0]/25 sm:w-40"
                    />
                    <input
                      type="date"
                      value={filters.dateRange?.end || ""}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          dateRange: {
                            start: prev.dateRange?.start || "",
                            end: e.target.value,
                          },
                        }))
                      }
                      className="h-[42px] w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 outline-none focus:border-[#4F90C0] focus:ring-2 focus:ring-[#4F90C0]/25 sm:w-40"
                    />
                  </>
                )}

                <UniversalDropdown
                  label="Room"
                  items={roomDropdownItems}
                  selected={selectedRooms}
                  onChange={setSelectedRooms}
                  className="w-full sm:w-52"
                />

                {/* Shift Filter */}
                <div className="w-full sm:w-44">
                  <select
                    value={selectedShiftFilter}
                    onChange={(e) => setSelectedShiftFilter(e.target.value)}
                    className="w-full"
                  >
                    {shiftFilterOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </div>

                {/* Response-time Filter */}
                <div className="w-full sm:w-56">
                  <select
                    value={activeFilter}
                    onChange={(e) => handleFilterChange(e.target.value)}
                    className="w-full"
                  >
                    {responseTimeFilters.map((filter) => (
                      <option key={filter.value} value={filter.value}>{filter.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Export buttons - Excel only, no PDF */}
              {(user?.role === "ADMIN" || user?.role === "HON" || user?.role === "HN" || user?.role === "SNI") && (
                <button
                  onClick={() => {
                    const filterLabel =
                      responseTimeFilters.find((f) => f.value === activeFilter)?.label || "All Responses";
                    exportOverviewToExcel(displayedData, filterLabel);
                  }}
                  className="ncs-btn ncs-btn-primary w-full shrink-0 sm:w-auto"
                >
                  <Download className="w-4 h-4" />
                  Export Excel
                </button>
              )}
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
              Loading {activeFilter === "all" ? "active" : "resolved"} calls...
            </p>
          </div>
        ) : tableSortedData.length === 0 ? (
          <div className="py-20 text-center max-w-md mx-auto">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-emerald-50 text-emerald-500 mb-4 shadow-2xs border border-emerald-100/50">
              <CheckCircle className="w-8 h-8 stroke-[1.5]" />
            </div>
            <h3 className="text-base font-bold text-slate-950 mb-1">
              {activeFilter === "all" ? "All Quiet - Excellent!" : "No Records Found"}
            </h3>
            <p className="text-sm text-slate-400">
              {activeFilter === "all"
                ? "There are currently no active/pending nurse calls. All requests have been resolved."
                : "We couldn't find any resolved calls fitting the selected criteria for this shift."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[1200px] w-full border-collapse">
              <thead>
                <tr className="bg-slate-50/75 border-b border-slate-100">
                  {[
                    { key: "room.roomNumber", label: "Room" },
                    { key: "room.roomType", label: "Type" },
                    { key: "station.name", label: "Station" },
                 
                    { key: "timestamp", label: "Time Logged" },
                    { key: "status", label: "Status" },
                    { key: "waitTimeSeconds", label: activeFilter === "all" ? "Wait Time" : "Response Time", sortable: true },
                    ...(user?.role === "SNI" || user?.role === "ADMIN" || user?.role === "HON" || user?.role === "HN" ? [{ key: "remarks", label: "Remarks", sortable: false }] : []),
                  ].map((col) => (
                    <th
                      key={col.key}
                      onClick={() => col.sortable !== false && handleSort(col.key)}
                      className={`px-4 py-4 text-left text-xs font-bold text-slate-500 uppercase tracking-wider ${col.sortable !== false ? "cursor-pointer select-none hover:text-slate-700" : ""}`}
                    >
                      <div className="flex items-center gap-1.5 whitespace-nowrap">
                        {col.label}
                        {col.sortable !== false && getSortIcon(col.key) && (
                          <span className="text-slate-400">{getSortIcon(col.key)}</span>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-100">
                {tableSortedData.map((call) => {
                  // Check if call exceeds threshold for row highlighting
                  const exceedsThreshold =
                    (call.status === "PENDING" || call.status === "IN_PROGRESS")
                      ? (now.getTime() - new Date(call.timestamp).getTime()) / 1000 > responseTimeThreshold
                      : (call.responseTimeSeconds ?? 0) > responseTimeThreshold;

                  const rowClass = exceedsThreshold
                    ? "bg-rose-50/80 border-l-4 border-l-rose-400 hover:bg-rose-100/60 transition-colors duration-150"
                    : "hover:bg-slate-50/40 transition-colors duration-150";

                  return (
                    <tr key={call.id} className={rowClass}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-slate-700">
                        {call.room?.roomNumber ? formatRoom(call.room.roomNumber) : "N/A"}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-500">
                        {typeof (call.room?.roomType as any) === "object"
                          ? (call.room?.roomType as any)?.name || (call.room?.roomType as any)?.code || "N/A"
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
                      <td className="px-6 py-4 whitespace-nowrap">
                        {call.status === "PENDING" || call.status === "IN_PROGRESS" ? (
                          <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shadow-3xs border ${getWaitTimeColor(call.timestamp)}`}>
                            <Clock className="w-3.5 h-3.5" />
                            {formatWaitTime(call.timestamp)}
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-100 shadow-3xs">
                            <Clock className="w-3.5 h-3.5" />
                            {call.responseTimeSeconds !== null && call.responseTimeSeconds !== undefined
                              ? `${Math.floor(call.responseTimeSeconds / 60)}m ${call.responseTimeSeconds % 60}s`
                              : "N/A"}
                          </div>
                        )}
                      </td>
                      {(user?.role === "SNI" || user?.role === "ADMIN" || user?.role === "HON" || user?.role === "HN") && (
                        <td className="px-6 py-4 whitespace-nowrap">
                          {isEditingRemarks[call.id] ? (
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                placeholder="Add remark..."
                                value={editingRemarks[call.id] ?? call.remarks ?? ""}
                                onChange={(e) =>
                                  setEditingRemarks((prev) => ({
                                    ...prev,
                                    [call.id]: e.target.value,
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") handleSaveRemark(call.id);
                                  if (e.key === "Escape") {
                                    setIsEditingRemarks((prev) => {
                                      const next = { ...prev };
                                      delete next[call.id];
                                      return next;
                                    });
                                    setEditingRemarks((prev) => {
                                      const next = { ...prev };
                                      delete next[call.id];
                                      return next;
                                    });
                                  }
                                }}
                                autoFocus
                                className="w-40 px-2 py-1 text-xs border border-blue-300 rounded bg-blue-50 focus:bg-white focus:border-blue-500 outline-none"
                              />
                              <button
                                onClick={() => handleSaveRemark(call.id)}
                                disabled={
                                  savingRemarks[call.id] ||
                                  !(editingRemarks[call.id]?.trim())
                                }
                                className="px-2 py-1 text-xs font-semibold text-white bg-blue-600 rounded hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                              >
                                {savingRemarks[call.id] ? "..." : "Save"}
                              </button>
                              <button
                                onClick={() => {
                                  setIsEditingRemarks((prev) => {
                                    const next = { ...prev };
                                    delete next[call.id];
                                    return next;
                                  });
                                  setEditingRemarks((prev) => {
                                    const next = { ...prev };
                                    delete next[call.id];
                                    return next;
                                  });
                                }}
                                className="px-2 py-1 text-xs font-semibold text-slate-500 bg-slate-100 rounded hover:bg-slate-200 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : call.remarks ? (
                            <div className="flex items-center gap-2 group/remark">
                              <div className="relative">
                                <span className="text-sm text-slate-600 max-w-[180px] truncate block cursor-default">
                                  {call.remarks}
                                </span>
                                <div className="absolute bottom-full left-0 mb-1 hidden group-hover/remark:block z-50">
                                  <div className="bg-gray-900 text-white text-xs rounded-lg px-3 py-2 max-w-xs shadow-lg whitespace-normal break-words">
                                    {call.remarks}
                                    <div className="absolute top-full left-3 -mt-px border-4 border-transparent border-t-gray-900" />
                                  </div>
                                </div>
                              </div>
                              <button
                                onClick={() => {
                                  setIsEditingRemarks((prev) => ({ ...prev, [call.id]: true }));
                                  setEditingRemarks((prev) => ({ ...prev, [call.id]: call.remarks || "" }));
                                }}
                                className="opacity-0 group-hover/remark:opacity-100 p-1 text-slate-400 hover:text-blue-600 transition-opacity cursor-pointer"
                                title="Edit remark"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => {
                                setIsEditingRemarks((prev) => ({ ...prev, [call.id]: true }));
                                setEditingRemarks((prev) => ({ ...prev, [call.id]: "" }));
                              }}
                              className="text-xs text-slate-400 hover:text-blue-600 cursor-pointer flex items-center gap-1"
                            >
                              <Pencil className="w-3 h-3" />
                              Add
                            </button>
                          )}
                        </td>
                      )}
                      {/* Escalate button for HON on outlier calls */}
                      {user?.role === "HON" && call.status === "RESOLVED" &&
                        (call.responseTimeSeconds ?? 0) > outlierThreshold && (
                        <td className="px-6 py-4 whitespace-nowrap">
                          <button
                            onClick={() => {
                              setEscalationCallEvent(call);
                              setEscalationModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 transition-colors cursor-pointer"
                            title="Escalate this outlier call"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Escalate
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="p-4 border-t border-slate-100 flex justify-between items-center text-xs font-semibold text-slate-500 bg-slate-50/10">
          <span>
            Showing {tableSortedData.length}{" "}
            {activeFilter === "all" ? "active" : "resolved"} call
            {tableSortedData.length !== 1 ? "s" : ""}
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
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-rose-300"></div>
              <span>Exceeds Threshold</span>
            </div>
          </div>
        </div>
      </div>

      {/* Escalation Modal */}
      {escalationCallEvent && (
        <EscalationModal
          isOpen={escalationModalOpen}
          onClose={() => {
            setEscalationModalOpen(false);
            setEscalationCallEvent(null);
          }}
          callEvent={escalationCallEvent}
          nurses={nurses}
          outlierThreshold={outlierThreshold}
          onSuccess={() => {
            setEscalationRefresh((prev) => prev + 1);
          }}
        />
      )}
    </div>
  );
};

export default OverviewDashboard;