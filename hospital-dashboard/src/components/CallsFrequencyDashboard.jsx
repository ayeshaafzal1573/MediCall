import React, { useState, useEffect } from "react";
import { hospitalData } from "./HospitalData";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine
} from "recharts";

const CallsFrequencyDashboard = () => {
  const today = new Date();
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(today.getDate() - 7);
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(today.getDate() - 30);

  const [dateRange, setDateRange] = useState({
    startDate: sevenDaysAgo.toISOString().slice(0, 16),
    endDate: today.toISOString().slice(0, 16)
  });
  const [filter, setFilter] = useState("Total");
  const [chartData, setChartData] = useState([]);
  const [totals, setTotals] = useState({ total: 0, shiftA: 0, shiftB: 0 });
  const [presetRange, setPresetRange] = useState("last7d");

  const presetRanges = [
    { label: "Last 7 Days", value: "last7d", days: 7 },
    { label: "Last 30 Days", value: "last30d", days: 30 },
    { label: "Last 24 Hours", value: "last24h", hours: 24 },
    { label: "Custom Range", value: "custom" }
  ];

  useEffect(() => {
    const start = new Date(dateRange.startDate);
    const end = new Date(dateRange.endDate);
    
    const diffHours = (end - start) / 36e5;
    const bucket = diffHours <= 24 ? "hourly" : "daily";

    const filtered = hospitalData.filter((item) => {
      const t = new Date(item.timestamp);
      return t >= start && t <= end;
    });

    const aggregated = {};
    let totalA = 0;
    let totalB = 0;

    filtered.forEach((item) => {
      const t = new Date(item.timestamp);
      let key;
      if (bucket === "hourly") {
        key = t.toISOString().slice(0, 13) + ":00";
      } else {
        key = t.toISOString().slice(0, 10);
      }
      if (!aggregated[key]) {
        aggregated[key] = { time: key, shiftA: 0, shiftB: 0 };
      }
      if (item.shift === "A") {
        aggregated[key].shiftA += 1;
        totalA += 1;
      } else if (item.shift === "B") {
        aggregated[key].shiftB += 1;
        totalB += 1;
      }
    });

    const dataArr = Object.values(aggregated).map((d) => ({
      ...d,
      total: d.shiftA + d.shiftB
    }));

    dataArr.sort((a, b) => new Date(a.time) - new Date(b.time));

    setChartData(dataArr);
    setTotals({ total: totalA + totalB, shiftA: totalA, shiftB: totalB });
  }, [dateRange]);

  const handlePresetChange = (presetValue) => {
    setPresetRange(presetValue);
    
    if (presetValue === "custom") return;
    
    const newEnd = new Date();
    const newStart = new Date();
    
    if (presetValue === "last7d") {
      newStart.setDate(newEnd.getDate() - 7);
    } else if (presetValue === "last30d") {
      newStart.setDate(newEnd.getDate() - 30);
    } else if (presetValue === "last24h") {
      newStart.setHours(newEnd.getHours() - 24);
    }
    
    setDateRange({
      startDate: newStart.toISOString().slice(0, 16),
      endDate: newEnd.toISOString().slice(0, 16)
    });
  };

  const handleDateChange = (field, value) => {
    const newDateRange = { ...dateRange, [field]: value };
    setDateRange(newDateRange);
    setPresetRange("custom");
  };

  const avg =
    chartData.length > 0
      ? chartData.reduce((acc, d) => acc + d.total, 0) / chartData.length
      : 0;

  const formatXAxis = (tickItem) => {
    const date = new Date(tickItem);
    const diffHours = (new Date(dateRange.endDate) - new Date(dateRange.startDate)) / 36e5;
    
    if (diffHours <= 24) {
      return date.toLocaleTimeString('en-US', { 
        hour: '2-digit', 
        minute: '2-digit',
        hour12: true 
      });
    } else {
      return date.toLocaleDateString('en-US', { 
        month: 'short', 
        day: 'numeric' 
      });
    }
  };

  const formatTooltipLabel = (label) => {
    const date = new Date(label);
    const diffHours = (new Date(dateRange.endDate) - new Date(dateRange.startDate)) / 36e5;
    
    if (diffHours <= 24) {
      return date.toLocaleString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
    } else {
      return date.toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
    }
  };

  const customTooltipFormatter = (value, name) => {
    if (name === "shiftA") return [value, "Shift A"];
    if (name === "shiftB") return [value, "Shift B"];
    return [value, name];
  };

  return (
    <div className="w-full h-full bg-white p-6 rounded-xl shadow-lg">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-800 mb-1">Nurse Calls Frequency</h2>
          <p className="text-gray-600">Monitor call patterns and shift performance</p>
        </div>
        
        <div className="grid grid-cols-3 gap-4 mt-4 lg:mt-0">
          <div className="bg-blue-50 p-3 rounded-lg text-center min-w-[100px]">
            <div className="text-sm text-gray-600 font-medium">Total Calls</div>
            <div className="text-xl font-bold text-blue-700">{totals.total}</div>
          </div>
          <div className="bg-green-50 p-3 rounded-lg text-center min-w-[100px]">
            <div className="text-sm text-gray-600 font-medium">Shift A</div>
            <div className="text-xl font-bold text-green-600">{totals.shiftA}</div>
          </div>
          <div className="bg-sky-50 p-3 rounded-lg text-center min-w-[100px]">
            <div className="text-sm text-gray-600 font-medium">Shift B</div>
            <div className="text-xl font-bold text-sky-600">{totals.shiftB}</div>
          </div>
        </div>
      </div>

      <div className="bg-gray-50 p-4 rounded-lg mb-6">
        <div className="flex flex-col lg:flex-row gap-4 items-start lg:items-center">
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Date Range
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={presetRange}
                onChange={(e) => handlePresetChange(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent cursor-pointer"
              >
                {presetRanges.map((range) => (
                  <option key={range.value} value={range.value}>
                    {range.label}
                  </option>
                ))}
              </select>
              
              <div className="flex gap-2">
                <input
                  type="datetime-local"
                  value={dateRange.startDate}
                  onChange={(e) => handleDateChange("startDate", e.target.value)}
                  className="border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <input
                  type="datetime-local"
                  value={dateRange.endDate}
                  onChange={(e) => handleDateChange("endDate", e.target.value)}
                  className="border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              View Mode
            </label>
            <div className="flex gap-1 bg-gray-100 p-1 rounded-lg">
              {['Total', 'Shift A', 'Shift B'].map(f => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                    filter === f 
                      ? 'bg-white text-blue-600 shadow-sm' 
                      : 'text-gray-600 hover:text-gray-800'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="bg-gray-50 p-4 rounded-lg">
        <ResponsiveContainer width="100%" height={400}>
          <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis 
              dataKey="time" 
              tickFormatter={formatXAxis}
              tick={{ fill: '#6b7280' }}
            />
            <YAxis tick={{ fill: '#6b7280' }} />
            <Tooltip 
              formatter={customTooltipFormatter}
              labelFormatter={formatTooltipLabel}
              contentStyle={{ 
                borderRadius: '8px', 
                border: 'none',
                boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
              }}
            />
            <Legend 
              verticalAlign="top" 
              height={36}
              iconType="circle"
              iconSize={8}
            />
            
            {filter === "Total" ? (
              <>
                <Bar 
                  dataKey="shiftA" 
                  stackId="a" 
                  fill="#10b981" 
                  name="Shift A" 
                  radius={[2, 2, 0, 0]}
                />
                <Bar 
                  dataKey="shiftB" 
                  stackId="a" 
                  fill="#4388BC" 
                  name="Shift B" 
                  radius={[2, 2, 0, 0]}
                />
              </>
            ) : filter === "Shift A" ? (
              <Bar 
                dataKey="shiftA" 
                fill="#10b981" 
                name="Shift A" 
                radius={[2, 2, 0, 0]}
              />
            ) : (
              <Bar 
                dataKey="shiftB" 
                fill="#4388BC" 
                name="Shift B" 
                radius={[2, 2, 0, 0]}
              />
            )}
            
            <ReferenceLine 
              y={avg} 
              stroke="#ef4444" 
              strokeDasharray="3 3" 
              strokeWidth={1.5}
              label={{
                value: `Avg: ${avg.toFixed(1)}`,
                position: 'right',
                fill: '#ef4444',
                fontSize: 12
              }} 
            />
          </BarChart>
        </ResponsiveContainer>
        
        <div className="mt-4 text-center text-sm text-gray-500">
          Average: <span className="text-red-500 font-medium">{avg.toFixed(1)}</span> total calls per period
        </div>
      </div>
    </div>
  );
};

export default CallsFrequencyDashboard;