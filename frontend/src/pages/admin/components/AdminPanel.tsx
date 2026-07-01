import React, { useState } from "react";
import { Bed, Home, Building2, Users, Cpu, Layers, Shield } from "lucide-react";
import BedsDashboard from "./BedsDashboard";
import RoomsDashboard from "./RoomsDashboard";
import StationsDashboard from "./StationsDashboard";
import FloorsDashboard from "./FloorsDashboard";
import StaffManagementDashboard from "./StaffManagementDashboard";
import DevicesDashboard from "./DevicesDashboard";
import StaffRolesDashboard from "./StaffRolesDashboard";

type AdminTab = "beds" | "rooms" | "stations" | "floors" | "staff" | "devices" | "roles";

const AdminPanel: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AdminTab>("beds");

  const tabs = [
    { key: "beds" as AdminTab, label: "Beds", icon: Bed },
    { key: "rooms" as AdminTab, label: "Rooms", icon: Home },
    { key: "stations" as AdminTab, label: "Stations", icon: Building2 },
    { key: "floors" as AdminTab, label: "Floors", icon: Layers },
    { key: "staff" as AdminTab, label: "Staff Management", icon: Users },
    { key: "devices" as AdminTab, label: "Devices", icon: Cpu },
    { key: "roles" as AdminTab, label: "Staff Roles", icon: Shield },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Admin Panel</h1>
          <p className="text-gray-600 mt-1">
            System administration and configuration
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="-mb-px flex space-x-8">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`${
                  activeTab === tab.key
                    ? "border-blue-500 text-blue-600"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                } whitespace-nowrap py-4 px-1 border-b-2 font-medium text-sm flex items-center gap-2`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Dashboard Content */}
      {activeTab === "beds" && <BedsDashboard />}
      {activeTab === "rooms" && <RoomsDashboard />}
      {activeTab === "stations" && <StationsDashboard />}
      {activeTab === "floors" && <FloorsDashboard />}
      {activeTab === "staff" && <StaffManagementDashboard />}
      {activeTab === "devices" && <DevicesDashboard />}
      {activeTab === "roles" && <StaffRolesDashboard />}
    </div>
  );
};

export default AdminPanel;
