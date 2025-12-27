import React, { useState, useEffect } from 'react';
import {
  Bell,
  Clock,
  BarChart3,
  Home,
  LogOut,
  User,
  ChevronRight,
  Shield,
} from 'lucide-react';
import OverviewDashboard from './OverviewDashboard';
import CallsFrequencyDashboard from './CallsFrequencyDashboard';
import CallsResponseTimeDashboard from './CallsResponseTimeDashboard';
import LEDDashboard from './LEDDashboard';
import AdminPanel from '../../admin/components/AdminPanel';
import asaniLogo from '../../../assets/asani-logo.jpg';
import { useAuth } from '../../auth/hooks/useAuth';
import { websocketService } from '../../../services/websocket';
import type { CallEvent, WebSocketMessage } from '../../../types';

type TabKey = 'overview' | 'LED' | 'frequency' | 'response' | 'admin';

interface NavItem {
  key: TabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const HospitalDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [realTimeData, setRealTimeData] = useState<CallEvent[]>([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const { user, logout } = useAuth();

  // Keyboard shortcut for sidebar toggle
  useEffect(() => {
    const handleKeyPress = (event: KeyboardEvent): void => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'b') {
        event.preventDefault();
        setSidebarCollapsed(!sidebarCollapsed);
      }
    };

    document.addEventListener('keydown', handleKeyPress);
    return () => {
      document.removeEventListener('keydown', handleKeyPress);
    };
  }, [sidebarCollapsed]);

  // WebSocket connection
  useEffect(() => {
    websocketService.connect();

    const handleConnected = (): void => {
      setWsConnected(true);
    };

    const handleDisconnected = (): void => {
      setWsConnected(false);
    };

    const handleMessage = (message: WebSocketMessage): void => {
      if (message.type === 'MQTT_MESSAGE' && message.data) {
        // Process MQTT message and update real-time data
        if (message.topicInfo?.type === 'event') {
          // Real-time event received - components will refresh on their own intervals
          // Could trigger a state update here if needed for immediate UI updates
        }
      }
    };

    const unsubscribeConnected = websocketService.on('connected', handleConnected);
    const unsubscribeDisconnected = websocketService.on('disconnected', handleDisconnected);
    const unsubscribeMessage = websocketService.on('message', handleMessage);

    setWsConnected(websocketService.isConnected());

    return () => {
      unsubscribeConnected();
      unsubscribeDisconnected();
      unsubscribeMessage();
      websocketService.disconnect();
    };
  }, []);

  const handleLogout = (): void => {
    logout();
  };

  const navItems: NavItem[] = [
    { key: 'overview', label: 'Overview', icon: Home },
    { key: 'LED', label: 'LED Dashboard', icon: Bell },
    { key: 'frequency', label: 'Calls Frequency', icon: BarChart3 },
    { key: 'response', label: 'Calls Response Time', icon: Clock },
    ...(user?.role === 'ADMIN'
      ? [{ key: 'admin' as TabKey, label: 'Admin Panel', icon: Shield }]
      : []),
  ];

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Collapsible Sidebar */}
      <aside
        className={`bg-white shadow-lg border-r border-gray-200 flex flex-col sticky top-0 h-screen transition-all duration-300 ${
          sidebarCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="p-4 flex items-center justify-between border-b border-gray-200">
          {!sidebarCollapsed && (
            <img
              src={asaniLogo}
              alt="Asani Logo"
              className="w-40 h-15 ml-5 rounded cursor-pointer"
              onClick={() => setSidebarCollapsed(true)}
            />
          )}
          {sidebarCollapsed && (
            <div className="w-8 h-8 flex items-center items-between">
              <Bell className="w-5 h-5 text-gray-600" />
            </div>
          )}
        </div>

        {/* User Info - Only show when expanded */}
        {!sidebarCollapsed && user && (
          <div className="p-4 border-b border-gray-200 bg-blue-50">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center cursor-pointer">
                <User className="w-5 h-5 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-900 truncate">
                  {user.name}
                </p>
                <p className="text-xs text-gray-500 capitalize">
                  {user.role}
                  {user.stationAssignments &&
                    user.stationAssignments.length > 0 &&
                    ` • ${user.stationAssignments[0]?.station?.name || ''}`}
                </p>
              </div>
            </div>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto">
          <ul className="space-y-1 p-4">
            {navItems
              .filter((item) => {
                // Role-based navigation filtering
                if (item.key === 'admin' && user?.role !== 'ADMIN') {
                  return false;
                }
                // SHIFT_INCHARGE can see Overview, LED, Frequency, and Response Time
                if (user?.role === 'SHIFT_INCHARGE') {
                  return ['overview', 'LED', 'frequency', 'response'].includes(item.key);
                }
                // MANAGER and ADMIN can see all except admin panel (only ADMIN)
                return true;
              })
              .map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.key}>
                    <button
                      onClick={() => setActiveTab(item.key)}
                      className={`w-full text-left py-3 rounded-lg font-medium text-sm transition-colors flex items-center gap-3 cursor-pointer ${
                        sidebarCollapsed ? 'justify-center px-3' : 'px-4'
                      } ${
                        activeTab === item.key
                          ? 'bg-blue-50 text-[#0D5A96] border-r-2 border-blue-700'
                          : 'text-gray-600 hover:bg-gray-50'
                      }`}
                      title={sidebarCollapsed ? item.label : ''}
                    >
                      <Icon className="w-5 h-5 flex-shrink-0" />
                      {!sidebarCollapsed && item.label}
                    </button>
                  </li>
                );
              })}
          </ul>
        </nav>

        {/* Bottom section */}
        <div className="mt-auto p-4 border-t border-gray-200 space-y-4 bg-white">
          {/* Connection Status */}
          <div>
            {!sidebarCollapsed && (
              <div className="text-sm text-gray-500 mb-2">WebSocket Connection</div>
            )}
            <div
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm cursor-default ${
                sidebarCollapsed ? 'justify-center' : ''
              } ${
                wsConnected
                  ? 'bg-green-50 text-green-700'
                  : 'bg-yellow-50 text-yellow-700'
              }`}
              title={
                sidebarCollapsed
                  ? wsConnected
                    ? 'Connected'
                    : 'Disconnected'
                  : ''
              }
            >
              <div
                className={`w-2 h-2 rounded-full flex-shrink-0 ${
                  wsConnected ? 'bg-green-500' : 'bg-yellow-500'
                } ${
                  !wsConnected ? 'animate-pulse' : ''
                }`}
              ></div>
              {!sidebarCollapsed && (
                <>{wsConnected ? 'Connected' : 'Connecting...'}</>
              )}
            </div>
          </div>

          {/* Sidebar Toggle Button */}
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className={`w-full flex items-left p-2 rounded-xl border border-gray-200 bg-white shadow-sm hover:shadow-md hover:bg-gray-50 transition-all duration-200 cursor-pointer ${
              sidebarCollapsed ? 'rotate-0' : 'rotate-180'
            }`}
            title={
              sidebarCollapsed
                ? 'Expand Sidebar (Ctrl+B)'
                : 'Collapse Sidebar (Ctrl+B)'
            }
          >
            <ChevronRight className="w-4 h-4 text-gray-600 transition-transform duration-300" />
          </button>

          {/* Logout Button */}
          <button
            onClick={handleLogout}
            className={`w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-lg transition-colors border border-gray-200 cursor-pointer ${
              sidebarCollapsed ? 'justify-center' : ''
            }`}
            title={sidebarCollapsed ? 'Sign Out' : ''}
          >
            <LogOut className="w-4 h-4 flex-shrink-0" />
            {!sidebarCollapsed && 'Sign Out'}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <main className="flex-1 px-6 py-8 overflow-y-auto">
          {activeTab === 'overview' && (
            <OverviewDashboard realTimeData={realTimeData} />
          )}
          {activeTab === 'LED' && <LEDDashboard realTimeData={realTimeData} />}
          {activeTab === 'frequency' && (
            <CallsFrequencyDashboard realTimeData={realTimeData} />
          )}
          {activeTab === 'response' && (
            <CallsResponseTimeDashboard realTimeData={realTimeData} />
          )}
          {activeTab === 'admin' && user?.role === 'ADMIN' && <AdminPanel />}
        </main>
      </div>
    </div>
  );
};

export default HospitalDashboard;

