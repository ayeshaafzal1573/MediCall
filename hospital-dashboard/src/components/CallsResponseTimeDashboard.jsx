import React, { useState, useEffect, useMemo, useRef } from "react";
import { Calendar, Clock, TrendingUp, Activity, BarChart3 } from "lucide-react";
import { hospitalData } from "./HospitalData";

const ResponseTimeDashboard = ({ realTimeData = [] }) => {
  const [dateRange, setDateRange] = useState(() => {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const now = new Date();
    return {
      startDate: sevenDaysAgo.toISOString().slice(0, 16),
      endDate: now.toISOString().slice(0, 16)
    };
  });

  // Persistent data from localStorage with hospitalData as fallback
  const [persistentData, setPersistentData] = useState(() => {
    try {
      const saved = localStorage.getItem("hospitalCallData");
      return saved ? JSON.parse(saved) : hospitalData;
    } catch {
      return hospitalData;
    }
  });

  const realTimeDataRef = useRef([]);

  // Update localStorage when persistentData changes
  useEffect(() => {
    try {
      localStorage.setItem("hospitalCallData", JSON.stringify(persistentData));
    } catch (error) {
      console.warn("Could not save to localStorage:", error);
    }
  }, [persistentData]);

  // Process real-time data
  useEffect(() => {
    if (realTimeData && realTimeData.length > 0) {
      const newData = realTimeData
        .filter((item) => {
          return !realTimeDataRef.current.some(
            (existing) =>
              existing.device_id === item.device_id &&
              existing.timestamp === item.timestamp &&
              existing.event === item.event
          );
        })
        .map((item, index) => ({
          ...item,
          id: `rt_${Date.now()}_${index}`,
          timestamp: item.timestamp || new Date().toISOString(),
        }));

      if (newData.length > 0) {
        realTimeDataRef.current = [...newData, ...realTimeDataRef.current];
        if (realTimeDataRef.current.length > 1000) {
          realTimeDataRef.current = realTimeDataRef.current.slice(0, 1000);
        }
        console.log("Latest Real-Time Data for Response Time:", newData);
      }
    }
  }, [realTimeData]);

  // Combine all data
  const allData = useMemo(() => {
    return [...realTimeDataRef.current, ...persistentData];
  }, [realTimeDataRef.current, persistentData]);

  // Process data and generate chart data for response times
  const { chartData, avgResponseTime, avgShiftA, avgShiftB, totalResponses } = useMemo(() => {
    if (!dateRange.startDate || !dateRange.endDate) {
      return { 
        chartData: [], 
        avgResponseTime: 0, 
        avgShiftA: 0, 
        avgShiftB: 0, 
        totalResponses: 0 
      };
    }

    const startDate = new Date(dateRange.startDate);
    const endDate = new Date(dateRange.endDate);
    
    // Filter data within date range (only reset events with response times)
    const filteredData = allData.filter(item => {
      const itemDate = new Date(item.timestamp);
      return itemDate >= startDate && 
             itemDate <= endDate && 
             item.event === "reset" && 
             item.response_time_seconds;
    });

    // Calculate overall averages
    const totalResponses = filteredData.length;
    const avgResponseTime = totalResponses > 0 
      ? Math.round(filteredData.reduce((sum, item) => sum + item.response_time_seconds, 0) / totalResponses / 60 * 10) / 10
      : 0;

    // Calculate shift-wise averages
    const shiftAData = filteredData.filter(item => item.shift === "A");
    const shiftBData = filteredData.filter(item => item.shift === "B");
    
    const avgShiftA = shiftAData.length > 0 
      ? Math.round(shiftAData.reduce((sum, item) => sum + item.response_time_seconds, 0) / shiftAData.length / 60 * 10) / 10
      : 0;
      
    const avgShiftB = shiftBData.length > 0 
      ? Math.round(shiftBData.reduce((sum, item) => sum + item.response_time_seconds, 0) / shiftBData.length / 60 * 10) / 10
      : 0;

    // Generate daily chart data (grouped by day)
    const generateDailyData = () => {
      const dailyData = [];
      const current = new Date(startDate);
      current.setHours(0, 0, 0, 0);
      
      while (current <= endDate) {
        const dayStart = new Date(current);
        const dayEnd = new Date(current);
        dayEnd.setDate(dayEnd.getDate() + 1);
        
        const dayResponses = filteredData.filter(item => {
          const itemDate = new Date(item.timestamp);
          return itemDate >= dayStart && itemDate < dayEnd;
        });

        // Calculate averages for the day
        const dayAvg = dayResponses.length > 0 
          ? Math.round(dayResponses.reduce((sum, item) => sum + item.response_time_seconds, 0) / dayResponses.length / 60 * 10) / 10
          : 0;

        const dayShiftA = dayResponses.filter(item => item.shift === "A");
        const dayShiftB = dayResponses.filter(item => item.shift === "B");
        
        const dayAvgA = dayShiftA.length > 0 
          ? Math.round(dayShiftA.reduce((sum, item) => sum + item.response_time_seconds, 0) / dayShiftA.length / 60 * 10) / 10
          : 0;
          
        const dayAvgB = dayShiftB.length > 0 
          ? Math.round(dayShiftB.reduce((sum, item) => sum + item.response_time_seconds, 0) / dayShiftB.length / 60 * 10) / 10
          : 0;

        dailyData.push({
          label: current.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
          date: current.toISOString().split('T')[0],
          timestamp: current.getTime(),
          avgResponse: dayAvg,
          avgShiftA: dayAvgA,
          avgShiftB: dayAvgB,
          responseCount: dayResponses.length,
          shiftAResponses: dayShiftA.length,
          shiftBResponses: dayShiftB.length
        });
        
        current.setDate(current.getDate() + 1);
      }
      
      return dailyData;
    };

    const chartData = generateDailyData();

    return {
      chartData,
      avgResponseTime,
      avgShiftA,
      avgShiftB,
      totalResponses
    };
  }, [allData, dateRange]);

  const maxResponseTime = Math.max(...chartData.map(item => Math.max(item.avgResponse, item.avgShiftA, item.avgShiftB)), 10);

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-gradient-to-r from-blue-500 to-blue-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-blue-100 text-sm">Avg Response Time</p>
              <p className="text-3xl font-bold">{avgResponseTime}</p>
              <p className="text-blue-200 text-xs mt-1">minutes</p>
            </div>
            <Clock className="w-8 h-8 text-blue-200" />
          </div>
        </div>

        <div className="bg-gradient-to-r from-green-500 to-emerald-500 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-green-100 text-sm">Shift A Avg Time</p>
              <p className="text-3xl font-bold">{avgShiftA}</p>
              <p className="text-green-200 text-xs mt-1">minutes</p>
            </div>
            <TrendingUp className="w-8 h-8 text-green-200" />
          </div>
        </div>

        <div className="bg-gradient-to-r from-purple-500 to-purple-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-purple-100 text-sm">Shift B Avg Time</p>
              <p className="text-3xl font-bold">{avgShiftB}</p>
              <p className="text-purple-200 text-xs mt-1">minutes</p>
            </div>
            <TrendingUp className="w-8 h-8 text-purple-200" />
          </div>
        </div>

        <div className="bg-gradient-to-r from-orange-500 to-orange-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-orange-100 text-sm">Total Responses</p>
              <p className="text-3xl font-bold">{totalResponses}</p>
              <p className="text-orange-200 text-xs mt-1">recorded</p>
            </div>
            <Activity className="w-8 h-8 text-orange-200" />
          </div>
        </div>
      </div>

      {/* Chart Section */}
      <div className="bg-white rounded-xl shadow-lg p-6">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 gap-4">
          <h3 className="text-xl font-semibold text-gray-800">Response Time Trends</h3>
          
          {/* Date Range Selector with Time */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex items-center gap-2 bg-gray-100 rounded-lg p-2">
              <Calendar className="w-4 h-4 text-gray-600" />
              <input
                type="datetime-local"
                value={dateRange.startDate}
                onChange={(e) => setDateRange(prev => ({
                  ...prev,
                  startDate: e.target.value
                }))}
                className="bg-transparent border-none text-sm focus:outline-none"
              />
            </div>
            
            <span className="self-center text-gray-500">to</span>
            
            <div className="flex items-center gap-2 bg-gray-100 rounded-lg p-2">
              <Calendar className="w-4 h-4 text-gray-600" />
              <input
                type="datetime-local"
                value={dateRange.endDate}
                onChange={(e) => setDateRange(prev => ({
                  ...prev,
                  endDate: e.target.value
                }))}
                className="bg-transparent border-none text-sm focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Bar Chart */}
        <div className="mt-8">
          {chartData.length > 0 ? (
            <div className="space-y-4">
              <div className="text-sm text-gray-500 text-center">
                Showing Daily Data • Each bar represents 1 day
              </div>
              
              {/* Bar Chart Container */}
              <div className="h-96 border-l-2 border-b-2 border-gray-200 pb-4 pl-4 relative">
                {/* Average Lines */}
                <div className="absolute inset-0">
                  {/* Overall Average Line */}
                  {/* <div 
                    className="absolute w-full border-t-2 border-dashed border-blue-400 opacity-60"
                    style={{ bottom: `${(avgResponseTime / maxResponseTime) * 100}%` }}
                  >
                    <div className="absolute -left-16 -top-2 text-xs text-blue-600 font-semibold">
                      Overall Avg: {avgResponseTime}m
                    </div>
                  </div> */}
                  
                  {/* Shift A Average Line */}
                  {/* <div 
                    className="absolute w-full border-t-2 border-dashed border-green-400 opacity-60"
                    style={{ bottom: `${(avgShiftA / maxResponseTime) * 100}%` }}
                  >
                    <div className="absolute -left-16 -top-2 text-xs text-green-600 font-semibold">
                      Shift A Avg: {avgShiftA}m
                    </div>
                  </div> */}
                  
                  {/* Shift B Average Line */}
                  {/* <div 
                    className="absolute w-full border-t-2 border-dashed border-purple-400 opacity-60"
                    style={{ bottom: `${(avgShiftB / maxResponseTime) * 100}%` }}
                  >
                    <div className="absolute -left-16 -top-2 text-xs text-purple-600 font-semibold">
                      Shift B Avg: {avgShiftB}m
                    </div>
                  </div> */}
                </div>

                {/* Bars */}
                <div className="flex items-end justify-between h-full relative z-10 gap-2 px-4">
                  {chartData.map((item, index) => (
                    <div key={index} className="flex flex-col items-center flex-1 h-full relative group">
                      {/* Bar Group */}
                      <div className="flex items-end justify-center gap-1 w-full h-full">
                        {/* Overall Response Bar */}
                        {item.avgResponse > 0 && (
                          <div 
                            className="w-1/3 bg-blue-500 rounded-t hover:bg-blue-600 transition-colors relative group/overall min-h-2"
                            style={{ height: `${(item.avgResponse / maxResponseTime) * 95}%` }}
                          >
                            <div className="absolute -top-8 left-1/2 transform -translate-x-1/2 bg-black text-white text-xs rounded py-1 px-2 opacity-0 group-hover/overall:opacity-100 transition-opacity whitespace-nowrap">
                              Overall: {item.avgResponse}m
                            </div>
                          </div>
                        )}
                        
                        {/* Shift A Bar */}
                        {item.avgShiftA > 0 && (
                          <div 
                            className="w-1/3 bg-green-500 rounded-t hover:bg-green-600 transition-colors relative group/shifta min-h-2"
                            style={{ height: `${(item.avgShiftA / maxResponseTime) * 95}%` }}
                          >
                            <div className="absolute -top-8 left-1/2 transform -translate-x-1/2 bg-black text-white text-xs rounded py-1 px-2 opacity-0 group-hover/shifta:opacity-100 transition-opacity whitespace-nowrap">
                              Shift A: {item.avgShiftA}m
                            </div>
                          </div>
                        )}
                        
                        {/* Shift B Bar */}
                        {item.avgShiftB > 0 && (
                          <div 
                            className="w-1/3 bg-purple-500 rounded-t hover:bg-purple-600 transition-colors relative group/shiftb min-h-2"
                            style={{ height: `${(item.avgShiftB / maxResponseTime) * 95}%` }}
                          >
                            <div className="absolute -top-8 left-1/2 transform -translate-x-1/2 bg-black text-white text-xs rounded py-1 px-2 opacity-0 group-hover/shiftb:opacity-100 transition-opacity whitespace-nowrap">
                              Shift B: {item.avgShiftB}m
                            </div>
                          </div>
                        )}
                      </div>
                      
                      {/* X-axis Label */}
                      <div className="text-xs text-gray-600 mt-2 text-center whitespace-nowrap absolute -bottom-8 w-full">
                        {item.label}
                      </div>
                      
                      {/* Response Count */}
                      {/* <div className="text-xs font-semibold text-gray-800 mt-1 absolute -bottom-16 text-center w-full">
                        {item.responseCount} resp
                        {item.shiftAResponses > 0 || item.shiftBResponses > 0 ? (
                          <div className="text-xs text-gray-600">
                            (A:{item.shiftAResponses} B:{item.shiftBResponses})
                          </div>
                        ) : null}
                      </div> */}
                    </div>
                  ))}
                </div>
              </div>
              
              {/* Y-axis Labels */}
              {/* <div className="flex justify-between text-xs text-gray-500 px-4">
                <span>0m</span>
                <span>{Math.round(maxResponseTime * 0.25)}m</span>
                <span>{Math.round(maxResponseTime * 0.5)}m</span>
                <span>{Math.round(maxResponseTime * 0.75)}m</span>
                <span>{maxResponseTime}m</span>
              </div> */}
              
              {/* Legend */}
              <div className="flex justify-center gap-6 mt-6 flex-wrap">
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-blue-500 rounded"></div>
                  <span className="text-sm text-gray-700">Overall Average</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-green-500 rounded"></div>
                  <span className="text-sm text-gray-700">Shift A</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-purple-500 rounded"></div>
                  <span className="text-sm text-gray-700">Shift B</span>
                </div>
                <div className="flex items-center gap-2">
                  {/* <div className="w-4 h-0 border-t-2 border-dashed border-blue-400"></div> */}
                  {/* <span className="text-sm text-gray-700">Overall Avg Line</span> */}
                </div>
                <div className="flex items-center gap-2">
                  {/* <div className="w-4 h-0 border-t-2 border-dashed border-green-400"></div> */}
                  {/* <span className="text-sm text-gray-700">Shift A Avg Line</span> */}
                </div>
                <div className="flex items-center gap-2">
                  {/* <div className="w-4 h-0 border-t-2 border-dashed border-purple-400"></div> */}
                  {/* <span className="text-sm text-gray-700">Shift B Avg Line</span> */}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-12">
              <BarChart3 className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <div className="text-gray-500 text-lg mb-2">No response time data available</div>
              <div className="text-gray-400 text-sm">
                Select a different date range or check your data source
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ResponseTimeDashboard;