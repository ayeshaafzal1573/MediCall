import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Bell,
  Clock,
  Download,
  TrendingUp,
  Activity,
  AlertTriangle,
  CheckCircle,
} from 'lucide-react';
import { useAuth } from '../../auth/hooks/useAuth';
import { apiService } from '../../../services/api';
import type { CallEvent, DashboardFilters, Shift } from '../../../types';

interface OverviewDashboardProps {
  realTimeData?: CallEvent[];
}

const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  realTimeData = [],
}) => {
  const { user } = useAuth();
  const [filteredData, setFilteredData] = useState<CallEvent[]>([]);
  const [responseTimeFilter, setResponseTimeFilter] = useState<
    'all' | 'less3' | '3to5' | '5to10' | 'more10'
  >('all');
  const [stats, setStats] = useState({
    activeCalls: 0,
    totalCallsToday: 0,
    avgResponseTime: 0,
    completionRate: 0,
  });
  const [loading, setLoading] = useState(true);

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

  // Fetch dashboard data
  useEffect(() => {
    const fetchData = async (): Promise<void> => {
      try {
        setLoading(true);
        const filters: DashboardFilters = {
          responseTimeFilter,
        };

        // Add station filter for SHIFT_INCHARGE
        if (user?.role === 'SHIFT_INCHARGE' && user.stationAssignments?.[0]) {
          filters.stationId = user.stationAssignments[0].stationId;
        }

        const response = await apiService.getOverview(filters);
        setStats(response.stats);
        setFilteredData(response.activeCalls);
      } catch (error) {
        console.error('Error fetching overview data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
    // Refresh every 30 seconds
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, [responseTimeFilter, user]);

  // Format wait time
  const formatWaitTime = (timestamp: string): string => {
    const now = new Date();
    const callTime = new Date(timestamp);
    const diffMs = now.getTime() - callTime.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffSecs = Math.floor((diffMs % 60000) / 1000);
    return `${diffMins}:${diffSecs.toString().padStart(2, '0')}`;
  };

  // Get wait time color
  const getWaitTimeColor = (timestamp: string): string => {
    const now = new Date();
    const callTime = new Date(timestamp);
    const diffMins = Math.floor((now.getTime() - callTime.getTime()) / 60000);

    if (diffMins < 3) return 'bg-yellow-100 text-yellow-800';
    if (diffMins < 5) return 'bg-orange-100 text-orange-800';
    return 'bg-red-100 text-red-800';
  };

  const currentShift = getCurrentShift();
  const currentTime = new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const currentDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  // Sort: Active calls first, then by timestamp
  const sortedData = useMemo(() => {
    return [...filteredData].sort((a, b) => {
      const aIsActive = a.status === 'PENDING' || a.status === 'IN_PROGRESS';
      const bIsActive = b.status === 'PENDING' || b.status === 'IN_PROGRESS';

      if (aIsActive && !bIsActive) return -1;
      if (!aIsActive && bIsActive) return 1;

      return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
    });
  }, [filteredData]);

  const responseTimeFilters = [
    { label: 'All Responses', value: 'all' as const },
    { label: '< 3 mins', value: 'less3' as const },
    { label: '3-5 mins', value: '3to5' as const },
    { label: '5-10 mins', value: '5to10' as const },
    { label: '> 10 mins', value: 'more10' as const },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Overview Dashboard</h1>
          <p className="text-gray-600 mt-1">
            Real-time monitoring of hospital call activities
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="bg-blue-100 text-blue-800 px-4 py-2 rounded-full text-sm font-medium">
            CURRENT SHIFT {getShiftTiming(currentShift)}
          </div>
          <div className="text-right">
            <div className="text-lg font-semibold text-gray-900">{currentTime}</div>
            <div className="text-sm text-gray-600">{currentDate}</div>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-red-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Active Calls</p>
              <p className="text-3xl font-bold text-red-600 mt-2">
                {stats.activeCalls}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Require immediate attention
              </p>
            </div>
            <Bell className="w-12 h-12 text-red-500" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-asani-accent">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Total Calls Today</p>
              <p className="text-3xl font-bold text-asani-accent mt-2">
                {stats.totalCallsToday}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {currentShift} shift ({getShiftTiming(currentShift)})
              </p>
            </div>
            <Activity className="w-12 h-12 text-asani-accent" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-green-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Avg Response Time</p>
              <p className="text-3xl font-bold text-green-600 mt-2">
                {stats.avgResponseTime.toFixed(1)} min
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Average response time
              </p>
            </div>
            <Clock className="w-12 h-12 text-green-500" />
          </div>
        </div>

        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-purple-500">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Completion Rate</p>
              <p className="text-3xl font-bold text-purple-600 mt-2">
                {stats.completionRate.toFixed(0)}%
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {stats.totalCallsToday > 0
                  ? `${Math.round((stats.completionRate / 100) * stats.totalCallsToday)} of ${stats.totalCallsToday} calls resolved`
                  : 'No calls today'}
              </p>
            </div>
            <CheckCircle className="w-12 h-12 text-purple-500" />
          </div>
        </div>
      </div>

      {/* Active Calls Section */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-xl font-semibold text-gray-900">Active Calls</h2>
              <p className="text-sm text-gray-600 mt-1">
                Showing all pending calls • Sorted by priority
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
                className="px-4 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              >
                {responseTimeFilters.map((filter) => (
                  <option key={filter.value} value={filter.value}>
                    {filter.label}
                  </option>
                ))}
              </select>
              {user?.role === 'ADMIN' && (
                <button
                  onClick={() => {
                    // TODO: Implement Excel export for ADMIN
                    alert('Excel export coming soon');
                  }}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 transition-colors flex items-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  Export Excel
                </button>
              )}
              {(user?.role === 'SHIFT_INCHARGE' || user?.role === 'MANAGER') && (
                <button
                  onClick={() => {
                    // TODO: Implement PDF export
                    alert('PDF export coming soon');
                  }}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors flex items-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  Export PDF
                </button>
              )}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-gray-600">Loading active calls...</p>
          </div>
        ) : sortedData.length === 0 ? (
          <div className="p-12 text-center">
            <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-4" />
            <p className="text-gray-600">No active calls at the moment</p>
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
                    Logged By
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Time Logged
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Wait Time
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {sortedData.map((call) => {
                  const isActive =
                    call.status === 'PENDING' || call.status === 'IN_PROGRESS';
                  return (
                    <tr
                      key={call.id}
                      className={isActive ? 'bg-yellow-50 hover:bg-yellow-100' : 'hover:bg-gray-50'}
                    >
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <div
                            className={`w-2 h-2 rounded-full mr-2 ${
                              call.priority === 'HIGH' || call.priority === 'CRITICAL'
                                ? 'bg-red-500'
                                : 'bg-gray-400'
                            }`}
                          ></div>
                          <span className="text-sm font-medium text-gray-900">
                            {call.port?.portId || call.portId}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {call.room?.roomNumber || 'N/A'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {call.room?.roomType || 'N/A'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800 rounded-full">
                          {call.station?.name || 'N/A'}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {call.loggedBy || 'N/A'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {new Date(call.timestamp).toLocaleString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-1 text-xs font-medium rounded-full ${
                            call.status === 'PENDING'
                              ? 'bg-yellow-100 text-yellow-800'
                              : call.status === 'IN_PROGRESS'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-green-100 text-green-800'
                          }`}
                        >
                          {call.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div
                          className={`px-3 py-1 rounded-lg text-sm font-medium flex items-center gap-1 ${getWaitTimeColor(
                            call.timestamp
                          )}`}
                        >
                          <Clock className="w-3 h-3" />
                          {formatWaitTime(call.timestamp)}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="p-4 border-t border-gray-200 flex justify-between items-center text-sm text-gray-600">
          <span>Showing {sortedData.length} active calls</span>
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

