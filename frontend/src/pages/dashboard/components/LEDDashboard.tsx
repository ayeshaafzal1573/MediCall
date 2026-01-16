import React, { useState, useEffect, useCallback, useRef } from "react";
import { Clock, Activity, CheckCircle, Bell } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../auth/hooks/useAuth";
import { apiService } from "../../../services/api";
import { websocketService } from "../../../services/websocket";
import { Shift } from "../../../types";
import type { CallEvent, WebSocketMessage } from "../../../types";

const LEDDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<string>("");
  const [activeCalls, setActiveCalls] = useState<CallEvent[]>([]);
  const [allCalls, setAllCalls] = useState<CallEvent[]>([]); // Track all calls across all wards
  const [resolvedToday, setResolvedToday] = useState<number>(0);
  const [completionRate, setCompletionRate] = useState<number>(0);
  const [isFullScreen, setIsFullScreen] = useState(true); // Always full screen by default
  const [currentTime, setCurrentTime] = useState(new Date());
  const [loading, setLoading] = useState(true);
  const [callMap, setCallMap] = useState<Map<string, CallEvent>>(new Map());
  const [stations, setStations] = useState<
    Array<{
      id: string;
      name: string;
      floorId: string;
      floor?: { floorNumber: string };
    }>
  >([]);
  const [ledConfig, setLedConfig] = useState<{
    greenThreshold: number;
    orangeThreshold: number;
  }>({ greenThreshold: 5, orangeThreshold: 10 });
  const fetchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastFetchTimeRef = useRef<number>(0);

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
    fetchLEDConfig();
  }, []);

  // Fetch stations and set default tab
  useEffect(() => {
    const fetchStations = async (): Promise<void> => {
      try {
        const response = await apiService.getStations();
        const stationsList = response.stations;
        setStations(stationsList);
        if (stationsList.length > 0 && !activeTab) {
          setActiveTab(stationsList[0].id);
        }
      } catch (error) {
        console.error("Error fetching stations:", error);
      }
    };

    fetchStations();
  }, [user]);

  // Fetch stats for KPI cards
  useEffect(() => {
    const fetchStats = async () => {
      try {
        const filters: any = {};
        if (user?.role === "SHIFT_INCHARGE" && user.stationAssignments?.[0]) {
          filters.stationId = user.stationAssignments[0].stationId;
        }

        const response = await apiService.getOverview(filters);
        setResolvedToday(
          response.stats.totalCallsToday - response.stats.activeCalls
        );
        setCompletionRate(response.stats.completionRate);
      } catch (error) {
        console.error("Error fetching stats:", error);
      }
    };

    fetchStats();
    const interval = setInterval(fetchStats, 30000);
    return () => clearInterval(interval);
  }, [user]);

  // Fetch active calls for all wards (for tab counts)
  useEffect(() => {
    const fetchAllCalls = async (): Promise<void> => {
      try {
        const filters: any = {
          status: "PENDING",
        };

        // For SHIFT_INCHARGE, only get their station
        if (user?.role === "SHIFT_INCHARGE" && user.stationAssignments?.[0]) {
          filters.stationId = user.stationAssignments[0].stationId;
        }

        const response = await apiService.getEvents(filters);

        // Filter only CALL events that are PENDING or IN_PROGRESS
        const calls = response.events.filter(
          (event) =>
            event.eventType === "CALL" &&
            (event.status === "PENDING" || event.status === "IN_PROGRESS")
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

    const fetchActiveCalls = async (): Promise<void> => {
      try {
        setLoading(true);
        const filters: any = {
          status: "PENDING",
        };

        // Filter by station
        if (activeTab) {
          filters.stationId = activeTab;
        }

        // For SHIFT_INCHARGE, ensure we only get their station
        if (user?.role === "SHIFT_INCHARGE" && user.stationAssignments?.[0]) {
          filters.stationId = user.stationAssignments[0].stationId;
        }

        const response = await apiService.getEvents(filters);

        // Filter only CALL events that are PENDING or IN_PROGRESS
        const calls = response.events.filter(
          (event) =>
            event.eventType === "CALL" &&
            (event.status === "PENDING" || event.status === "IN_PROGRESS")
        );

        // Update call map
        // The useEffect that filters callMap will update activeCalls automatically
        const newMap = new Map<string, CallEvent>();
        calls.forEach((call) => {
          newMap.set(call.id, call);
        });
        setCallMap(newMap);
        // Don't set activeCalls directly - let the useEffect handle it from callMap
      } catch (error) {
        console.error("Error fetching active calls:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchActiveCalls();
    // Add fallback polling every 10 seconds as backup if WebSocket misses messages
    // This ensures updates even if WebSocket is unreliable
    const interval = setInterval(fetchActiveCalls, 10000);
    return () => {
      clearInterval(interval);
      if (fetchTimeoutRef.current) {
        clearTimeout(fetchTimeoutRef.current);
      }
    };
  }, [activeTab, user]);

  // WebSocket real-time updates for call events and KPI stats
  useEffect(() => {
    if (!activeTab) return;

    const handleMQTTMessage = (message: WebSocketMessage): void => {
      if (message.type !== "MQTT_MESSAGE" || !message.topicInfo) return;

      const { type, deviceId, unitNum } = message.topicInfo;

      // Only process event messages (CALL/RESET)
      if (type !== "event") return;

      const data = message.data || {};
      const status = data.s;
      const isActive = status === 1;

      // When a call is reset (status=0), remove it from active calls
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

        // Fetch active calls immediately to update callMap (callMap already updated above, but refresh to ensure sync)
        const filters: any = { status: "PENDING" };
        if (activeTab) filters.stationId = activeTab;
        if (user?.role === "SHIFT_INCHARGE" && user.stationAssignments?.[0]) {
          filters.stationId = user.stationAssignments[0].stationId;
        }
        
        // Refresh active calls immediately (callMap already has the call removed, but fetch to ensure sync)
        // Add retry logic for reliability
        const fetchWithRetry = (retryCount = 0) => {
          apiService
            .getEvents(filters)
            .then((response) => {
              const calls = response.events.filter(
                (event) =>
                  event.eventType === "CALL" &&
                  (event.status === "PENDING" || event.status === "IN_PROGRESS")
              );
              
              // Update call map to ensure it's in sync
              setCallMap((prevMap) => {
                const newMap = new Map(prevMap);
                // Clear and rebuild from fresh API data
                newMap.clear();
                calls.forEach((call) => {
                  newMap.set(call.id, call);
                });
                return newMap;
              });
            })
            .catch((error) => {
              console.error("Error fetching active calls on reset:", error);
              // Retry up to 2 times with exponential backoff
              if (retryCount < 2) {
                setTimeout(() => {
                  fetchWithRetry(retryCount + 1);
                }, 500 * (retryCount + 1));
              }
            });
        };
        
        fetchWithRetry();

        // Fetch stats and all calls in background (don't block UI update)
        Promise.all([
          // Fetch stats for KPI cards
          (async () => {
            const statsFilters: any = {};
            if (user?.role === "SHIFT_INCHARGE" && user.stationAssignments?.[0]) {
              statsFilters.stationId = user.stationAssignments[0].stationId;
            }
            return await apiService.getOverview(statsFilters);
          })(),
          // Fetch all calls for tab counts
          (async () => {
            const allFilters: any = { status: "PENDING" };
            if (user?.role === "SHIFT_INCHARGE" && user.stationAssignments?.[0]) {
              allFilters.stationId = user.stationAssignments[0].stationId;
            }
            const response = await apiService.getEvents(allFilters);
            return response.events.filter(
              (event) =>
                event.eventType === "CALL" &&
                (event.status === "PENDING" || event.status === "IN_PROGRESS")
            );
          })(),
        ])
          .then(([statsResponse, allCallsList]) => {
            setResolvedToday(
              statsResponse.stats.totalCallsToday - statsResponse.stats.activeCalls
            );
            setCompletionRate(statsResponse.stats.completionRate);
            setAllCalls(allCallsList);
          })
          .catch(console.error);
      } else {
        // New call - fetch active calls FIRST and update immediately, then fetch stats in background
        // This ensures event cards update instantly while KPI cards update shortly after
        // Add debouncing to prevent too many rapid API calls
        const now = Date.now();
        const timeSinceLastFetch = now - lastFetchTimeRef.current;
        const debounceDelay = 300; // 300ms debounce
        
        // Clear any pending fetch
        if (fetchTimeoutRef.current) {
          clearTimeout(fetchTimeoutRef.current);
        }
        
        const fetchActiveCalls = () => {
          lastFetchTimeRef.current = Date.now();
          const filters: any = { status: "PENDING" };
          if (activeTab) filters.stationId = activeTab;
          if (user?.role === "SHIFT_INCHARGE" && user.stationAssignments?.[0]) {
            filters.stationId = user.stationAssignments[0].stationId;
          }
          
          // Fetch active calls immediately and update callMap right away
          // Add retry logic for reliability
          const fetchWithRetry = (retryCount = 0) => {
            apiService
              .getEvents(filters)
              .then((response) => {
                const calls = response.events.filter(
                  (event) =>
                    event.eventType === "CALL" &&
                    (event.status === "PENDING" || event.status === "IN_PROGRESS")
                );
                
                // Update call map IMMEDIATELY for real-time display (don't wait for stats)
                setCallMap((prevMap) => {
                  const newMap = new Map(prevMap);
                  calls.forEach((call) => {
                    newMap.set(call.id, call);
                  });
                  return newMap;
                });
              })
              .catch((error) => {
                console.error("Error fetching active calls:", error);
                // Retry up to 2 times with exponential backoff
                if (retryCount < 2) {
                  setTimeout(() => {
                    fetchWithRetry(retryCount + 1);
                  }, 500 * (retryCount + 1));
                }
              });
          };
          
          fetchWithRetry();
        };
        
        // Debounce rapid calls, but ensure we fetch eventually
        if (timeSinceLastFetch < debounceDelay) {
          fetchTimeoutRef.current = setTimeout(fetchActiveCalls, debounceDelay - timeSinceLastFetch);
        } else {
          fetchActiveCalls();
        }

        // Fetch stats and all calls in background (don't block UI update)
        Promise.all([
          // Fetch stats for KPI cards
          (async () => {
            const statsFilters: any = {};
            if (user?.role === "SHIFT_INCHARGE" && user.stationAssignments?.[0]) {
              statsFilters.stationId = user.stationAssignments[0].stationId;
            }
            return await apiService.getOverview(statsFilters);
          })(),
          // Fetch all calls for tab counts
          (async () => {
            const allFilters: any = { status: "PENDING" };
            if (user?.role === "SHIFT_INCHARGE" && user.stationAssignments?.[0]) {
              allFilters.stationId = user.stationAssignments[0].stationId;
            }
            const response = await apiService.getEvents(allFilters);
            return response.events.filter(
              (event) =>
                event.eventType === "CALL" &&
                (event.status === "PENDING" || event.status === "IN_PROGRESS")
            );
          })(),
        ])
          .then(([statsResponse, allCallsList]) => {
            // Update stats for KPI cards
            setResolvedToday(
              statsResponse.stats.totalCallsToday - statsResponse.stats.activeCalls
            );
            setCompletionRate(statsResponse.stats.completionRate);

            // Update all calls for tab counts
            setAllCalls(allCallsList);
          })
          .catch((error) => {
            console.error("Error fetching stats:", error);
          });
      }
    };

    const unsubscribe = websocketService.on("MQTT_MESSAGE", handleMQTTMessage);
    return () => {
      unsubscribe();
    };
  }, [activeTab, user]);

  // Use callMap for real-time display
  useEffect(() => {
    const calls = Array.from(callMap.values()).filter((call) => {
      // Filter by station
      if (activeTab && call.stationId !== activeTab) return false;
      if (user?.role === "SHIFT_INCHARGE" && user.stationAssignments?.[0]) {
        if (call.stationId !== user.stationAssignments[0].stationId)
          return false;
      }
      return (
        call.eventType === "CALL" &&
        (call.status === "PENDING" || call.status === "IN_PROGRESS")
      );
    });
    setActiveCalls(calls);
  }, [callMap, activeTab, user]);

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

  // Format device display - display room type as received from backend
  const formatDeviceDisplay = useCallback((call: CallEvent) => {
    const portId = call.port?.portId || call.portId || "";
    // Get room number from call.room or nested call.port.device.room
    const roomNumber =
      call.room?.roomNumber ||
      (call as any).port?.device?.room?.roomNumber ||
      "";
    const portType = call.port?.portType === "TOILET" ? "T" : "B";
    // Get room type name as received from backend (no short term mapping)
    const roomType = call.room?.roomType || (call as any).port?.device?.room?.roomType;
    let roomTypeName = "Room";
    
    if (roomType) {
      // Use name if available, otherwise use code, otherwise use shortName as fallback
      roomTypeName = (roomType as any)?.name || 
                     (roomType as any)?.code?.replace(/_/g, " ") || 
                     (roomType as any)?.shortName || 
                     "Room";
    }
    
    return {
      portId,
      roomNumber,
      portType,
      roomTypeName,
    };
  }, []);

  // Format duration
  const formatTime = useCallback((seconds: number): string => {
    if (!seconds || seconds < 0) return "0:00";
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  }, []);

  // Calculate duration in seconds
  const getCallDuration = useCallback(
    (call: CallEvent): number => {
      const callTime = new Date(call.timestamp);
      return Math.floor((currentTime.getTime() - callTime.getTime()) / 1000);
    },
    [currentTime]
  );

  // Get priority color based on LED Indicator Config thresholds
  // Toilet calls ALWAYS show red indicator (HIGH PRIORITY)
  const getPriorityColor = useCallback(
    (call: CallEvent, duration: number): string => {
      // Toilets are always red (HIGH PRIORITY)
      if (call.port?.portType === "TOILET" || call.priority === "HIGH") {
        return "bg-red-500";
      }
      const minutes = Math.floor(duration / 60);
      if (minutes <= ledConfig.greenThreshold) return "bg-green-500";
      if (minutes <= ledConfig.orangeThreshold) return "bg-orange-500";
      return "bg-red-500";
    },
    [ledConfig]
  );

  // Get urgency badge color
  const getUrgencyBadgeColor = useCallback(
    (call: CallEvent, duration: number): string => {
      // Toilets get orange badge (HIGH PRIORITY)
      if (call.port?.portType === "TOILET" || call.priority === "HIGH") {
        return "bg-orange-100 text-orange-800";
      }
      const minutes = Math.floor(duration / 60);
      if (minutes <= ledConfig.greenThreshold) return "bg-green-100 text-green-800";
      if (minutes <= ledConfig.orangeThreshold) return "bg-orange-100 text-orange-800";
      return "bg-red-100 text-red-800";
    },
    [ledConfig]
  );

  const currentShift = getCurrentShift();
  const currentStation = stations.find((s) => s.id === activeTab);

  // Get active call count per station (use allCalls to show counts for all wards)
  const getStationCallCount = useCallback(
    (stationId: string): number => {
      return allCalls.filter((call) => call.stationId === stationId).length;
    },
    [allCalls]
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

          {/* Center: Nurse Call Monitor */}
          <div className="text-center">
            <div className="text-xl font-bold text-gray-900">
              Nurse Call Monitor
            </div>
          </div>

          {/* Right: TIMER (without "TIMER" text) */}
          <div className="text-right">
            <div className="text-xl font-bold text-gray-900">
              {currentTime.toLocaleTimeString("en-US", { hour12: false })}
            </div>
            <div className="text-xs text-gray-400">
              Ctrl+S to exit
            </div>
          </div>
        </div>
      </div>

      {/* KPI Cards - Increased size */}
      <div className="px-6 py-4">
        <div className="grid grid-cols-3 gap-4 mb-4 max-w-2xl mx-auto">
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
        </div>

        {/* Ward Selector Tabs */}
        {stations.length > 1 && (
          <div className="flex gap-2 mb-4">
            {stations.map((station) => {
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
                  className={`px-4 py-2 rounded-lg font-semibold transition-all cursor-pointer shadow-sm text-sm ${
                    activeTab === station.id
                      ? "text-white shadow-lg"
                      : "bg-white text-gray-700 hover:bg-gray-100"
                  }`}
                >
                  {station.name}
                  <span
                    className={`ml-2 px-2 py-0.5 rounded-full text-xs font-bold ${
                      activeTab === station.id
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
          <div className="grid grid-cols-5 gap-3">
            {activeCalls
              .sort((a, b) => {
                // Toilet calls ALWAYS come first, regardless of timestamp or priority
                // Use portId prefix as primary check (always available and reliable)
                // Format: "T-201" = Toilet, "B-201" = Bed
                const aPortId = (a.port?.portId || a.portId || "").toUpperCase().trim();
                const bPortId = (b.port?.portId || b.portId || "").toUpperCase().trim();
                const aIsToilet = aPortId.startsWith("T-");
                const bIsToilet = bPortId.startsWith("T-");
                
                // Toilet calls always come first
                if (aIsToilet && !bIsToilet) return -1; // Toilet before Bed
                if (!aIsToilet && bIsToilet) return 1;  // Bed after Toilet
                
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
                (Array(Math.max(0, 15 - activeCalls.length))
                  .fill(null)
                  .map((_, i) => ({ id: `empty-${i}`, isEmpty: true })) as any)
              )
              .slice(0, 15) // Show exactly 15 cards
              .map((call: any) => {
                if (call.isEmpty) {
                  return (
                    <div
                      key={call.id}
                      className="bg-white rounded-lg p-4 border border-gray-200 opacity-0"
                      style={{ minHeight: "140px" }}
                    >
                      {/* Empty placeholder */}
                    </div>
                  );
                }

                const display = formatDeviceDisplay(call);
                const callDuration = getCallDuration(call);
                const priorityColor = getPriorityColor(call, callDuration);
                const minutes = Math.floor(callDuration / 60);
                const totalSeconds = callDuration;
                
                // Calculate progress bar percentage based on configurable thresholds from database
                // Green: 0 to greenThreshold, Orange: greenThreshold to orangeThreshold, Red: >= orangeThreshold
                let progressPercent = 0;
                if (call.port?.portType === "TOILET" || call.priority === "HIGH") {
                  // Toilets always show full red
                  progressPercent = 100;
                } else {
                  // For beds, calculate based on configurable thresholds
                  if (minutes < ledConfig.greenThreshold) {
                    // Green: 0 to greenThreshold minutes
                    const greenRangeSeconds = ledConfig.greenThreshold * 60;
                    progressPercent = (totalSeconds / greenRangeSeconds) * 33;
                  } else if (minutes < ledConfig.orangeThreshold) {
                    // Orange: greenThreshold to orangeThreshold minutes
                    const greenRangeSeconds = ledConfig.greenThreshold * 60;
                    const orangeRangeSeconds = (ledConfig.orangeThreshold - ledConfig.greenThreshold) * 60;
                    const secondsInOrange = totalSeconds - greenRangeSeconds;
                    progressPercent = 33 + (secondsInOrange / orangeRangeSeconds) * 33;
                  } else {
                    // Red: >= orangeThreshold minutes
                    const orangeRangeSeconds = ledConfig.orangeThreshold * 60;
                    const secondsInRed = totalSeconds - orangeRangeSeconds;
                    progressPercent = 66 + Math.min((secondsInRed / orangeRangeSeconds) * 34, 34);
                  }
                  progressPercent = Math.min(progressPercent, 100);
                }

                return (
                  <div
                    key={call.id}
                    className="relative bg-white rounded-lg p-4 shadow-sm border border-gray-200 hover:shadow-md transition-all"
                    style={{ minHeight: "140px" }}
                  >
                    {/* Indicator Dot (top-right) */}
                    <div
                      className={`absolute top-3 right-3 w-3 h-3 rounded-full ${priorityColor} animate-pulse`}
                    ></div>

                    {/* Port ID and Room Type on same line - blue color matching Ward button */}
                    <div className="text-lg font-bold mb-3" style={{ color: "#4F90C0" }}>
                      {display.portId} {display.roomTypeName}
                    </div>

                    {/* Duration with progress bar */}
                    <div className="mb-3">
                      <div className="flex justify-between items-center mb-1.5">
                        <span className="text-xs text-gray-500">Duration</span>
                        <span className="text-lg font-bold text-gray-900">
                          {formatTime(callDuration)}
                        </span>
                      </div>
                      {/* Progress Bar */}
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full transition-all ${priorityColor}`}
                          style={{ width: `${progressPercent}%` }}
                        ></div>
                      </div>
                    </div>

                    {/* Timer (Call Time) */}
                    <div className="flex items-center gap-1.5 text-xs text-gray-500">
                      <Clock className="w-3.5 h-3.5" />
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
              No active calls in {currentStation?.name || "this station"}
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
