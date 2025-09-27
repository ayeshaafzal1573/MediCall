import React, { useState, useEffect, useRef } from "react";
import { RefreshCw, Volume2, VolumeX, Maximize2, Bell, Clock, Calendar } from "lucide-react";

const LEDDashboard = ({ realTimeData = [] }) => {
  const [activeTab, setActiveTab] = useState("floor1-ns1");
  const [isSoundEnabled, setIsSoundEnabled] = useState(true);
  const [isAutoRefresh, setIsAutoRefresh] = useState(true);
  const [lastUpdate, setLastUpdate] = useState(new Date());
  const [activeCalls, setActiveCalls] = useState([]);

  // Nursing station configurations
  const nursingStations = {
    "floor1-ns1": { floor: 1, station: "NS1", name: "1st Floor - NS1" },
    "floor1-ns2": { floor: 1, station: "NS2", name: "1st Floor - NS2" },
    "floor2-ns1": { floor: 2, station: "NS1", name: "2nd Floor - NS1" }
  };

  // Get current shift
  const getCurrentShift = () => {
    const currentHour = new Date().getHours();
    return currentHour >= 7 && currentHour < 19 ? "A" : "B";
  };

  // Get shift start time
  const getShiftStartTime = () => {
    const now = new Date();
    const currentHour = now.getHours();
    const shiftStart = new Date(now);
    
    if (currentHour >= 7 && currentHour < 19) {
      shiftStart.setHours(7, 0, 0, 0);
    } else {
      if (currentHour >= 19) {
        shiftStart.setHours(19, 0, 0, 0);
      } else {
        shiftStart.setDate(shiftStart.getDate() - 1);
        shiftStart.setHours(19, 0, 0, 0);
      }
    }
    return shiftStart;
  };

  // Filter active calls for current nursing station
  useEffect(() => {
    const currentStation = nursingStations[activeTab];
    const currentShift = getCurrentShift();
    const shiftStartTime = getShiftStartTime();
    
    // Filter only active (call) events for the current station and shift
    const filteredCalls = realTimeData.filter(call => {
      const callTime = new Date(call.timestamp);
      const isCurrentShiftCall = call.shift === currentShift && callTime >= shiftStartTime;
      const isForCurrentStation = call.floor == currentStation.floor && call.station === currentStation.station;
      
      return call.event === "call" && isForCurrentStation && isCurrentShiftCall;
    });

    setActiveCalls(filteredCalls);
    setLastUpdate(new Date());
  }, [realTimeData, activeTab]);

  // Auto-refresh effect
  useEffect(() => {
    if (!isAutoRefresh) return;
    
    const interval = setInterval(() => {
      setLastUpdate(new Date());
      // Force re-filter by updating state
    }, 5000);
    
    return () => clearInterval(interval);
  }, [isAutoRefresh, realTimeData]);

  // Sound effect for new calls
  useEffect(() => {
    if (!isSoundEnabled || activeCalls.length === 0) return;

    const beep = () => {
      try {
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);
        
        oscillator.frequency.value = 800;
        oscillator.type = 'sine';
        
        gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5);
        
        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.5);
      } catch (error) {
        console.log("Audio not supported");
      }
    };
    
    beep();
  }, [activeCalls.length, isSoundEnabled]);

  const formatDeviceDisplay = (call) => {
    const deviceType = call.device_type === "bed" ? "B" : "T";
    const deviceNumber = call.device_number.toString().padStart(2, '0');
    const roomNumber = call.room_id.toString().padStart(2, '0');
    
    return {
      fullDisplay: `${deviceType}${deviceNumber}-${roomNumber}`,
      devicePart: `${deviceType}${deviceNumber}`,
      roomPart: roomNumber
    };
  };

  const formatDateTime = (timestamp) => {
    const date = new Date(timestamp);
    return {
      date: date.toLocaleDateString("en-US"),
      time: date.toLocaleTimeString("en-US", { hour12: false }),
      full: date.toLocaleString("en-US")
    };
  };

  const handleManualRefresh = () => {
    setLastUpdate(new Date());
  };

  const getPriorityColor = (priority) => {
    switch (priority) {
      case "high": return "bg-red-500";
      case "medium": return "bg-orange-500";
      default: return "bg-yellow-500";
    }
  };

  // Calculate stats for the current nursing station
  const calculateStationStats = () => {
    const currentStation = nursingStations[activeTab];
    const currentShift = getCurrentShift();
    const shiftStartTime = getShiftStartTime();
    
    const stationCalls = realTimeData.filter(call => 
      call.floor == currentStation.floor && 
      call.station === currentStation.station &&
      call.shift === currentShift &&
      new Date(call.timestamp) >= shiftStartTime
    );

    const activeCount = stationCalls.filter(call => call.event === "call").length;
    const resolvedCount = stationCalls.filter(call => call.event === "reset").length;
    const totalCount = stationCalls.length;

    return {
      activeCount,
      resolvedCount,
      totalCount,
      completionRate: totalCount > 0 ? Math.round((resolvedCount / totalCount) * 100) : 0,
      currentShift
    };
  };

  const stationStats = calculateStationStats();

  return (
    <div className="w-full h-full bg-gray-900 p-4 rounded-xl">
      {/* Header Section */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 p-4 bg-gray-800 rounded-lg">
        <div className="mb-4 lg:mb-0">
          <h1 className="text-3xl font-bold text-green-400 mb-2">
            NURSE CALL MONITOR
          </h1>
          <div className="flex items-center gap-4 text-green-300">
            <span className="text-sm">Last update: {lastUpdate.toLocaleTimeString()}</span>
            <span className={`w-2 h-2 rounded-full ${isAutoRefresh ? 'bg-green-500' : 'bg-red-500'}`}></span>
            <span className="text-sm">{isAutoRefresh ? 'Auto Refresh ON' : 'Auto Refresh OFF'}</span>
            <span className="text-sm">Shift: {stationStats.currentShift}</span>
          </div>
        </div>
        
        {/* Station Stats */}
        <div className="flex gap-4 text-green-300">
          <div className="text-center">
            <div className="text-2xl font-bold text-yellow-400">{stationStats.activeCount}</div>
            <div className="text-xs">Active Calls</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-green-400">{stationStats.resolvedCount}</div>
            <div className="text-xs">Resolved</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-blue-400">{stationStats.completionRate}%</div>
            <div className="text-xs">Completion</div>
          </div>
        </div>

        {/* Controls */}
        <div className="flex gap-3 mt-4 lg:mt-0">
          <button
            onClick={handleManualRefresh}
            className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
          
          <button
            onClick={() => setIsSoundEnabled(!isSoundEnabled)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
              isSoundEnabled 
                ? 'bg-yellow-600 hover:bg-yellow-700 text-white' 
                : 'bg-gray-700 hover:bg-gray-600 text-gray-300'
            }`}
          >
            {isSoundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            Sound {isSoundEnabled ? 'ON' : 'OFF'}
          </button>
          
          <button
            onClick={() => setIsAutoRefresh(!isAutoRefresh)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${
              isAutoRefresh 
                ? 'bg-blue-600 hover:bg-blue-700 text-white' 
                : 'bg-gray-700 hover:bg-gray-600 text-gray-300'
            }`}
          >
            <Maximize2 className="w-4 h-4" />
            Auto {isAutoRefresh ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {/* Tabs for Nursing Stations */}
      <div className="flex gap-2 mb-6 border-b border-gray-700 pb-2">
        {Object.entries(nursingStations).map(([key, station]) => {
          const currentShift = getCurrentShift();
          const shiftStartTime = getShiftStartTime();
          const stationCallCount = realTimeData.filter(call => 
            call.floor == station.floor && 
            call.station === station.station &&
            call.event === "call" &&
            call.shift === currentShift &&
            new Date(call.timestamp) >= shiftStartTime
          ).length;

          return (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`px-6 py-3 rounded-t-lg font-semibold transition-all ${
                activeTab === key
                  ? 'bg-green-500 text-white shadow-lg'
                  : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
              }`}
            >
              {station.name}
              <span className="ml-2 bg-black bg-opacity-30 px-2 py-1 rounded text-xs">
                {stationCallCount}
              </span>
            </button>
          );
        })}
      </div>

      {/* LED Display Area */}
      <div className="bg-black border-4 border-green-400 rounded-lg p-6 min-h-[500px]">
        {/* Station Header */}
        <div className="text-center mb-6">
          <h2 className="text-2xl font-bold text-green-400 mb-2">
            {nursingStations[activeTab].name}
          </h2>
          <div className="text-green-300">
            <span className="text-yellow-400 font-bold">{activeCalls.length}</span> Active Calls • 
            <span className="text-green-400 font-bold ml-2">{stationStats.completionRate}%</span> Completion Rate •
            <span className="text-blue-400 font-bold ml-2">Shift {stationStats.currentShift}</span>
          </div>
          <div className="text-green-200 text-sm mt-1">
            Current Shift: {getShiftStartTime().toLocaleDateString()} {getShiftStartTime().toLocaleTimeString()} - Now
          </div>
        </div>

        {/* Data Info */}
        <div className="text-center mb-4">
          <div className="text-xs text-gray-500">
            Monitoring: {realTimeData.filter(call => 
              call.floor == nursingStations[activeTab].floor && 
              call.station === nursingStations[activeTab].station &&
              call.shift === getCurrentShift() &&
              new Date(call.timestamp) >= getShiftStartTime()
            ).length} calls this shift • Total Records: {realTimeData.length}
          </div>
        </div>

        {/* Calls Grid */}
        {activeCalls.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {activeCalls.map((call, index) => {
              const display = formatDeviceDisplay(call);
              const callDuration = Math.floor((new Date() - new Date(call.timestamp)) / 1000);
              const dateTime = formatDateTime(call.timestamp);
              
              return (
                <div
                  key={`${call.device_id}-${call.timestamp}-${index}`}
                  className={`relative border-2 rounded-lg p-4 shadow-lg animate-pulse ${
                    call.priority === "high" 
                      ? "border-red-500 bg-red-900/20" 
                      : call.priority === "medium"
                      ? "border-orange-500 bg-orange-900/20"
                      : "border-yellow-500 bg-yellow-900/20"
                  }`}
                  style={{ 
                    animationDuration: call.priority === "high" ? "0.8s" : "1.5s",
                    animationDelay: `${(index * 0.1)}s`
                  }}
                >
                  {/* Priority Indicator */}
                  <div className={`absolute -top-2 -left-2 w-4 h-4 rounded-full ${getPriorityColor(call.priority)}`}></div>
                  
                  {/* Call Duration */}
                  <div className="absolute -top-2 -right-2 bg-black bg-opacity-70 px-2 py-1 rounded text-xs text-white">
                    {Math.floor(callDuration / 60)}:{(callDuration % 60).toString().padStart(2, '0')}
                  </div>
                  
                  {/* Main Call Display */}
                  <div className="text-center">
                    <div className="text-3xl font-bold mb-2">
                      <span className="text-green-400">{display.devicePart}</span>
                      <span className="text-yellow-400">-</span>
                      <span className="text-cyan-400">{display.roomPart}</span>
                    </div>
                    <div className="text-lg text-gray-300 font-semibold">
                      {call.station}
                    </div>
                  </div>
                  
                  {/* Timestamp Information */}
                  <div className="mt-3 text-center text-xs text-gray-400 space-y-1">
                    <div className="flex items-center justify-center gap-1">
                      <Calendar className="w-3 h-3" />
                      <span>{dateTime.date}</span>
                    </div>
                    <div className="flex items-center justify-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>{dateTime.time}</span>
                    </div>
                    <div>Floor {call.floor}</div>
                    {call.priority && (
                      <div className={`mt-1 px-2 py-1 rounded-full text-white ${
                        call.priority === "high" ? "bg-red-500" :
                        call.priority === "medium" ? "bg-orange-500" : "bg-yellow-500"
                      }`}>
                        {call.priority.toUpperCase()} PRIORITY
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* No Active Calls State */
          <div className="flex flex-col items-center justify-center h-64 text-green-400">
            <div className="text-6xl mb-4">✓</div>
            <div className="text-2xl font-bold mb-2">ALL CLEAR</div>
            <div className="text-green-300">No active calls in {nursingStations[activeTab].name}</div>
            <div className="text-green-200 text-sm mt-2">
              Shift {getCurrentShift()} • Last call activity: {
                realTimeData.filter(call => 
                  call.floor == nursingStations[activeTab].floor && 
                  call.station === nursingStations[activeTab].station
                ).length > 0 
                  ? formatDateTime(
                      realTimeData
                        .filter(call => 
                          call.floor == nursingStations[activeTab].floor && 
                          call.station === nursingStations[activeTab].station
                        )
                        .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))[0]?.timestamp
                    ).full
                  : "No calls recorded"
              }
            </div>
          </div>
        )}
      </div>

      {/* Footer Legend */}
      <div className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-4 text-sm text-gray-400">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 bg-green-400 rounded"></div>
          <span>Bed/Toilet Number</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 bg-cyan-400 rounded"></div>
          <span>Room Number</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 bg-yellow-500 rounded animate-pulse"></div>
          <span>Normal Priority (Blinking)</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 bg-red-500 rounded animate-pulse" style={{ animationDuration: "0.8s" }}></div>
          <span>High Priority (Fast Blink)</span>
        </div>
      </div>

      {/* Status Bar */}
      <div className="mt-4 p-3 bg-gray-800 rounded-lg flex flex-col sm:flex-row justify-between items-center text-sm gap-2">
        <div className="text-green-400">
          System Status: <span className="text-white">OPERATIONAL</span>
        </div>
        <div className="text-gray-400">
          Displaying: {activeCalls.length} active call{activeCalls.length !== 1 ? 's' : ''} in {nursingStations[activeTab].name}
        </div>
        <div className="text-gray-400 flex items-center gap-1">
          <Clock className="w-3 h-3" />
          Last refresh: {lastUpdate.toLocaleTimeString()}
        </div>
      </div>
    </div>
  );
};

export default LEDDashboard;