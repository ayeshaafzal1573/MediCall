Now I have all the information I need. Here is the comprehensive implementation plan.
Implementation Plan: Nurse Calling System Amendments & New Features
Phase 1: Critical Fixes (Amendments 1-2)
1.1 Resolved Remarks Editing
Problem: Remarks are read-only once a call is marked Resolved. SNI can only add remarks when needsRemark() returns true (responseTime > 300s). ADMIN/HON/HN see a tooltip-only display with no edit capability.
Files to modify:
- frontend/src/pages/dashboard/components/OverviewDashboard.tsx (lines 1051-1094)
Changes:
- In the <td> for the Remarks column, replace the current logic:
- For all roles (SNI, ADMIN, HON, HN): if call.remarks exists, show it as editable text input (not just a tooltip). Add an edit icon button that toggles between display mode and edit mode.
- When in edit mode, show <input> pre-filled with call.remarks and a "Save" button.
- The existing handleSaveRemark function (line 370) already handles saving; extend it to also update the remarks for resolved calls.
- Remove the needsRemark() guard for the edit UI - all roles should be able to edit any remark at any time.
- Keep the needsRemark() logic only for the mandatory remark prompting (the red-highlighted input for SNI with unresolved >5min calls).
Specific code pattern:
// Instead of the current ternary that shows tooltip for existing remarks:
// Add an "isEditingRemarks" state: Record<string, boolean>
// When isEditingRemarks[call.id] is true, show input + Save
// When false, show the remark text with an edit pencil icon on hover
// For calls WITHOUT remarks: show "Add" button that enters editing mode
Backend: No changes needed - EventController.updateRemarks already accepts any role (the requireRole('SNI') middleware on the route at event.routes.ts:93 must be updated to also allow ADMIN, HON, HN).
- backend/src/routes/event.routes.ts (line 93): Change requireRole('SNI') to requireRole('SNI', 'ADMIN', 'HON', 'HN').
1.2 Local Development Issue (Blank/Stale Page on Load)
Root cause analysis: The HospitalDashboard.tsx has two competing effects that both set the active tab:
1. useEffect at line 125 syncs activeTab from URL on location change
2. useEffect at line 388 sets default tab based on user role on initial load (uses hasSetDefaultTab ref)
The issue is that on initial Vite HMR reload or cold load, the getInitialTab() function (line 73) correctly parses the URL, but the default-tab effect (line 388) fires after and overrides the URL-based tab with "overview" or "devices", causing a flash/blank state. Additionally, the WebSocket connect() call at line 186 may fire before the auth token is fully validated, causing a race condition.
Files to modify:
- frontend/src/pages/dashboard/components/HospitalDashboard.tsx
Changes:
- Merge the two sync effects into a single useEffect that:
1. First checks if URL has a valid tab -> use it
2. Only falls back to role-based default if URL path is /dashboard or /dashboard/
3. Remove the separate hasSetDefaultTab ref logic entirely
- Move the websocketService.connect() call to after the first successful apiService.verify() in AuthContext.tsx, not in the dashboard mount
- Add a loading gate: don't render any tab content until activeTab is resolved from URL
Specific changes:
// Replace the two effects at lines 125-152 and 386-401 with one:
useEffect(() => {
  const path = location.pathname;
  const tabFromPath = path.split("/").pop() as TabKey;
  const validTabs: TabKey[] = [...];
  
  if (validTabs.includes(tabFromPath)) {
    setActiveTab(tabFromPath);
  } else {
    // Only apply default for base /dashboard path
    const defaultTab = (user?.role === "ADMIN" || (user?.roleRef?.accessLevel ?? 0) >= 100)
      ? "devices" : "overview";
    setActiveTab(defaultTab);
    navigate(`/dashboard/${defaultTab}`, { replace: true });
  }
}, [location.pathname]); // Remove user dependency to avoid re-triggering
Phase 2: Metric & Calculation Fixes (Amendments 3-5)
2.1 Wait Time Sorting
File to modify: frontend/src/pages/dashboard/components/OverviewDashboard.tsx
Changes:
- Import and use the useTableSort hook (already exists at hooks/useTableSort.ts)
- Wrap the displayedData through useTableSort to enable sortable column headers
- Add click handlers on the "Wait Time" / "Response Time" column header
- The Wait Time column needs a computed sort key: for active calls, sort by timestamp (newest-first = longest wait); for resolved calls, sort by responseTimeSeconds
Implementation:
// Add after the displayedData useMemo:
const { sortedData: tableSortedData, handleSort, getSortIcon, getSortClass } = useTableSort(
  displayedData.map(d => ({
    ...d,
    waitTimeSeconds: d.status === "PENDING" || d.status === "IN_PROGRESS"
      ? (Date.now() - new Date(d.timestamp).getTime()) / 1000
      : d.responseTimeSeconds ?? 0,
  })),
  { key: "waitTimeSeconds", direction: "desc" },
  "overview-wait-time"
);
Then update the table <th> for Wait Time to include onClick={() => handleSort("waitTimeSeconds")} and display getSortIcon("waitTimeSeconds").
2.2 Average Response Time - Exclude >5min Outliers
Problem: The requirement says "Calls exceeding 5 minutes should not be included in the Average Response Time" based on the "configured Outlier Threshold." Currently the backend uses outlierThreshold (default 600s = 10min) but the requirement says 5 min (300s).
Analysis: The current getOutlierThreshold() returns the RESPONSE_TIME_OUTLIER_THRESHOLD from system_config (default 600). The requirement says "based on the configured Outlier Threshold" and mentions 5 minutes. This means the system should use the Response Time Threshold (which defaults to 300s/5min, stored as RESPONSE_TIME_THRESHOLD) rather than the outlier threshold (600s).
Files to modify:
- backend/src/controllers/overview.controller.ts (line 274-288)
- backend/src/controllers/responsetime.controller.ts (lines 20, 91-93)
- backend/src/utils/config.ts - add a getResponseTimeThreshold() function
- frontend/src/pages/dashboard/components/OverviewDashboard.tsx (lines 519-530 - client-side recalc)
Backend changes:
// In config.ts, add:
const RESPONSE_TIME_KEY = "RESPONSE_TIME_THRESHOLD";
const DEFAULT_RESPONSE_TIME = 300; // 5 minutes

export async function getResponseTimeThreshold(): Promise<number> {
  // Similar caching pattern as getOutlierThreshold
}

// In overview.controller.ts, replace the aggregate query:
// Use getResponseTimeThreshold() instead of getOutlierThreshold()
const responseTimeThreshold = await getResponseTimeThreshold();
// WHERE: responseTimeSeconds: { not: null, lte: responseTimeThreshold }
Frontend changes:
- In displayedStats useMemo (line 523-530), add outlier filtering:
const RESPONSE_TIME_THRESHOLD = 300; // 5 minutes - or fetch from API
const validResolvedCalls = resolvedCalls.filter(
  call => call.responseTimeSeconds !== null && call.responseTimeSeconds <= RESPONSE_TIME_THRESHOLD
);
const avgResponseTime = validResolvedCalls.length > 0
  ? Math.round(((validResolvedCalls.reduce((acc, c) => acc + (c.responseTimeSeconds || 0), 0) / validResolvedCalls.length) / 60) * 10) / 10
  : 0;
2.3 Outlier Validation - Auto-Exclude Based on Threshold
Files to modify:
- backend/src/controllers/overview.controller.ts - onTimeCallsCount calculation (line 110-117)
- backend/src/controllers/responsetime.controller.ts - already filters (line 93)
- frontend/src/pages/dashboard/components/OverviewDashboard.tsx - displayedStats useMemo
Changes:
- Ensure ALL calculations that use responseTimeSeconds exclude values exceeding the configured threshold
- The onTimeCallsCount at line 110 already correctly only counts <300s (on-time calls), but it should also exclude nulls and values > threshold for consistency
- Add a backend endpoint or include threshold in overview response so the frontend can also filter
Backend: In overview.controller.ts, add the threshold to the response:
return {
  stats: { ... },
  config: { responseTimeThreshold },
  activeCalls: activeCalls,
};
Frontend: Store the threshold from the API response and use it in displayedStats calculations.
Phase 3: Reporting Module Restructure (Amendment 6)
3.1 Remove Reporting from Overview, Move to Nav Bar
Files to modify:
- frontend/src/pages/dashboard/components/OverviewDashboard.tsx - remove any inline reporting references
- frontend/src/pages/dashboard/components/HospitalDashboard.tsx - add reporting to regular nav items
Current state: The Reporting page (ReportingDashboard.tsx) is already a separate admin-only tab in the sidebar (line 303-308). There is no "Reporting section" embedded in the Overview page itself - the Overview page only has export buttons (PDF/Excel).
Interpretation: The "Reporting section" being removed from Overview is the export buttons (PDF Export specifically). The "Move into a separate module accessible from the navigation bar" means making the Reporting page accessible to non-admin roles too.
Changes to HospitalDashboard.tsx:
// Move "reporting" from adminNavItems to regularNavItems:
const regularNavItems: NavItem[] = [
  { key: "overview", label: "Overview", icon: Home },
  { key: "LED", label: "LED Dashboard", icon: Bell },
  { key: "frequency", label: "Calls Frequency", icon: BarChart3 },
  { key: "response", label: "Calls Response Time", icon: Clock },
  { key: "reporting", label: "Reporting", icon: FileText },  // ADD HERE
];

// Remove from adminNavItems
Changes to OverviewDashboard.tsx:
- Remove the PDF export button section entirely (lines 840-913)
- Keep only the Excel export for ADMIN/HON/HN if desired, or remove all exports from Overview
Phase 4: Row Highlighting & Per-User Metrics (Amendments 7-8)
4.1 Threshold-Based Row Highlighting
File to modify: frontend/src/pages/dashboard/components/OverviewDashboard.tsx
Changes:
- Fetch the configured threshold (from system_config via API, or use a hardcoded default of 300s/5min)
- Add a new API endpoint GET /api/config/threshold that returns the response time threshold, OR include it in the overview response
- In the table row rendering (line 973), add conditional background color:
// Determine if row exceeds threshold
const exceedsThreshold = (call.status === "PENDING" || call.status === "IN_PROGRESS")
  ? (now.getTime() - new Date(call.timestamp).getTime()) / 1000 > responseTimeThreshold
  : (call.responseTimeSeconds ?? 0) > responseTimeThreshold;

// Apply row class:
<tr className={`... ${exceedsThreshold ? 'bg-rose-50 border-l-4 border-l-rose-500' : 'hover:bg-slate-50/40'}`}>
Backend: Create a new route GET /api/config/threshold in threshold.routes.ts (already exists at backend/src/routes/threshold.routes.ts) that returns the current threshold value. The frontend will fetch this on mount and cache it.
4.2 Per-User Metrics
Files to modify:
- backend/src/controllers/overview.controller.ts - replace aggregate avg with per-user query
- backend/src/controllers/responsetime.controller.ts - add per-user grouping
- frontend/src/pages/dashboard/components/OverviewDashboard.tsx - display per-user stats
- frontend/src/pages/dashboard/components/CallsResponseTimeDashboard.tsx - display per-user stats
Backend changes in overview.controller.ts:
// Replace the single aggregate with a per-user groupBy:
const perUserAvgResponse = await prisma.callEvent.groupBy({
  by: ['loggedByUserId'],
  where: {
    ...where,
    eventType: "CALL",
    status: "RESOLVED",
    responseTimeSeconds: { not: null, lte: responseTimeThreshold },
    timestamp: { gte: timeWindowStart, lt: timeWindowEnd },
  },
  _avg: { responseTimeSeconds: true },
  _count: { responseTimeSeconds: true },
});

// Resolve user names:
const userIds = perUserAvgResponse.map(r => r.loggedByUserId).filter(Boolean);
const users = await prisma.user.findMany({
  where: { id: { in: userIds } },
  select: { id: true, name: true },
});
const userMap = new Map(users.map(u => [u.id, u.name]));

const perUserMetrics = perUserAvgResponse.map(r => ({
  userId: r.loggedByUserId,
  userName: userMap.get(r.loggedByUserId) || 'Unknown',
  avgResponseTimeSeconds: r._avg.responseTimeSeconds || 0,
  callCount: r._count.responseTimeSeconds,
}));

// Overall avg for the KPI card (keep as fallback):
const overallAvg = perUserMetrics.length > 0
  ? perUserMetrics.reduce((sum, u) => sum + u.avgResponseTimeSeconds * u.callCount, 0) /
    perUserMetrics.reduce((sum, u) => sum + u.callCount, 0)
  : 0;
Return both avgResponseTime (overall, for the KPI card) and perUserMetrics (for detailed breakdown).
Frontend changes:
- Add a "Per-User Response Time" section below the KPI cards or within the Response Time dashboard
- Show a small table or chart with each user's avg response time and call count
Phase 5: New Features (Features 1-3)
5.1 Admin-Configurable LED Dashboard
Files to modify:
- backend/prisma/full_schema.sql - add led_dashboard_stations table
- backend/src/controllers/led.controller.ts - filter by configured stations
- frontend/src/pages/dashboard/components/LEDDashboard.tsx - use configured stations
- New admin page or section in ShiftTimingsConfigDashboard.tsx for LED ward config
- frontend/src/services/api.ts - add LED config CRUD endpoints
Database migration:
CREATE TABLE "led_dashboard_configs" (
    "id" TEXT NOT NULL,
    "stationId" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "led_dashboard_configs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "led_dashboard_configs_stationId_fkey" FOREIGN KEY ("stationId") REFERENCES "stations"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX "led_dashboard_configs_stationId_key" ON "led_dashboard_configs"("stationId");
Backend changes:
- New CRUD endpoints: GET/POST/DELETE /api/led-dashboard-config
- led.controller.ts: Filter stations by led_dashboard_configs when fetching LED data
Frontend changes:
- LEDDashboard.tsx (line 117-132): Replace the apiService.getStations() call with a new apiService.getLEDDashboardConfig() that returns only configured stations
- Add an admin UI section (in ShiftTimingsConfig or a new tab) with a multi-select to choose which wards appear on the LED dashboard
5.2 Shift-Based Filters
Files to modify:
- frontend/src/pages/dashboard/components/CallsFrequencyDashboard.tsx - add shift filter buttons
- frontend/src/pages/dashboard/components/CallsResponseTimeDashboard.tsx - add shift filter buttons
- frontend/src/pages/dashboard/components/OverviewDashboard.tsx - add shift filter
- backend/src/controllers/callsfrequency.controller.ts - accept shift filter param
- backend/src/controllers/responsetime.controller.ts - accept shift filter param
- backend/src/controllers/overview.controller.ts - accept shift filter param
Frontend pattern (for each dashboard):
// Add shift filter state:
const [shiftFilter, setShiftFilter] = useState<"all" | "MORNING" | "EVENING" | "NIGHT">("all");

// Add toggle buttons in the filter bar:
<div className="flex gap-1 bg-slate-100 rounded-lg p-1">
  {["all", "MORNING", "EVENING", "NIGHT"].map(shift => (
    <button key={shift} onClick={() => setShiftFilter(shift)}
      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all
        ${shiftFilter === shift ? 'bg-white shadow text-slate-900' : 'text-slate-500 hover:text-slate-700'}`}>
      {shift === "all" ? "All Shifts" : shift}
    </button>
  ))}
</div>
Backend changes: Add shift query parameter support to each controller's where clause:
if (shift && shift !== "all") {
  where.shift = shift;
}
For Custom Date Range: When "All Shifts" is selected with a custom date range, the backend should return data from all shifts within that range (no shift filter applied).
5.3 Wait Time Filters
Files to modify:
- frontend/src/pages/dashboard/components/OverviewDashboard.tsx - add filter dropdowns
- backend/src/controllers/overview.controller.ts - accept new filter params
New filters to add to the Overview page filter bar:
1. User filter: Dropdown of loggedByUser names, filter by loggedByUserId
2. Room Type filter: Dropdown of room types, filter by room.roomType
3. Station filter: Dropdown of stations (already partially exists for SNI)
4. Status filter: PENDING / IN_PROGRESS / RESOLVED / ALL
Frontend: Add UniversalDropdown components for each filter, update displayedData useMemo to apply all filters.
Backend: Extend the overview query to accept userId, roomType, and status parameters.
Phase 6: Remarks Features (Features 4-8)
6.1 Filled/Unfilled Remarks Filter
File to modify: frontend/src/pages/dashboard/components/OverviewDashboard.tsx
Changes:
- Add a filter dropdown: "All" / "Filled" / "Unfilled"
- Apply client-side filter on displayedData:
if (remarksFilter === "filled") {
  data = data.filter(call => call.remarks && call.remarks.trim() !== "");
} else if (remarksFilter === "unfilled") {
  data = data.filter(call => !call.remarks || call.remarks.trim() === "");
}
6.2 Shift Incharge Filter (Replace Location Filter)
Files to modify:
- frontend/src/pages/dashboard/components/OverviewDashboard.tsx - replace Location concept with Shift Incharge
- Backend: The loggedByUserId / loggedBy field tracks which SNI logged the call
Changes:
- Add a UniversalDropdown for "Shift Incharge" that lists unique loggedBy / loggedByUser.name values from the current data
- Filter displayedData by loggedByUserId
6.3 HON Remarks Editing
Already addressed in Phase 1 (Amendment 1). The backend route event.routes.ts:93 currently uses requireRole('SNI') - change to requireRole('SNI', 'ADMIN', 'HON', 'HN'). The frontend already shows the remarks column for HON (line 957) but only as read-only tooltip. Phase 1 adds edit capability for all roles.
6.4 Remarks Audit Logs
Database migration:
CREATE TABLE "remarks_audit_logs" (
    "id" TEXT NOT NULL,
    "callEventId" TEXT NOT NULL,
    "previousRemark" TEXT,
    "updatedRemark" TEXT NOT NULL,
    "updatedByUserId" TEXT NOT NULL,
    "updatedAt TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP",
    CONSTRAINT "remarks_audit_logs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "remarks_audit_logs_callEventId_fkey" FOREIGN KEY ("callEventId") REFERENCES "call_events"("id") ON DELETE CASCADE,
    CONSTRAINT "remarks_audit_logs_updatedByUserId_fkey" FOREIGN KEY ("updatedByUserId") REFERENCES "users"("id") ON DELETE RESTRICT
);
CREATE INDEX "remarks_audit_logs_callEventId_idx" ON "remarks_audit_logs"("callEventId");
CREATE INDEX "remarks_audit_logs_updatedByUserId_idx" ON "remarks_audit_logs"("updatedByUserId");
Backend changes:
- backend/src/controllers/event.controller.ts updateRemarks() method: Before updating, fetch the current remark. After updating, insert a record into remarks_audit_logs:
const previousRemark = event.remarks;
// ... update callEvent ...
await prisma.remarksAuditLog.create({
  data: {
    callEventId: eventId,
    previousRemark,
    updatedRemark: remarks,
    updatedByUserId: user.id,
  }
});
Prisma schema: Add RemarksAuditLog model to schema.prisma.
New endpoints:
- GET /api/events/:eventId/audit-logs - returns audit history for a call
- GET /api/audit-logs - returns all audit logs (admin only, for Reporting)
6.5 Reporting Visibility for Admin
File to modify: frontend/src/pages/admin/components/ReportingDashboard.tsx
Changes:
- Add a new tab/section within the Reporting page for "Remarks Audit History"
- Fetch audit logs from GET /api/audit-logs?startDate=...&endDate=...
- Display a table with columns: Call ID, Location, Room, Previous Remark, Updated Remark, Updated By, Date & Time
- Add search and date range filters similar to the existing login logs section
Phase 7: Multi-Shift User Handling (Feature 9)
7.1 Multi-Shift User Records
Analysis: The call_events table already stores a shift column that is set at event creation time based on the current shift. Records are already separated by shift inherently.
Changes needed:
- Ensure the shift filter properly queries the shift column on call_events
- The user_station_assignments table has a shift column - a user can have multiple rows for the same station with different shifts
- When a user is assigned to Morning + Evening, they should see data from both shifts when "All Shifts" is selected
Backend: The existing getUserAccessibleStations() function doesn't filter by shift - it returns all stations the user has access to. This is correct for multi-shift users. The shift filtering is applied at the query level based on the filter parameter.
Frontend: The shift filter (Phase 5.2) handles this - "All Shifts" shows combined data, specific shift shows filtered data.
Implementation Order (Recommended)
Priority	Task
P0	1.2 Local Dev Fix
P0	1.1 Resolved Remarks Editing
P0	6.3 HON Remarks Editing (backend route)
P1	2.2 Avg Response Time Threshold Fix
P1	2.3 Outlier Validation
P1	4.1 Row Highlighting
P1	3.1 Reporting Module Restructure
P2	2.1 Wait Time Sorting
P2	6.1 Filled/Unfilled Filter
P2	6.2 Shift Incharge Filter
P2	5.2 Shift-Based Filters
P2	5.3 Wait Time Filters
P3	4.2 Per-User Metrics
P3	6.4 Remarks Audit Logs (DB + Backend)
P3	6.5 Reporting Audit View
P3	5.1 Admin-Configurable LED Dashboard
P4	7.1 Multi-Shift User Handling
Database Migrations Required
1. remarks_audit_logs table - for audit trail (Phase 6.4)
2. led_dashboard_configs table - for admin-configurable LED wards (Phase 5.1)
3. Update system_config seed data - add RESPONSE_TIME_THRESHOLD key with value 300 (Phase 2.2)
New API Endpoints Required
Endpoint	Method
/api/config/threshold	GET
/api/events/:eventId/audit-logs	GET
/api/audit-logs	GET
/api/led-dashboard-config	GET
/api/led-dashboard-config	POST
/api/led-dashboard-config/:stationId	DELETE
Questions & Assumptions
1. Assumption: The "5 minutes" in Amendment 4 refers to the RESPONSE_TIME_THRESHOLD config value (default 300s). If the admin configures this to a different value, the exclusion uses that value.
2. Assumption: "Per-User Metrics" replaces the single avgResponseTime KPI card value with a per-user breakdown table, but the KPI card still shows an overall average for quick reference.
3. Assumption: The "Admin-Configurable LED Dashboard" adds a small config section (could be in the existing "Shift Timings & LED Config" page) rather than an entirely new sidebar tab.
4. Assumption: Multi-shift user handling primarily ensures that the shift filter works correctly with the existing shift column on call_events - no major schema changes needed.
5. Note: The Prisma schema in schema.prisma appears to be a partial/stale version. The full schema is maintained in full_schema.sql. New migrations should be created via prisma migrate to keep both in sync.