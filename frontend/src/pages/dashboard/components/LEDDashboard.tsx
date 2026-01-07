import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Maximize2, X, Clock, CheckCircle } from 'lucide-react';
import { useAuth } from '../../auth/hooks/useAuth';
import { apiService } from '../../../services/api';
import { websocketService } from '../../../services/websocket';
import type { CallEvent, Shift, WebSocketMessage } from '../../../types';

const LEDDashboard: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<string>('');
  const [activeCalls, setActiveCalls] = useState<CallEvent[]>([]);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [loading, setLoading] = useState(true);
  const [callMap, setCallMap] = useState<Map<string, CallEvent>>(new Map());
  const [stations, setStations] = useState<Array<{
    id: string;
    name: string;
    floorId: string;
    floor?: { floorNumber: string };
  }>>([]);

  // Update current time every second
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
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
        console.error('Error fetching stations:', error);
      }
    };

    fetchStations();
  }, [user]);

  // Fetch active calls
  useEffect(() => {
    if (!activeTab) return;

    const fetchActiveCalls = async (): Promise<void> => {
      try {
        setLoading(true);
        const filters: any = {
          status: 'PENDING',
        };

        // Filter by station
        if (activeTab) {
          filters.stationId = activeTab;
        }

        // For SHIFT_INCHARGE, ensure we only get their station
        if (user?.role === 'SHIFT_INCHARGE' && user.stationAssignments?.[0]) {
          filters.stationId = user.stationAssignments[0].stationId;
        }

        const response = await apiService.getEvents(filters);
        
        // Filter only CALL events that are PENDING or IN_PROGRESS
        const calls = response.events.filter(
          (event) =>
            event.eventType === 'CALL' &&
            (event.status === 'PENDING' || event.status === 'IN_PROGRESS')
        );

        // Update call map
        const newMap = new Map<string, CallEvent>();
        calls.forEach((call) => {
          newMap.set(call.id, call);
        });
        setCallMap(newMap);
        setActiveCalls(calls);
      } catch (error) {
        console.error('Error fetching active calls:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchActiveCalls();
    // Refresh stats every 30 seconds (calls update via WebSocket)
    const interval = setInterval(fetchActiveCalls, 30000);
    return () => clearInterval(interval);
  }, [activeTab, user]);

  // WebSocket real-time updates for call events
  useEffect(() => {
    if (!activeTab) return;

    const handleMQTTMessage = (message: WebSocketMessage): void => {
      if (message.type !== 'MQTT_MESSAGE' || !message.topicInfo) return;
      
      const { type, deviceId, unitNum } = message.topicInfo;
      
      // Only process event messages (CALL/RESET)
      if (type !== 'event') return;
      
      const data = message.data || {};
      const status = data.s;
      const isActive = status === 1;
      
      // When a call is reset (status=0), remove it from active calls
      if (!isActive) {
        setCallMap((prevMap) => {
          const newMap = new Map(prevMap);
          for (const [id, call] of newMap.entries()) {
            if (call.deviceId === deviceId && call.port?.portNumber === unitNum) {
              newMap.delete(id);
              break;
            }
          }
          return newMap;
        });
      } else {
        // New call - fetch full call details
        setTimeout(() => {
          const filters: any = { status: 'PENDING' };
          if (activeTab) filters.stationId = activeTab;
          if (user?.role === 'SHIFT_INCHARGE' && user.stationAssignments?.[0]) {
            filters.stationId = user.stationAssignments[0].stationId;
          }
          apiService.getEvents(filters).then((response) => {
            const calls = response.events.filter(
              (event) =>
                event.eventType === 'CALL' &&
                (event.status === 'PENDING' || event.status === 'IN_PROGRESS')
            );
            const newMap = new Map<string, CallEvent>();
            calls.forEach((call) => {
              newMap.set(call.id, call);
            });
            setCallMap(newMap);
            setActiveCalls(calls);
          }).catch(console.error);
        }, 500);
      }
    };

    const unsubscribe = websocketService.on('MQTT_MESSAGE', handleMQTTMessage);
    return () => {
      unsubscribe();
    };
  }, [activeTab, user]);

  // Use callMap for real-time display
  useEffect(() => {
    const calls = Array.from(callMap.values()).filter((call) => {
      // Filter by station
      if (activeTab && call.stationId !== activeTab) return false;
      if (user?.role === 'SHIFT_INCHARGE' && user.stationAssignments?.[0]) {
        if (call.stationId !== user.stationAssignments[0].stationId) return false;
      }
      return call.eventType === 'CALL' && (call.status === 'PENDING' || call.status === 'IN_PROGRESS');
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
      return 'MORNING';
    } else if (currentMinutes >= eveningStart && currentMinutes < nightStart) {
      return 'EVENING';
    } else {
      return 'NIGHT';
    }
  }, []);

  // Get shift timing for display
  const getShiftTiming = useCallback((shift: Shift): string => {
    switch (shift) {
      case 'MORNING':
        return '08:30 AM - 02:30 PM';
      case 'EVENING':
        return '02:30 PM - 08:30 PM';
      case 'NIGHT':
        return '08:30 PM - 08:30 AM';
      default:
        return '';
    }
  }, []);

  // Format device display
  const formatDeviceDisplay = useCallback((call: CallEvent) => {
    const portId = call.port?.portId || call.portId;
    const roomNumber = call.room?.roomNumber || '';
    return {
      fullDisplay: `${portId}-${roomNumber}`,
      devicePart: portId,
      roomPart: roomNumber,
    };
  }, []);

  // Format duration
  const formatTime = useCallback((seconds: number): string => {
    if (!seconds || seconds < 0) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }, []);

  // Calculate duration in seconds
  const getCallDuration = useCallback((call: CallEvent): number => {
    const callTime = new Date(call.timestamp);
    return Math.floor((currentTime.getTime() - callTime.getTime()) / 1000);
  }, [currentTime]);

  // Get priority color based on duration
  const getPriorityColor = useCallback((duration: number): string => {
    const minutes = Math.floor(duration / 60);
    if (minutes < 3) return 'bg-yellow-500';
    if (minutes < 5) return 'bg-orange-500';
    return 'bg-red-500';
  }, []);

  // Calculate ward stats
  const calculateWardStats = useCallback(() => {
    const currentShift = getCurrentShift();
    const activeCount = activeCalls.length;
    
    // Get resolved calls for today
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    return {
      activeCount,
      resolvedCount: 0, // Will be calculated from backend if needed
      totalCount: activeCount,
      completionRate: activeCount > 0 ? 0 : 100,
      currentShift,
    };
  }, [activeCalls, getCurrentShift]);

  const wardStats = calculateWardStats();
  const currentShift = getCurrentShift();
  const currentStation = stations.find((s) => s.id === activeTab);

  // Get active call count per station
  const getStationCallCount = useCallback((stationId: string): number => {
    return activeCalls.filter((call) => call.stationId === stationId).length;
  }, [activeCalls]);

  // Main LED Display Component
  const LEDDisplay = () => (
    <div
      className={`bg-white border-4 border-[#0D5A96] rounded-lg p-4 ${
        isFullScreen ? '' : 'min-h-[500px]'
      }`}
    >
      {/* Full Screen Header */}
      {isFullScreen && (
        <div className="sticky top-0 z-10 flex justify-between items-center mb-4 p-4 bg-[#0D5A96] text-white rounded-lg">
          <h1 className="text-3xl font-bold">
            Nurse Call Monitor - {currentStation?.name || 'Loading...'}
          </h1>
          <button
            onClick={() => setIsFullScreen(false)}
            className="flex items-center gap-2 bg-[#EB9606] hover:bg-[#d48805] text-white px-4 py-2 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
            Exit Full Screen
          </button>
        </div>
      )}

      {/* Ward Header */}
      <div className="text-center mb-4">
        <h2 className="text-2xl font-bold text-gray-800 mb-1">
          {currentStation?.name || 'Loading...'}
        </h2>
        <div className="text-gray-600 text-sm">
          <span className="text-red-600 font-bold">{activeCalls.length}</span>{' '}
          Active Calls •{' '}
          <span className="text-green-600 font-bold">
            {wardStats.completionRate}%
          </span>{' '}
          Completion Rate
        </div>
      </div>

      {/* Calls Grid */}
      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
        </div>
      ) : activeCalls.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
          {activeCalls
            .sort((a, b) => {
              // Sort by priority: HIGH (Toilets) first, then NORMAL (Beds)
              // Within same priority, sort by timestamp (newest first)
              const priorityOrder = { HIGH: 0, CRITICAL: 0, NORMAL: 1, LOW: 2 };
              const aPriority = priorityOrder[a.priority] ?? 1;
              const bPriority = priorityOrder[b.priority] ?? 1;
              
              if (aPriority !== bPriority) {
                return aPriority - bPriority;
              }
              
              // Same priority: newest first
              return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
            })
            .map((call, index) => {
            const display = formatDeviceDisplay(call);
            const callDuration = getCallDuration(call);
            const priorityColor = getPriorityColor(callDuration);

            return (
              <div
                key={`${call.id}-${index}`}
                className="relative border-2 border-red-500 rounded-lg p-3 shadow-lg bg-red-50"
              >
                {/* Priority Indicator Dot */}
                <div
                  className={`absolute top-2 right-2 w-3 h-3 rounded-full ${priorityColor}`}
                ></div>

                {/* Main Call Display */}
                <div className="text-center">
                  <div className="text-xl font-bold mb-1 text-gray-800">
                    <span className="text-[#0D5A96]">{display.devicePart}</span>
                    <span className="text-gray-600">-</span>
                    <span className="text-green-600">{display.roomPart}</span>
                  </div>
                  <div className="text-sm text-gray-700 font-semibold mb-2">
                    {call.port?.portType === 'TOILET' ? 'Toilet' : 'Bed'} •{' '}
                    {call.room?.roomType || 'Room'}
                  </div>

                  {/* Duration Display with Progress Bar */}
                  <div className="mb-2">
                    <div className="text-sm font-bold mb-1 font-mono bg-[#EB9600] text-white px-3 py-1 rounded-lg shadow-md">
                      {formatTime(callDuration)}
                    </div>
                    {/* Progress Bar */}
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className={`h-2 rounded-full transition-all ${priorityColor}`}
                        style={{
                          width: `${Math.min((callDuration / 600) * 100, 100)}%`,
                        }}
                      ></div>
                    </div>
                  </div>
                </div>

                {/* Additional Information */}
                <div className="text-center text-xs text-gray-600 space-y-1">
                  <div className="flex items-center justify-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>
                      {new Date(call.timestamp).toLocaleTimeString('en-US', {
                        hour12: false,
                      })}
                    </span>
                  </div>
                  <div className="bg-yellow-100 text-yellow-800 px-2 py-1 rounded-full text-xs font-semibold">
                    {call.status === 'PENDING' ? 'In Progress' : call.status}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* No Active Calls State */
        <div className="flex flex-col items-center justify-center h-64 text-green-600">
          <CheckCircle className="w-16 h-16 mb-4" />
          <div className="text-2xl font-bold mb-2 text-gray-800">ALL CLEAR</div>
          <div className="text-gray-600">
            No active calls in {currentStation?.name || 'this station'}
          </div>
          <div className="text-gray-500 text-sm mt-2">
            {wardStats.currentShift} Shift
          </div>
        </div>
      )}
    </div>
  );

  if (isFullScreen) {
    return (
      <div className="fixed inset-0 bg-white z-40 overflow-y-auto">
        <div className="min-h-screen">
          <LEDDisplay />
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full bg-gray-50 p-3 rounded-xl">
      {/* Header Section */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 p-6 bg-white rounded-lg shadow-lg">
        <div className="mb-4 lg:mb-0">
          <h1 className="text-2xl font-bold text-[#0D5A96] mb-2">
            Nurse Call Monitor
          </h1>
          <div className="flex items-center gap-4 text-gray-600">
            <span className="text-sm">
              Current Time:{' '}
              {currentTime.toLocaleTimeString('en-US', { hour12: false })}
            </span>
            <span className="text-sm">
              {getCurrentShift()} Shift - {getShiftTiming(currentShift)}
            </span>
          </div>
        </div>

        {/* Ward Stats */}
        <div className="flex gap-6 text-gray-700">
          <div className="text-center">
            <div className="text-2xl font-bold text-red-600">
              {wardStats.activeCount}
            </div>
            <div className="text-sm">Active Calls</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-green-600">
              {wardStats.resolvedCount}
            </div>
            <div className="text-sm">Resolved</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-[#0D5A96]">
              {wardStats.completionRate}%
            </div>
            <div className="text-sm">Completion</div>
          </div>
        </div>

        {/* Controls */}
        <div className="flex gap-3 mt-4 lg:mt-0">
          <button
            onClick={() => setIsFullScreen(true)}
            className="flex items-center gap-2 bg-[#EB9606] hover:bg-[#d48805] text-white px-4 py-2 rounded-lg transition-colors cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
            Full Screen
          </button>
        </div>
      </div>

      {/* Tabs for Stations/Wards */}
      {stations.length > 1 && (
        <div className="flex gap-2 mb-6">
          {stations.map((station) => {
            const callCount = getStationCallCount(station.id);
  return (
              <button
                key={station.id}
                onClick={() => setActiveTab(station.id)}
                className={`px-6 py-3 rounded-lg font-semibold transition-all cursor-pointer ${
                  activeTab === station.id
                    ? 'bg-[#0D5A96] text-white shadow-lg'
                    : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                }`}
              >
                {station.name}
                <span
                  className={`ml-2 px-2 py-1 rounded text-xs ${
                    activeTab === station.id
                      ? 'bg-[#0a4a7a] text-white'
                      : 'bg-gray-300 text-gray-700'
                  }`}
                >
                  {callCount}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* LED Display Area */}
      <LEDDisplay />

      {/* Status Bar */}
      <div className="mt-4 p-4 bg-white rounded-lg shadow flex flex-col sm:flex-row justify-between items-center text-sm gap-2">
        <div className="text-gray-700">
          System Status:{' '}
          <span className="text-[#0D5A96] font-semibold">Operational</span>
        </div>
        <div className="text-gray-600">
          Displaying: {activeCalls.length} active call
          {activeCalls.length !== 1 ? 's' : ''} in{' '}
          {currentStation?.name || 'selected station'}
        </div>
        <div className="text-gray-500 flex items-center gap-1">
          <Clock className="w-3 h-3" />
          Last update:{' '}
          {currentTime.toLocaleTimeString('en-US', { hour12: false })}
        </div>
      </div>
    </div>
  );
};

export default LEDDashboard;
