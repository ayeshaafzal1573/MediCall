import React, { useState, useEffect, useCallback, useRef } from "react";
import { Clock, Activity, CheckCircle, Bell } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/hooks/useAuth";
import { apiService } from "../../../services/api";
import { websocketService } from "../../../services/websocket";
import { useShiftTimings } from "../../../hooks/useShiftTimings";
import type { CallEvent, WebSocketMessage } from "../../../types";

const LEDDashboard: React.FC = () => {
  const { user } = useAuth();
  const { getCurrentShift, getShiftTimingDisplay: getShiftTiming } =
    useShiftTimings();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<string>("");
  const [activeCalls, setActiveCalls] = useState<CallEvent[]>([]);
  const [allCalls, setAllCalls] = useState<CallEvent[]>([]); // Track all calls across all wards
  const [resolvedToday, setResolvedToday] = useState<number>(0);
  const [completionRate, setCompletionRate] = useState<number>(0);
  const [onTimePercent, setOnTimePercent] = useState<number>(0);
  const [responseTimeThreshold, setResponseTimeThreshold] = useState<number>(300);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [loading, setLoading] = useState(true);
  const [callMap, setCallMap] = useState<Map<string, CallEvent>>(new Map());
  const [stations, setStations] = useState<
    Array<{
      id: string;
      name: string;
      floorId?: string;
      floor?: { floorNumber: string };
    }>
  >([]);
  const [floors, setFloors] = useState<
    Array<{
      id: string;
      name: string;
      floorNumber: string;
    }>
  >([]);
  const [viewMode, setViewMode] = useState<string>("ward");
  const [activeFloorId, setActiveFloorId] = useState<string>("");
  const [ledConfig, setLedConfig] = useState<{
    greenThreshold: number;
    orangeThreshold: number;
  }>({ greenThreshold: 5, orangeThreshold: 10 });
  const [notificationConfig, setNotificationConfig] = useState<any>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stopTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevActiveCallsCount = useRef<number>(0);

  const applyKpiStats = useCallback((stats: any) => {
    const totalCalls = Number(stats?.totalCallsToday ?? stats?.totalCalls ?? 0);
    const activeCount = Number(stats?.activeCalls ?? 0);
    const rate = Number(stats?.completionRate ?? 0);
    const onTimeCount = Number(stats?.onTimeCallsCount ?? 0);
    const resolvedCount = Math.max(0, totalCalls - activeCount);

    setResolvedToday(resolvedCount);
    setCompletionRate(Number.isFinite(rate) ? rate : 0);
    setOnTimePercent(resolvedCount > 0 ? Math.round((onTimeCount / resolvedCount) * 100) : 0);
  }, []);

  // Update current time every second
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Keyboard shortcut: Ctrl+S to exit full screen (navigate to overview)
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

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        navigate("/dashboard/overview");
      }
    };

    document.addEventListener("keydown", handleKeyPress);
    return () => {
      document.removeEventListener("keydown", handleKeyPress);
    };
  }, [navigate]);

  // Fetch LED Indicator Config
  useEffect(() => {
    const fetchLEDConfig = async () => {
      try {
        const response = await apiService.getActiveLEDIndicatorConfig();
        if (response.config) {
          setLedConfig({
            greenThreshold: response.config.greenThreshold || 5,
            orangeThreshold: response.config.orangeThreshold || 10,
          });
        }
      } catch (error) {
        console.error("Error fetching LED indicator config:", error);
      }
    };

    const fetchNotificationConfig = async () => {
      try {
        const config = await apiService.getNotificationConfig();
        setNotificationConfig(config);
      } catch (error) {
        console.error("Error fetching notification config:", error);
      }
    };

    fetchLEDConfig();
    fetchNotificationConfig();
  }, []);

  // Fetch view mode, stations, floors and set default tab
  useEffect(() => {
    const fetchData = async (): Promise<void> => {
      try {
        // Fetch view mode
        let currentViewMode = "ward";
        try {
          const viewModeResponse = await apiService.getLEDDashboardViewMode();
          currentViewMode = viewModeResponse.viewMode || "ward";
        } catch {
          // Default to ward-wise
        }
        setViewMode(currentViewMode);

        // Fetch stations
        const stationsResponse = await apiService.getStations();
        const stationsList = stationsResponse.stations || [];
        setStations(stationsList);

        // Fetch floors
        let floorsList: Array<{ id: string; name: string; floorNumber: string }> = [];
        try {
          const floorsResponse = await apiService.getFloors();
          floorsList = floorsResponse.floors || [];
          setFloors(floorsList);
        } catch {
          // Floors are optional
        }

        // Set default active tab
        if (currentViewMode === "floor" && floorsList.length > 0) {
          setActiveFloorId(floorsList[0].id);
          // Filter stations for this floor
          const floorStations = stationsList.filter(
            (s: any) => s.floorId === floorsList[0].id
          );
          if (floorStations.length > 0) {
            setActiveTab(floorStations[0].id);
          }
        } else if (stationsList.length > 0 && !activeTab) {
          setActiveTab(stationsList[0].id);
        }
      } catch (error) {
        console.error("Error fetching data:", error);
      }
    };

    fetchData();
  }, [user]);

  // Fetch stats for KPI cards
  useEffect(() => {
    const fetchStats = async () => {
      try {
        const filters: any = {};
        // If a specific ward tab is selected (and user is not SNI restricted), filter by it
        if (activeTab) {
          const isRestricted = user?.role === "SNI" && user.stationAssignments?.[0];
          if (!isRestricted) {
            filters.stationId = activeTab;
          }
        }
        if (user?.role === "SNI" && user.stationAssignments?.[0]) {
          filters.stationId = user.stationAssignments[0].stationId;
        }

        const response = await apiService.getOverview(filters);
        applyKpiStats(response.stats);
        // Update response time threshold from config
        if ((response as any).config?.responseTimeThreshold) {
          setResponseTimeThreshold((response as any).config.responseTimeThreshold);
        }
      } catch (error) {
        console.error("Error fetching stats:", error);
      }
    };

    fetchStats();
    const interval = setInterval(fetchStats, 30000);
    return () => clearInterval(interval);
  }, [user, activeTab, applyKpiStats]);

  // Fetch active calls for all wards (for tab counts)
  useEffect(() => {
    const fetchAllCalls = async (): Promise<void> => {
      try {
        const filters: any = {
          status: "PENDING",
        };

        // For SNI, only get their station
        if (user?.role === "SNI" && user.stationAssignments?.[0]) {
          filters.stationId = user.stationAssignments[0].stationId;
        }

        const response = await apiService.getEvents(filters);

        // Filter only CALL events that are PENDING or IN_PROGRESS
        const calls = response.events.filter(
          (event) =>
            event.eventType === "CALL" &&
            (event.status === "PENDING" || event.status === "IN_PROGRESS"),
        );

        setAllCalls(calls);
      } catch (error) {
        console.error("Error fetching all calls:", error);
      }
    };

    fetchAllCalls();
    // Refresh every 30 seconds
    const interval = setInterval(fetchAllCalls, 30000);
    return () => clearInterval(interval);
  }, [user]);

  // Fetch active calls for the selected ward
  useEffect(() => {
    if (!activeTab) return;

    const fetchActiveCalls = async (isInitial = false): Promise<void> => {
      try {
        if (isInitial) setLoading(true);
        const filters: any = {
          status: "PENDING",
        };

        // Filter by station
        if (activeTab) {
          filters.stationId = activeTab;
        }

        // For SNI, ensure we only get their station
        if (user?.role === "SNI" && user.stationAssignments?.[0]) {
          filters.stationId = user.stationAssignments[0].stationId;
        }

        const response = await apiService.getEvents(filters);

        // Filter only CALL events that are PENDING or IN_PROGRESS
        const calls = response.events.filter(
          (event) =>
            event.eventType === "CALL" &&
            (event.status === "PENDING" || event.status === "IN_PROGRESS"),
        );

        // Update call map
        const newMap = new Map<string, CallEvent>();
        calls.forEach((call) => {
          newMap.set(call.id, call);
        });
        setCallMap(newMap);
      } catch (error) {
        console.error("Error fetching active calls:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchActiveCalls(callMap.size === 0);
    // Add fallback polling every 60 seconds as backup (SILENT)
    const interval = setInterval(() => fetchActiveCalls(false), 60000);
    return () => {
      clearInterval(interval);
    };
  }, [activeTab, user]);

  // WebSocket real-time updates for call events and KPI stats
  useEffect(() => {
    if (!activeTab) return;

    // Track if component is mounted
    let isMounted = true;

    const handleMQTTMessage = (message: WebSocketMessage): void => {
      if (!isMounted) return;
      if (message.type !== "MQTT_MESSAGE" || !message.topicInfo) return;

      const { type, deviceId, unitNum } = message.topicInfo;

      // Only process event messages (CALL/RESET)
      if (type !== "event") return;

      const data = message.data || {};
      const status = data.s;
      const isActive = status === 1;

      console.log(
        `[LED] MQTT Event: device=${deviceId}, unit=${unitNum}, status=${status}, isActive=${isActive}`,
      );

      // Prepare filters
      const filters: any = { status: "PENDING" };
      if (activeTab) filters.stationId = activeTab;
      if (user?.role === "SNI" && user.stationAssignments?.[0]) {
        filters.stationId = user.stationAssignments[0].stationId;
      }

      const statsFilters: any = {};
      // If a specific ward tab is selected (and user is not SNI restricted), filter by it
      if (activeTab) {
        const isRestricted = user?.role === "SNI" && user.stationAssignments?.[0];
        if (!isRestricted) {
          statsFilters.stationId = activeTab;
        }
      }
      if (user?.role === "SNI" && user.stationAssignments?.[0]) {
        statsFilters.stationId = user.stationAssignments[0].stationId;
      }

      const allFilters: any = { status: "PENDING" };
      if (user?.role === "SNI" && user.stationAssignments?.[0]) {
        allFilters.stationId = user.stationAssignments[0].stationId;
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
              console.log(`[LED] Removed call ${id} from map`);
              break;
            }
          }
          return newMap;
        });
      }

      // Single batched API call for all data - NO DELAY (Node.js already delayed the broadcast)
      Promise.all([
        apiService.getEvents(filters),
        apiService.getOverview(statsFilters),
        apiService.getEvents(allFilters),
      ])
        .then(([eventsResponse, statsResponse, allEventsResponse]) => {
          if (!isMounted) return;

          const calls = eventsResponse.events.filter(
            (event) =>
              event.eventType === "CALL" &&
              (event.status === "PENDING" || event.status === "IN_PROGRESS"),
          );

          console.log(
            `[LED] API response: ${calls.length} active calls for current tab`,
          );

          // Update call map
          const newMap = new Map<string, CallEvent>();
          calls.forEach((call) => {
            const dedupKey = `${call.deviceId}-${call.port?.portNumber ?? ''}`;
            const existing = newMap.get(dedupKey);
            if (!existing) {
              newMap.set(dedupKey, call);
            } else {
              // Prefer the record with a non‑null mqttTopic (MQTT source of truth)
              if (!existing.mqttTopic && call.mqttTopic) {
                newMap.set(dedupKey, call);
              }
            }
          });
          // Store the map keyed by dedupKey but expose as CallEvent map for the component
          setCallMap(newMap);

          // Update stats
          applyKpiStats(statsResponse.stats);

          // Update all calls
          const allCallsList = allEventsResponse.events.filter(
            (event) =>
              event.eventType === "CALL" &&
              (event.status === "PENDING" || event.status === "IN_PROGRESS"),
          );
          setAllCalls(allCallsList);
        })
        .catch((error) => {
          console.error("[LED] Error fetching call data:", error);
        });
    };

    const unsubscribe = websocketService.on("MQTT_MESSAGE", handleMQTTMessage);

    console.log(
      `[LED] WebSocket listener attached, total listeners: ${websocketService.getListenerCount(
        "MQTT_MESSAGE",
      )}`,
    );

    return () => {
      isMounted = false;
      unsubscribe();
      console.log(
        `[LED] WebSocket listener cleaned up, remaining: ${websocketService.getListenerCount(
          "MQTT_MESSAGE",
        )}`,
      );
    };
  }, [activeTab, user, applyKpiStats]);


  // Audio Logic
  const stopNotificationAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (stopTimeoutRef.current) {
      clearTimeout(stopTimeoutRef.current);
      stopTimeoutRef.current = null;
    }
  }, []);

  const playNotificationAudio = useCallback(() => {
    if (!notificationConfig) return;

    const tunePath = notificationConfig.useCustomTune
      ? notificationConfig.customTunePath
      : notificationConfig.defaultTunePath;

    if (!tunePath) return;

    // Resolve full URL for uploaded files
    const fullPath = tunePath.startsWith('http')
      ? tunePath
      : tunePath.startsWith('/public')
        ? `${apiService.baseUrl}${tunePath}`
        : tunePath;

    // If already playing this tune, don't restart (keeps loop stable).
    if (audioRef.current && audioRef.current.src === fullPath) {
      if (audioRef.current.paused) {
        audioRef.current.play().catch((err) => {
          console.error("Audio play failed:", err);
        });
      }
      return;
    }

    // Stop any previous audio
    if (stopTimeoutRef.current) clearTimeout(stopTimeoutRef.current);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }

    const audio = new Audio(fullPath);
    // Force loop mode always: keep ringing until ALL calls are resolved.
    audio.loop = true;
    audioRef.current = audio;

    audio.play().catch((err) => console.error("Audio play failed:", err));
    console.log("[LED] Audio playing in permanent loop until all calls are resolved.");
  }, [notificationConfig]);

  useEffect(() => {
    const calls = Array.from(callMap.values()).filter((call) => {
      // Filter by station
      if (activeTab && call.stationId !== activeTab) return false;
      if (user?.role === "SNI" && user.stationAssignments?.[0]) {
        if (call.stationId !== user.stationAssignments[0].stationId) return false;
      }
      return (
        call.eventType === "CALL" &&
        (call.status === "PENDING" || call.status === "IN_PROGRESS")
      );
    });

    const dedupedCalls = Array.from(
      calls.reduce((map, call) => {
        // Use portId as dedup key; prefer entry with mqttTopic if available
        const key = call.portId || call.id;
        const existing = map.get(key);
        if (!existing) {
          map.set(key, call);
        } else if (!existing.mqttTopic && call.mqttTopic) {
          // Replace with MQTT-enabled call
          map.set(key, call);
        }
        return map;
      }, new Map<string, any>()).values()
    );

    // Check if we should play audio
    const currentCount = dedupedCalls.length;

    // Start (or resume) audio whenever there is at least one active call.
    // This guarantees the tune doesn't stop until resolved, even if the first play attempt failed.
    if (currentCount > 0 && notificationConfig) {
      playNotificationAudio();
    }

    // If no more calls, stop audio immediately
    if (currentCount === 0 && audioRef.current) {
      stopNotificationAudio();
    }

    prevActiveCallsCount.current = currentCount;
    setActiveCalls(dedupedCalls);
  }, [callMap, activeTab, user, notificationConfig, playNotificationAudio, stopNotificationAudio]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      stopNotificationAudio();
    };
  }, [stopNotificationAudio]);

  // Format device display - display room type as received from backend
  const formatDeviceDisplay = useCallback((call: CallEvent) => {
    const portId = call.port?.portId || call.portId || "";
    // Get room number from call.room or nested call.port.device.room
    const roomNumber =
      call.room?.roomNumber ||
      (call as any).port?.device?.room?.roomNumber ||
      "";
    const portType = call.port?.portType === "TOILET" ? "T" : "B";
    const portDisplayName = call.port?.displayName || "";
    const roomDisplayName =
      call.room?.displayName || (call as any).port?.device?.room?.displayName;
    const roomShortName =
      call.room?.shortName || (call as any).port?.device?.room?.shortName;
    // Get room type name as received from backend (no short term mapping)
    const roomType =
      call.room?.roomType || (call as any).port?.device?.room?.roomType;
    let roomTypeName = "Room";

    if (roomType) {
      // Use name if available, otherwise use code, otherwise use shortName as fallback
      roomTypeName =
        (roomType as any)?.name ||
        (roomType as any)?.code?.replace(/_/g, " ") ||
        (roomType as any)?.shortName ||
        "Room";
    }

    // Bed number comes from the port's portNumber (each port on a device represents a bed)
    const bedNumber =
      call.port?.portNumber ??
      (call as any).port?.device?.ports?.find(
        (p: any) => p.portId === portId,
      )?.portNumber;

    return {
      portId,
      roomNumber,
      portType,
      portDisplayName,
      roomDisplayName,
      roomShortName,
      roomTypeName,
      bedNumber,
    };
  }, []);

  // Format duration
  const formatTime = useCallback((seconds: number): string => {
    if (!seconds || seconds < 0) return "0:00";

    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    if (hrs > 0) {
      return `${hrs}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
    }

    return `${mins}:${secs.toString().padStart(2, "0")}`;
  }, []);

  // Calculate duration in seconds
  const getCallDuration = useCallback(
    (call: CallEvent): number => {
      const callTime = new Date(call.timestamp);
      return Math.floor((currentTime.getTime() - callTime.getTime()) / 1000);
    },
    [currentTime],
  );

  // Get priority color based on LED Indicator Config thresholds
  // Uses seconds-based comparison: 0 to greenThreshold minutes = green, >greenThreshold to orangeThreshold = orange, >orangeThreshold = red
  const getPriorityColor = useCallback(
    (call: CallEvent, duration: number): string => {
      const greenThresholdSeconds = ledConfig.greenThreshold * 60;
      const orangeThresholdSeconds = ledConfig.orangeThreshold * 60;
      if (duration <= greenThresholdSeconds) return "bg-green-500";
      if (duration <= orangeThresholdSeconds) return "bg-orange-500";
      return "bg-red-500";
    },
    [ledConfig],
  );

  // Get urgency badge color based on LED Indicator Config thresholds (seconds-based)
  const getUrgencyBadgeColor = useCallback(
    (call: CallEvent, duration: number): string => {
      const greenThresholdSeconds = ledConfig.greenThreshold * 60;
      const orangeThresholdSeconds = ledConfig.orangeThreshold * 60;
      if (duration <= greenThresholdSeconds)
        return "bg-green-100 text-green-800";
      if (duration <= orangeThresholdSeconds)
        return "bg-orange-100 text-orange-800";
      return "bg-red-100 text-red-800";
    },
    [ledConfig],
  );

  const currentShift = getCurrentShift();
  const currentStation = stations.find((s) => s.id === activeTab);

  // Get active call count per station (use allCalls to show counts for all wards)
  const getStationCallCount = useCallback(
    (stationId: string): number => {
      return allCalls.filter((call) => call.stationId === stationId).length;
    },
    [allCalls],
  );

  // Main LED Display Component
  const LEDDisplay = () => (
    <div className="min-h-screen bg-gray-50">
      {/* Top Header */}
      <div className="bg-white shadow-sm border-b border-gray-200 px-6 py-3">
        <div className="flex justify-between items-center">
          {/* Left: SHIFT (without "Shift" text) */}
          <div>
            <div className="text-lg font-semibold text-gray-900">
              {currentShift}
            </div>
            <div className="text-xs text-gray-500">
              {getShiftTiming(currentShift)}
            </div>
          </div>

          {/* Center: Nurse Call Monitor + Ward Name for HN */}
          <div className="text-center">
            <div className="text-xl font-bold text-gray-900">
              Nurse Call Monitor
            </div>
            {(user?.role === "HN" || user?.role === "SNI") && user?.stationAssignments?.[0] && currentStation && (
              <div className="text-sm font-semibold text-[#4F90C0] mt-0.5">
                {currentStation.name}
              </div>
            )}
            {user?.role === "HON" && (
              <div className="text-sm font-semibold text-[#4F90C0] mt-0.5">
                All Wards
              </div>
            )}
          </div>

          {/* Right: View Mode Toggle + TIMER */}
          <div className="flex items-center gap-4">
            {floors.length > 0 && (
              <div className="flex gap-1 bg-gray-100 rounded-lg p-1">
                <button
                  onClick={() => {
                    setViewMode("ward");
                    setActiveTab(stations[0]?.id || "");
                  }}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${viewMode === "ward"
                    ? "bg-white shadow text-gray-900"
                    : "text-gray-500 hover:text-gray-700"
                    }`}
                >
                  Ward
                </button>
                <button
                  onClick={() => {
                    setViewMode("floor");
                    if (floors.length > 0) {
                      setActiveFloorId(floors[0].id);
                      const floorStations = stations.filter(
                        (s) => s.floorId === floors[0].id
                      );
                      if (floorStations.length > 0) {
                        setActiveTab(floorStations[0].id);
                      }
                    }
                  }}
                  className={`px-3 py-1 text-xs font-semibold rounded-md transition-all cursor-pointer ${viewMode === "floor"
                    ? "bg-white shadow text-gray-900"
                    : "text-gray-500 hover:text-gray-700"
                    }`}
                >
                  Floor
                </button>
              </div>
            )}
            <div className="text-right">
              <div className="text-xl font-bold text-gray-900">
                {currentTime.toLocaleTimeString("en-US", { hour12: false })}
              </div>
              <div className="text-xs text-gray-400">Ctrl+S to exit</div>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Cards - Increased size */}
      <div className="px-6 py-4">
        <div className="grid grid-cols-4 gap-4 mb-4 max-w-3xl mx-auto">
          {/* Active Calls Card */}
          <div className="bg-gradient-to-br from-red-50 to-red-100 rounded-lg p-4 shadow-sm border border-red-200">
            <div className="flex items-center justify-center mb-2.5">
              <div className="flex items-center gap-2 text-red-600">
                <Bell className="w-4 h-4" />
                <span className="text-xs font-semibold uppercase tracking-wide">
                  Active Calls
                </span>
              </div>
            </div>
            <div className="text-3xl font-bold text-red-600 mb-1.5 text-center">
              {allCalls.length}
            </div>
            <div className="text-xs text-red-700 font-medium text-center">
              Require attention
            </div>
          </div>

          {/* Resolved Today Card */}
          <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-4 shadow-sm border border-green-200">
            <div className="flex items-center justify-center mb-2.5">
              <div className="flex items-center gap-2 text-green-600">
                <CheckCircle className="w-4 h-4" />
                <span className="text-xs font-semibold uppercase tracking-wide">
                  Resolved
                </span>
              </div>
            </div>
            <div className="text-3xl font-bold text-green-600 mb-1.5 text-center">
              {resolvedToday}
            </div>
            <div className="text-xs text-green-700 font-medium text-center">
              Today
            </div>
          </div>

          {/* Completion Rate Card */}
          <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-4 shadow-sm border border-blue-200">
            <div className="flex items-center justify-center mb-2.5">
              <div className="flex items-center gap-2 text-blue-600">
                <Activity className="w-4 h-4" />
                <span className="text-xs font-semibold uppercase tracking-wide">
                  Completion
                </span>
              </div>
            </div>
            <div className="text-3xl font-bold text-blue-600 mb-1.5 text-center">
              {completionRate.toFixed(0)}%
            </div>
            <div className="text-xs text-blue-700 font-medium text-center">
              This shift
            </div>
          </div>

          {/* On-Time Calls % Card */}
          <div className="bg-gradient-to-br from-indigo-50 to-indigo-100 rounded-lg p-4 shadow-sm border border-indigo-200">
            <div className="flex items-center justify-center mb-2.5">
              <div className="flex items-center gap-2 text-indigo-600">
                <Clock className="w-4 h-4" />
                <span className="text-xs font-semibold uppercase tracking-wide">
                  On-Time
                </span>
              </div>
            </div>
            <div className="text-3xl font-bold text-indigo-600 mb-1.5 text-center">
              {onTimePercent}%
            </div>
            <div className="text-xs text-indigo-700 font-medium text-center">
              Within {responseTimeThreshold >= 60 ? `${Math.floor(responseTimeThreshold / 60)} min` : `${responseTimeThreshold}s`}
            </div>
          </div>
        </div>

        {/* Ward Selector Tabs */}
        {stations.length > 1 && (
          <>
            {/* Floor tabs (shown in floor view mode) */}
            {viewMode === "floor" && floors.length > 0 && (
              <div className="flex gap-2 mb-3">
                {floors.map((floor) => {
                  const floorStationCount = stations.filter(
                    (s) => s.floorId === floor.id
                  ).length;
                  const floorCallCount = allCalls.filter((call) => {
                    const callStation = stations.find(
                      (s) => s.id === call.stationId
                    );
                    return callStation?.floorId === floor.id;
                  }).length;
                  return (
                    <button
                      key={floor.id}
                      onClick={() => {
                        setActiveFloorId(floor.id);
                        const floorStations = stations.filter(
                          (s) => s.floorId === floor.id
                        );
                        if (floorStations.length > 0) {
                          setActiveTab(floorStations[0].id);
                        }
                      }}
                      style={
                        activeFloorId === floor.id
                          ? { backgroundColor: "#1e40af" }
                          : {}
                      }
                      className={`px-4 py-2 rounded-lg font-semibold transition-all cursor-pointer shadow-sm text-sm ${activeFloorId === floor.id
                        ? "text-white shadow-lg"
                        : "bg-white text-gray-700 hover:bg-gray-100"
                        }`}
                    >
                      {floor.name || `Floor ${floor.floorNumber}`}
                      <span
                        className={`ml-2 px-2 py-0.5 rounded-full text-xs font-bold ${activeFloorId === floor.id
                          ? "bg-white/20 text-white"
                          : "bg-gray-200 text-gray-700"
                          }`}
                      >
                        {floorCallCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Ward/Station tabs */}
            <div className="flex gap-2 mb-4 flex-wrap">
              {stations
                .filter(
                  (station) =>
                    viewMode !== "floor" ||
                    !activeFloorId ||
                    station.floorId === activeFloorId
                )
                .map((station) => {
                  const callCount = getStationCallCount(station.id);
                  return (
                    <button
                      key={station.id}
                      onClick={() => setActiveTab(station.id)}
                      style={
                        activeTab === station.id
                          ? { backgroundColor: "#4F90C0" }
                          : {}
                      }
                      className={`px-4 py-2 rounded-lg font-semibold transition-all cursor-pointer shadow-sm text-sm ${activeTab === station.id
                        ? "text-white shadow-lg"
                        : "bg-white text-gray-700 hover:bg-gray-100"
                        }`}
                    >
                      {station.name}
                      <span
                        className={`ml-2 px-2 py-0.5 rounded-full text-xs font-bold ${activeTab === station.id
                          ? "bg-white/20 text-white"
                          : "bg-gray-200 text-gray-700"
                          }`}
                      >
                        {callCount}
                      </span>
                    </button>
                  );
                })}
            </div>
          </>
        )}

        {/* Calls Grid - Card Layout */}
        {loading ? (
          <div className="flex flex-col items-center justify-center h-64 bg-white rounded-xl shadow-sm">
            <div
              className="w-12 h-12 border-4 rounded-full animate-spin mb-4"
              style={{ borderColor: "#4F90C0", borderTopColor: "transparent" }}
            ></div>
            <p className="text-gray-600">Loading active calls...</p>
          </div>
        ) : activeCalls.length > 0 ? (
          <div className="grid grid-cols-4 gap-4 items-start">
            {activeCalls
              .sort((a, b) => {
                // Toilet calls ALWAYS come first, regardless of timestamp or priority
                // Use portId prefix as primary check (always available and reliable)
                // Format: "T-201" = Toilet, "B-201" = Bed
                const aPortId = (a.port?.portId || a.portId || "")
                  .toUpperCase()
                  .trim();
                const bPortId = (b.port?.portId || b.portId || "")
                  .toUpperCase()
                  .trim();
                const aIsToilet = aPortId.startsWith("T-");
                const bIsToilet = bPortId.startsWith("T-");

                // Toilet calls always come first
                if (aIsToilet && !bIsToilet) return -1; // Toilet before Bed
                if (!aIsToilet && bIsToilet) return 1; // Bed after Toilet

                // Both are same type (both toilets or both beds)
                // Sort by priority first, then by timestamp (newest first)
                const priorityOrder = {
                  HIGH: 0,
                  CRITICAL: 0,
                  NORMAL: 1,
                  LOW: 2,
                };
                const aPriority = priorityOrder[a.priority] ?? 1;
                const bPriority = priorityOrder[b.priority] ?? 1;

                if (aPriority !== bPriority) {
                  return aPriority - bPriority;
                }

                // Same priority: newest first
                return (
                  new Date(b.timestamp).getTime() -
                  new Date(a.timestamp).getTime()
                );
              })
              .concat(
                // Pad with empty cards to show minimum 15 items
                Array(Math.max(0, 15 - activeCalls.length))
                  .fill(null)
                  .map((_, i) => ({ id: `empty-${i}`, isEmpty: true })) as any,
              )
              .slice(0, 15) // Show exactly 15 cards
              .map((call: any) => {
                if (call.isEmpty) {
                  return (
                    <div
                      key={call.id}
                      className="bg-white rounded-xl p-4 border border-gray-200 opacity-0"
                      style={{ minHeight: "155px" }}
                    >
                      {/* Empty placeholder */}
                    </div>
                  );
                }

                const display = formatDeviceDisplay(call);
                const callDuration = getCallDuration(call);
                const priorityColor = getPriorityColor(call, callDuration);
                const totalSeconds = callDuration;

                // Calculate progress bar percentage based on configurable thresholds from database
                const greenRangeSeconds = ledConfig.greenThreshold * 60;
                const orangeRangeSeconds = ledConfig.orangeThreshold * 60;
                let progressPercent = 0;

                if (greenRangeSeconds <= 0) {
                  progressPercent = 33;
                } else if (totalSeconds <= greenRangeSeconds) {
                  progressPercent = (totalSeconds / greenRangeSeconds) * 33;
                } else if (totalSeconds <= orangeRangeSeconds) {
                  const orangeZoneSeconds = orangeRangeSeconds - greenRangeSeconds;
                  const secondsInOrange = totalSeconds - greenRangeSeconds;
                  progressPercent = orangeZoneSeconds > 0
                    ? 33 + (secondsInOrange / orangeZoneSeconds) * 33
                    : 66;
                } else {
                  const secondsInRed = totalSeconds - orangeRangeSeconds;
                  progressPercent = orangeRangeSeconds > 0
                    ? 66 + Math.min((secondsInRed / orangeRangeSeconds) * 34, 34)
                    : 100;
                }
                progressPercent = Math.min(progressPercent, 100);

                return (
                  <div
                    key={call.id}
                    className="relative bg-white rounded-xl p-4 shadow-sm border border-gray-200 hover:shadow-md transition-all h-fit"
                  >
                    {/* Indicator Dot (top-right) */}
                    <div
                      className={`absolute top-4 right-4 w-3.5 h-3.5 rounded-full ${priorityColor} animate-pulse`}
                    ></div>

                    {/* Bed number instead of room number/name */}
                    <div
                      className="text-xl font-bold mb-2 whitespace-normal break-words leading-tight"
                      style={{ color: "#4F90C0" }}
                    >
                      {display.portDisplayName
                        ? display.portDisplayName
                        : display.bedNumber !== undefined && display.bedNumber !== null
                          ? `Bed ${display.bedNumber}`
                          : display.portId || display.roomDisplayName || display.roomShortName || display.roomNumber}
                    </div>

                    {/* Duration with progress bar */}
                    <div className="mb-1.5">
                      <div className="flex justify-between items-center">
                        <span className="text-sm text-gray-500">Duration</span>
                        <span className="text-xl font-bold text-gray-900">
                          {formatTime(callDuration)}
                        </span>
                      </div>
                      {/* Progress Bar */}
                      <div className="w-full bg-gray-200 rounded-full h-2.5">
                        <div
                          className={`h-2.5 rounded-full transition-all ${priorityColor}`}
                          style={{ width: `${progressPercent}%` }}
                        ></div>
                      </div>
                    </div>

                    {/* Timer (Call Time) */}
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                      <Clock className="w-4 h-4" />
                      <span>
                        {new Date(call.timestamp).toLocaleTimeString("en-US", {
                          hour12: false,
                        })}
                      </span>
                    </div>
                  </div>
                );
              })}
          </div>
        ) : (
          /* No Active Calls State */
          <div className="flex flex-col items-center justify-center h-64 bg-white rounded-xl shadow-sm">
            <CheckCircle className="w-16 h-16 mb-4 text-green-500" />
            <div className="text-xl font-bold mb-2 text-gray-800">
              ALL CLEAR
            </div>
            <div className="text-gray-600">
              No Active Calls
            </div>
          </div>
        )}
      </div>
    </div>
  );

  // Always render in full screen mode
  return (
    <div className="fixed inset-0 bg-gray-50 z-50 overflow-y-auto">
      <LEDDisplay />
    </div>
  );
};

export default LEDDashboard;