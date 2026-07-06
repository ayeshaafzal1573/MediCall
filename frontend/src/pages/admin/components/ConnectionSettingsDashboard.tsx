import React, { useState, useEffect } from "react";
import { Server, Save, Loader, CheckCircle, ShieldAlert } from "lucide-react";
import { apiService } from "../../../services/api";
import Toast from "../../../components/Toast";
import { useAuth } from "../../auth/hooks/useAuth";

const ConnectionSettingsDashboard: React.FC = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [toastType, setToastType] = useState<"success" | "error">("success");

  const [config, setConfig] = useState({
    nodeEnv: "development",
    host: "0.0.0.0",
    port: 3000,
    logLevel: "info",
    jwtSecret: "",
    localBrokerUrl: "localhost",
    localBrokerPort: 1883,
    cloudBrokerUrl: "",
    cloudBrokerPort: 8883,
    mqttTopicPrefix: "ah/2/NCS",
    databaseUrl: "",
    frontendApiUrl: "",
    frontendWsUrl: "",
  });

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    try {
      setLoading(true);
      const data = await apiService.getBrokerConfig();
      if (data) {
        setConfig({
          nodeEnv: data.nodeEnv || "development",
          host: data.host || "0.0.0.0",
          port: data.port || 3000,
          logLevel: data.logLevel || "info",
          jwtSecret: data.jwtSecret || "",
          localBrokerUrl: data.localBrokerUrl || "",
          localBrokerPort: data.localBrokerPort || 1883,
          cloudBrokerUrl: data.cloudBrokerUrl || "",
          cloudBrokerPort: data.cloudBrokerPort || 8883,
          mqttTopicPrefix: data.mqttTopicPrefix || "ah/2/NCS",
          databaseUrl: data.databaseUrl || "",
          frontendApiUrl: data.frontendApiUrl || "",
          frontendWsUrl: data.frontendWsUrl || "",
        });
      }
    } catch (error) {
      console.error("Error fetching broker config:", error);
      showToastNotification("Failed to load connection settings", "error");
    } finally {
      setLoading(false);
    }
  };

  const showToastNotification = (
    message: string,
    type: "success" | "error" = "success"
  ) => {
    setToastMessage(message);
    setToastType(type);
    setShowToast(true);
    setTimeout(() => {
      setShowToast(false);
    }, 4000);
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      await apiService.updateBrokerConfig(config);
      showToastNotification("Connection settings updated. Changes will apply on next reconnect.", "success");
    } catch (error: any) {
      console.error("Error saving broker config:", error);
      showToastNotification(error.message || "Failed to save connection settings", "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-12 h-12 border-4 border-[#0D5A96] border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  // Double check admin role at the component level
  if (user?.role !== "ADMIN" && user?.role !== "SUPER_ADMIN") {
    return (
      <div className="flex items-center justify-center h-full min-h-[400px]">
        <div className="bg-red-50 text-red-600 p-8 rounded-xl text-center shadow border border-red-100 max-w-md">
          <ShieldAlert className="w-16 h-16 mx-auto mb-4 text-red-500" />
          <h2 className="text-2xl font-bold mb-2">Access Denied</h2>
          <p className="text-red-600/80">
            You do not have administrative privileges to view or modify critical system connections.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 relative">
      {/* Header */}
      <div className="p-6 bg-white shadow rounded-lg border border-gray-100 flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Server className="w-6 h-6 text-[#0D5A96]" />
            Connection Settings
          </h2>
          <p className="text-sm text-gray-600 mt-1">
            Configure local and cloud MQTT broker parameters. (Requires restart/reconnect to take effect fully)
          </p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-2 px-5 py-2.5 bg-[#0D5A96] text-white rounded-lg hover:bg-opacity-90 transition-opacity font-medium disabled:opacity-50"
        >
          {saving ? <Loader className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {saving ? "Saving..." : "Save Config"}
        </button>
      </div>

      {/* System Settings */}
      <div className="bg-white rounded-lg shadow border border-gray-100 p-6">
        <h3 className="text-lg font-semibold text-gray-800 mb-4 pb-2 border-b">System & Environment Settings</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Environment Mode</label>
            <select
              value={config.nodeEnv}
              onChange={(e) => setConfig({ ...config, nodeEnv: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] outline-none transition"
            >
              <option value="development">Development</option>
              <option value="production">Production</option>
              <option value="test">Test</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Log Level</label>
            <select
              value={config.logLevel}
              onChange={(e) => setConfig({ ...config, logLevel: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] outline-none transition"
            >
              <option value="info">Info</option>
              <option value="debug">Debug</option>
              <option value="warn">Warn</option>
              <option value="error">Error</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Host Binding</label>
            <input
              type="text"
              value={config.host}
              onChange={(e) => setConfig({ ...config, host: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] outline-none transition"
              placeholder="0.0.0.0"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Application Port</label>
            <input
              type="number"
              value={config.port}
              onChange={(e) => setConfig({ ...config, port: parseInt(e.target.value) || 3000 })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] outline-none transition"
              placeholder="3000"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">JWT Application Secret</label>
            <input
              type="password"
              value={config.jwtSecret}
              onChange={(e) => setConfig({ ...config, jwtSecret: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] outline-none transition"
              placeholder="A strong, completely randomized 32-character phrase."
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Frontend API URL (used by Dashboard to find Backend)</label>
            <input
              type="text"
              value={config.frontendApiUrl}
              onChange={(e) => setConfig({ ...config, frontendApiUrl: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] outline-none transition"
              placeholder="http://localhost:3000"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">Frontend WebSocket URL (used for real-time notifications)</label>
            <input
              type="text"
              value={config.frontendWsUrl}
              onChange={(e) => setConfig({ ...config, frontendWsUrl: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] outline-none transition"
              placeholder="ws://localhost:3000"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Local Broker Config */}
        <div className="bg-white rounded-lg shadow border border-gray-100 p-6">
          <h3 className="text-lg font-semibold text-gray-800 mb-4 pb-2 border-b">Local Broker Settings</h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Host / IP</label>
              <input
                type="text"
                value={config.localBrokerUrl}
                onChange={(e) => setConfig({ ...config, localBrokerUrl: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] outline-none transition"
                placeholder="e.g., 192.168.1.100 or localhost"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Port</label>
              <input
                type="number"
                value={config.localBrokerPort}
                onChange={(e) => setConfig({ ...config, localBrokerPort: parseInt(e.target.value) || 1883 })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] outline-none transition"
                placeholder="1883"
              />
            </div>
          </div>
        </div>

        {/* Cloud Broker Config */}
        <div className="bg-white rounded-lg shadow border border-gray-100 p-6">
          <h3 className="text-lg font-semibold text-gray-800 mb-4 pb-2 border-b">Cloud/Remote Broker Settings</h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Host / URL</label>
              <input
                type="text"
                value={config.cloudBrokerUrl}
                onChange={(e) => setConfig({ ...config, cloudBrokerUrl: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] outline-none transition"
                placeholder="e.g., m12.cloudmqtt.com"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Port</label>
              <input
                type="number"
                value={config.cloudBrokerPort}
                onChange={(e) => setConfig({ ...config, cloudBrokerPort: parseInt(e.target.value) || 8883 })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] outline-none transition"
                placeholder="8883"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">MQTT Topic Prefix</label>
              <input
                type="text"
                value={config.mqttTopicPrefix}
                onChange={(e) => setConfig({ ...config, mqttTopicPrefix: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] outline-none transition"
                placeholder="e.g., ah/2/NCS"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow border border-gray-100 p-6">
        <h3 className="text-lg font-semibold text-gray-800 mb-4 pb-2 border-b">Database Connection Settings</h3>
        <div className="grid grid-cols-1 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">PostgreSQL Database URL</label>
            <input
              type="text"
              value={config.databaseUrl}
              onChange={(e) => setConfig({ ...config, databaseUrl: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#0D5A96] outline-none transition"
              placeholder="postgresql://user:password@localhost:5433/ncs_db?schema=public"
            />
          </div>
        </div>
      </div>

      <Toast
        message={toastMessage}
        type={toastType}
        isVisible={showToast}
        onClose={() => setShowToast(false)}
      />
    </div>
  );
};

export default ConnectionSettingsDashboard;
