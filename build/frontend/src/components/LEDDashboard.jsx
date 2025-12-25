import React, { useState, useEffect } from "react";
import { Maximize2, X, Clock } from "lucide-react";

const LEDDashboard = ({ realTimeData = [] }) => {
  const [activeTab, setActiveTab] = useState("floor2-ward3");
  const [activeCalls, setActiveCalls] = useState([]);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());

  // Ward configurations matching the backend structure
  const wards = {
    "floor1-ward1": { floor: "1", station: "Ward-1", name: "Ward 1" },
    "floor1-ward2": { floor: "1", station: "Ward-2", name: "Ward 2" },
    "floor2-ward3": { floor: "2", station: "Ward-3", name: "Ward 3" },
  };

  // Update current time every second
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // Get current shift based on hospital timing
  const getCurrentShift = () => {
    const now = new Date();
    const hour = now.getHours();
    const minute = now.getMinutes();

    const currentMinutes = hour * 60 + minute;

    const morningStart = 8 * 60 + 30; // 08:30
    const eveningStart = 14 * 60 + 30; // 14:30
    const nightStart = 20 * 60 + 30; // 20:30

    if (currentMinutes >= morningStart && currentMinutes < eveningStart) {
      return "Morning";
    } else if (currentMinutes >= eveningStart && currentMinutes < nightStart) {
      return "Evening";
    } else {
      return "Night";
    }
  };

  // Get shift start time
  const getShiftStartTime = () => {
    const now = new Date();
    const currentShift = getCurrentShift();
    const shiftStart = new Date(now);

    switch (currentShift) {
      case "Morning":
        shiftStart.setHours(8, 30, 0, 0);
        break;
      case "Evening":
        shiftStart.setHours(14, 30, 0, 0);
        break;
      case "Night":
        if (
          now.getHours() < 8 ||
          (now.getHours() === 8 && now.getMinutes() < 30)
        ) {
          shiftStart.setDate(shiftStart.getDate() - 1);
        }
        shiftStart.setHours(20, 30, 0, 0);
        break;
      default:
        break;
    }
    return shiftStart;
  };

  // Filter active calls for current ward
  useEffect(() => {
    const currentWard = wards[activeTab];
    const currentShift = getCurrentShift();
    const shiftStartTime = getShiftStartTime();

    // Filter only active (call) events for the current ward and shift
    const filteredCalls = realTimeData.filter((call) => {
      const callTime = new Date(call.timestamp);
      const isCurrentShiftCall =
        call.shift === currentShift && callTime >= shiftStartTime;
      const isForCurrentWard =
        call.floor === currentWard.floor &&
        call.station === currentWard.station;

      return call.event === "call" && isForCurrentWard && isCurrentShiftCall;
    });

    setActiveCalls(filteredCalls);
  }, [realTimeData, activeTab, currentTime]);

  // Format device display like Overview Dashboard
  const formatDeviceDisplay = (call) => {
    const deviceId = call.device_id; // This will be like "B-201", "T-201", etc.

    return {
      fullDisplay: `${deviceId}-${call.room_id}`,
      devicePart: deviceId,
      roomPart: call.room_id,
    };
  };

  const formatTime = (seconds) => {
    if (!seconds) return "0:00";
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const handleFullScreen = () => {
    setIsFullScreen(true);
  };

  const handleExitFullScreen = () => {
    setIsFullScreen(false);
  };

  // Calculate stats for the current ward
  const calculateWardStats = () => {
    const currentWard = wards[activeTab];
    const currentShift = getCurrentShift();
    const shiftStartTime = getShiftStartTime();

    const wardCalls = realTimeData.filter(
      (call) =>
        call.floor === currentWard.floor &&
        call.station === currentWard.station &&
        call.shift === currentShift &&
        new Date(call.timestamp) >= shiftStartTime
    );

    const activeCount = wardCalls.filter(
      (call) => call.event === "call"
    ).length;
    const resolvedCount = wardCalls.filter(
      (call) => call.event === "reset"
    ).length;
    const totalCount = wardCalls.length;

    return {
      activeCount,
      resolvedCount,
      totalCount,
      completionRate:
        totalCount > 0 ? Math.round((resolvedCount / totalCount) * 100) : 0,
      currentShift,
    };
  };

  const wardStats = calculateWardStats();

 // Main LED Display Component
const LEDDisplay = () => (
  <div
    className={`bg-white border-4 border-[#0D5A96] rounded-lg p-4 ${
      isFullScreen
        ? ""
        : "min-h-[500px]"
    }`}
  >
    {/* Full Screen Header */}
    {isFullScreen && (
      <div className="sticky top-0 z-10 flex justify-between items-center mb-4 p-4 bg-[#0D5A96] text-white rounded-lg">
        <h1 className="text-3xl font-bold">
          Nurse Call Monitor - {wards[activeTab].name}
        </h1>
        <button
          onClick={handleExitFullScreen}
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
          {wards[activeTab].name}
        </h2>
        <div className="text-gray-600 text-sm">
          <span className="text-red-600 font-bold">{activeCalls.length}</span>{" "}
          Active Calls •{" "}
          <span className="text-green-600 font-bold">
            {wardStats.completionRate}%
          </span>{" "}
          Completion Rate
        </div>
      </div>

      {/* Calls Grid */}
      {activeCalls.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
          {activeCalls.map((call, index) => {
            const display = formatDeviceDisplay(call);
            const callDuration = Math.floor(
              (currentTime - new Date(call.timestamp)) / 1000
            );

            return (
              <div
                key={`${call.device_id}-${call.timestamp}-${index}`}
                className="relative border-2 border-red-500 rounded-lg p-3 shadow-lg bg-red-50 transition-colors"
              >
                {/* Main Call Display */}
                <div className="text-center">
                  <div className="text-xl font-bold mb-1 text-gray-800">
                    <span className="text-[#0D5A96]">{display.devicePart}</span>
                    <span className="text-gray-600">-</span>
                    <span className="text-green-600">{display.roomPart}</span>
                  </div>
                  <div className="text-sm text-gray-700 font-semibold mb-2">
                    {call.device_type === "bed" ? "Bed" : "Toilet"} •{" "}
                    {call.room_type || "Room"}
                  </div>

                  {/* Timer Display - Better color for visibility */}
                  <div className="text-sm font-bold mb-2 font-mono bg-[#EB9600] text-white px-3 py-1 rounded-lg shadow-md">
                    {formatTime(callDuration)}
                  </div>
                </div>

                {/* Additional Information */}
                <div className="text-center text-xs text-gray-600 space-y-1">
                  <div className="flex items-center justify-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>
                      {new Date(call.timestamp).toLocaleTimeString("en-US", {
                        hour12: false,
                      })}
                    </span>
                  </div>
                  <div className="bg-yellow-100 text-yellow-800 px-2 py-1 rounded-full text-xs font-semibold">
                    PENDING
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* No Active Calls State */
        <div className="flex flex-col items-center justify-center h-64 text-green-600">
          <div className="text-6xl mb-4">✓</div>
          <div className="text-2xl font-bold mb-2 text-gray-800">ALL CLEAR</div>
          <div className="text-gray-600">
            No active calls in {wards[activeTab].name}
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
              Current Time:{" "}
              {currentTime.toLocaleTimeString("en-US", { hour12: false })}
            </span>
            <span className="text-sm">Shift: {wardStats.currentShift}</span>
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
            onClick={handleFullScreen}
            className="flex items-center gap-2 bg-[#EB9606] hover:bg-[#d48805] text-white px-4 py-2 rounded-lg transition-colors cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
            Full Screen
          </button>
        </div>
      </div>

      {/* Tabs for Wards */}
      <div className="flex gap-2 mb-6">
        {Object.entries(wards).map(([key, ward]) => {
          const currentShift = getCurrentShift();
          const shiftStartTime = getShiftStartTime();
          const wardCallCount = realTimeData.filter(
            (call) =>
              call.floor === ward.floor &&
              call.station === ward.station &&
              call.event === "call" &&
              call.shift === currentShift &&
              new Date(call.timestamp) >= shiftStartTime
          ).length;

          return (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`px-6 py-3 rounded-lg font-semibold transition-all cursor-pointer ${
                activeTab === key
                  ? "bg-[#0D5A96] text-white shadow-lg"
                  : "bg-gray-200 text-gray-700 hover:bg-gray-300"
              }`}
            >
              {ward.name}
              <span
                className={`ml-2 px-2 py-1 rounded text-xs ${
                  activeTab === key
                    ? "bg-[#0a4a7a] text-white"
                    : "bg-gray-300 text-gray-700"
                }`}
              >
                {wardCallCount}
              </span>
            </button>
          );
        })}
      </div>

      {/* LED Display Area */}
      <LEDDisplay />

      {/* Status Bar */}
      <div className="mt-4 p-4 bg-white rounded-lg shadow flex flex-col sm:flex-row justify-between items-center text-sm gap-2">
        <div className="text-gray-700">
          System Status:{" "}
          <span className="text-[#0D5A96] font-semibold">Operational</span>
        </div>
        <div className="text-gray-600">
          Displaying: {activeCalls.length} active call
          {activeCalls.length !== 1 ? "s" : ""} in {wards[activeTab].name}
        </div>
        <div className="text-gray-500 flex items-center gap-1">
          <Clock className="w-3 h-3" />
          Last update:{" "}
          {currentTime.toLocaleTimeString("en-US", { hour12: false })}
        </div>
      </div>
    </div>
  );
};

export default LEDDashboard;
