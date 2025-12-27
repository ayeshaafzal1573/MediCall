import React, { useState, useEffect } from 'react';
import { Clock, Download, Filter, TrendingUp } from 'lucide-react';
import { useAuth } from '../../auth/hooks/useAuth';
import { apiService } from '../../../services/api';
import type { DashboardFilters } from '../../../types';

const CallsResponseTimeDashboard: React.FC = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{
    avgResponseTime: number;
    responseTimeByShift: Record<string, number>;
    trends: Array<{
      date: string;
      morning: number;
      evening: number;
      night: number;
      total: number;
    }>;
    min: number;
    max: number;
    avg: number;
  } | null>(null);
  const [filters, setFilters] = useState<DashboardFilters>({
    dateRange: {
      start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      end: new Date().toISOString().split('T')[0],
    },
    responseTimeFilter: 'all',
  });

  useEffect(() => {
    fetchData();
  }, [filters]);

  // Update filters when user changes (for SHIFT_INCHARGE station filtering)
  useEffect(() => {
    if (user?.role === 'SHIFT_INCHARGE' && user.stationAssignments?.[0]) {
      setFilters((prev) => ({
        ...prev,
        stationId: user.stationAssignments[0].stationId,
      }));
    }
  }, [user]);

  const fetchData = async (): Promise<void> => {
    try {
      setLoading(true);
      const response = await apiService.getResponseTime(filters);
      setData(response);
    } catch (error) {
      console.error('Error fetching response time data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleExport = (): void => {
    // TODO: Implement PDF export
    alert('PDF export coming soon');
  };

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Response Time Analysis</h1>
          <p className="text-gray-600 mt-1">Track and improve response times across all shifts</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={handleExport}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            Export PDF
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center gap-4 flex-wrap">
          <Filter className="w-5 h-5 text-gray-500" />
          <div className="flex gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
              <input
                type="date"
                value={filters.dateRange?.start || ''}
                onChange={(e) =>
                  setFilters({
                    ...filters,
                    dateRange: {
                      ...filters.dateRange,
                      start: e.target.value,
                      end: filters.dateRange?.end || new Date().toISOString().split('T')[0],
                    },
                  })
                }
                className="px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">End Date</label>
              <input
                type="date"
                value={filters.dateRange?.end || ''}
                onChange={(e) =>
                  setFilters({
                    ...filters,
                    dateRange: {
                      ...filters.dateRange,
                      start: filters.dateRange?.start || '',
                      end: e.target.value,
                    },
                  })
                }
                className="px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Response Time Filter
              </label>
              <select
                value={filters.responseTimeFilter || 'all'}
                onChange={(e) =>
                  setFilters({
                    ...filters,
                    responseTimeFilter: e.target.value as any,
                  })
                }
                className="px-3 py-2 border border-gray-300 rounded-lg"
              >
                <option value="all">All Responses</option>
                <option value="less3">Less than 3 mins</option>
                <option value="3to5">3-5 mins</option>
                <option value="5to10">5-10 mins</option>
                <option value="more10">More than 10 mins</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">Loading response time data...</p>
        </div>
      ) : data ? (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            <div className="bg-white rounded-lg shadow p-6 border-l-4 border-blue-500">
              <p className="text-sm text-gray-600">Average Response Time</p>
              <p className="text-3xl font-bold text-blue-600 mt-2">
                {formatTime(Math.round(data.avgResponseTime))}
              </p>
            </div>
            <div className="bg-white rounded-lg shadow p-6 border-l-4 border-green-500">
              <p className="text-sm text-gray-600">Minimum</p>
              <p className="text-3xl font-bold text-green-600 mt-2">
                {formatTime(data.min)}
              </p>
            </div>
            <div className="bg-white rounded-lg shadow p-6 border-l-4 border-purple-500">
              <p className="text-sm text-gray-600">Maximum</p>
              <p className="text-3xl font-bold text-purple-600 mt-2">
                {formatTime(data.max)}
              </p>
            </div>
            <div className="bg-white rounded-lg shadow p-6 border-l-4 border-orange-500">
              <p className="text-sm text-gray-600">Overall Average</p>
              <p className="text-3xl font-bold text-orange-600 mt-2">
                {formatTime(Math.round(data.avg))}
              </p>
            </div>
          </div>

          {/* Response Time by Shift */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Response Time by Shift</h2>
            <div className="grid grid-cols-3 gap-4">
              {Object.entries(data.responseTimeByShift).map(([shift, time]) => (
                <div key={shift} className="p-4 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-600 capitalize">{shift.toLowerCase()}</p>
                  <p className="text-2xl font-bold text-gray-900 mt-1">
                    {formatTime(Math.round(time))}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Trends Chart Placeholder */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Response Time Trends</h2>
            <div className="h-64 flex items-center justify-center bg-gray-50 rounded-lg">
              <div className="text-center">
                <TrendingUp className="w-16 h-16 text-gray-400 mx-auto mb-2" />
                <p className="text-gray-500">Chart visualization coming soon</p>
                <p className="text-sm text-gray-400 mt-1">
                  Data available: {data.trends.length} data points
                </p>
              </div>
            </div>
          </div>

          {/* Statistics Legend */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">Statistics</h2>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <p className="text-sm text-gray-600">Minimum</p>
                <p className="text-2xl font-bold text-gray-900">{formatTime(data.min)}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Maximum</p>
                <p className="text-2xl font-bold text-gray-900">{formatTime(data.max)}</p>
              </div>
              <div>
                <p className="text-sm text-gray-600">Average</p>
                <p className="text-2xl font-bold text-gray-900">{formatTime(Math.round(data.avg))}</p>
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <p className="text-gray-500">No data available</p>
        </div>
      )}
    </div>
  );
};

export default CallsResponseTimeDashboard;
