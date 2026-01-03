import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Bell,
  Clock,
  BarChart3,
  Home,
  LogOut,
  User,
  ChevronLeft,
  ChevronRight,
  Shield,
  Menu,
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
  const sidebarRef = useRef<HTMLDivElement>(null);

  // Toggle sidebar function
  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => !prev);
  }, []);

  // Keyboard shortcut for sidebar toggle (Ctrl+B or Cmd+B)
  useEffect(() => {
    const handleKeyPress = (event: KeyboardEvent): void => {
      // Check if input/textarea is focused to avoid conflicts
      const target = event.target as HTMLElement;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable
      ) {
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        toggleSidebar();
      }
    };

    document.addEventListener('keydown', handleKeyPress);
    return () => {
      document.removeEventListener('keydown', handleKeyPress);
    };
  }, [toggleSidebar]);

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
        ref={sidebarRef}
        className={`bg-white shadow-xl border-r border-gray-200 flex flex-col sticky top-0 h-screen transition-all duration-300 ease-in-out z-50 ${
          sidebarCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        {/* Logo Section */}
        <div className="p-4 flex items-center justify-between border-b border-gray-200 min-h-[80px]">
          {!sidebarCollapsed ? (
            <div className="flex items-center gap-3 w-full">
              <img
                src={asaniLogo}
                alt="Asani Logo"
                className="h-10 w-auto object-contain cursor-pointer hover:opacity-80 transition-opacity"
                onClick={toggleSidebar}
              />
            </div>
          ) : (
            <div className="w-full flex items-center justify-center">
              <div className="w-10 h-10 bg-gradient-to-br from-[#0D5A96] to-blue-600 rounded-lg flex items-center justify-center cursor-pointer hover:opacity-80 transition-opacity shadow-md">
                <Menu className="w-5 h-5 text-white" />
              </div>
            </div>
          )}
        </div>

        {/* User Info */}
        {user && (
          <div
            className={`p-4 border-b border-gray-200 bg-gradient-to-r from-blue-50 to-cyan-50 transition-all duration-300 ${
              sidebarCollapsed ? 'px-2' : ''
            }`}
          >
            <div
              className={`flex items-center gap-3 ${
                sidebarCollapsed ? 'justify-center' : ''
              }`}
            >
              <div className="w-10 h-10 bg-gradient-to-br from-[#0D5A96] to-blue-600 rounded-full flex items-center justify-center flex-shrink-0 shadow-md">
                <User className="w-5 h-5 text-white" />
              </div>
              {!sidebarCollapsed && (
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-900 truncate">
                    {user.name}
                  </p>
                  <p className="text-xs text-gray-600 capitalize">
                    {user.role}
                    {user.stationAssignments &&
                      user.stationAssignments.length > 0 &&
                      ` • ${user.stationAssignments[0]?.station?.name || ''}`}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto py-2">
          <ul className="space-y-1 px-2">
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
                const isActive = activeTab === item.key;
                return (
                  <li key={item.key}>
                    <button
                      onClick={() => setActiveTab(item.key)}
                      className={`group relative w-full text-left py-3 rounded-lg font-medium text-sm transition-all duration-200 flex items-center gap-3 cursor-pointer ${
                        sidebarCollapsed ? 'justify-center px-2' : 'px-4'
                      } ${
                        isActive
                          ? 'bg-gradient-to-r from-blue-50 to-cyan-50 text-[#0D5A96] border-r-4 border-[#0D5A96] shadow-sm'
                          : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                      }`}
                      title={sidebarCollapsed ? item.label : ''}
                    >
                      <Icon
                        className={`w-5 h-5 flex-shrink-0 transition-transform duration-200 ${
                          isActive ? 'scale-110' : 'group-hover:scale-105'
                        }`}
                      />
                      {!sidebarCollapsed && (
                        <span className="flex-1 truncate">{item.label}</span>
                      )}
                      {sidebarCollapsed && isActive && (
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-8 bg-[#0D5A96] rounded-r-full"></div>
                      )}
                    </button>
                  </li>
                );
              })}
          </ul>
        </nav>

        {/* Bottom section */}
        <div className="mt-auto p-3 border-t border-gray-200 space-y-3 bg-white">
          {/* Connection Status */}
          <div>
            {!sidebarCollapsed && (
              <div className="text-xs font-medium text-gray-500 mb-2 px-2">
                WebSocket Connection
              </div>
            )}
            <div
              className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm cursor-default transition-colors ${
                sidebarCollapsed ? 'justify-center px-2' : ''
              } ${
                wsConnected
                  ? 'bg-green-50 text-green-700 border border-green-200'
                  : 'bg-yellow-50 text-yellow-700 border border-yellow-200'
              }`}
              title={
                sidebarCollapsed
                  ? wsConnected
                    ? 'WebSocket Connected'
                    : 'WebSocket Disconnected'
                  : ''
              }
            >
              <div
                className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${
                  wsConnected ? 'bg-green-500 shadow-sm' : 'bg-yellow-500'
                } ${
                  !wsConnected ? 'animate-pulse' : ''
                }`}
              ></div>
              {!sidebarCollapsed && (
                <span className="font-medium">
                  {wsConnected ? 'Connected' : 'Connecting...'}
                </span>
              )}
            </div>
          </div>

          {/* Sidebar Toggle Button */}
          <button
            onClick={toggleSidebar}
            className={`group w-full flex items-center gap-2 p-2.5 rounded-lg border border-gray-200 bg-white shadow-sm hover:shadow-md hover:bg-gray-50 transition-all duration-200 cursor-pointer ${
              sidebarCollapsed ? 'justify-center' : 'justify-between'
            }`}
            title={
              sidebarCollapsed
                ? 'Expand Sidebar (Ctrl+B or Cmd+B)'
                : 'Collapse Sidebar (Ctrl+B or Cmd+B)'
            }
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4 text-gray-600 group-hover:text-gray-900 transition-colors" />
            ) : (
              <>
                <span className="text-xs font-medium text-gray-600 group-hover:text-gray-900">
                  Collapse
                </span>
                <ChevronLeft className="w-4 h-4 text-gray-600 group-hover:text-gray-900 transition-colors" />
              </>
            )}
          </button>

          {/* Logout Button */}
          <button
            onClick={handleLogout}
            className={`group w-full flex items-center gap-2 px-3 py-2.5 text-sm font-medium text-gray-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200 rounded-lg transition-all duration-200 border border-gray-200 cursor-pointer ${
              sidebarCollapsed ? 'justify-center' : ''
            }`}
            title={sidebarCollapsed ? 'Sign Out' : ''}
          >
            <LogOut className="w-4 h-4 flex-shrink-0 group-hover:scale-110 transition-transform" />
            {!sidebarCollapsed && <span>Sign Out</span>}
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

