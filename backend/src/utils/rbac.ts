import { prisma } from "../server";
import { UserRole } from "@prisma/client";

/**
 * Get list of station IDs that a user can access
 */
export async function getUserAccessibleStations(
  userId: string,
  userRole: UserRole,
  roleId?: string,
): Promise<string[]> {
  // If we have a dynamic role ID, fetch its permissions
  if (roleId) {
    const role = await prisma.role.findUnique({ where: { id: roleId } });
    if (role && role.canAccessAllStations) {
      const allStations = await prisma.station.findMany({
        where: { isActive: true },
        select: { id: true },
      });
      return allStations.map((s) => s.id);
    }
  }

  // Fallback to hardcoded logic if dynamic role check didn't pass or roleId missing
  if (userRole === "ADMIN" || userRole === "HON") {
    const allStations = await prisma.station.findMany({
      where: { isActive: true },
      select: { id: true },
    });
    return allStations.map((s) => s.id);
  }

  // HN and SNI - only assigned stations
  if (userRole === "HN" || userRole === "SNI" || roleId) {
    const assignments = await prisma.userStationAssignment.findMany({
      where: {
        userId,
        isActive: true,
      },
      select: { stationId: true },
    });
    return assignments.map((a) => a.stationId);
  }

  return [];
}

/**
 * Check if user has access to a specific station
 */
export async function hasStationAccess(
  userId: string,
  userRole: UserRole,
  stationId: string,
  roleId?: string,
): Promise<boolean> {
  // If we have a dynamic role ID, fetch its permissions
  if (roleId) {
    const role = await prisma.role.findUnique({ where: { id: roleId } });
    if (role && role.canAccessAllStations) {
      return true;
    }
  }

  if (userRole === "ADMIN" || userRole === "HON") {
    return true;
  }

  if (userRole === "HN" || userRole === "SNI" || roleId) {
    const assignment = await prisma.userStationAssignment.findFirst({
      where: {
        userId,
        stationId,
        isActive: true,
      },
    });
    return !!assignment;
  }

  return false;
}

/**
 * Check if user can perform an action based on role
 */
export async function canPerformAction(
  userRole: UserRole,
  action:
    | "create_user"
    | "manage_user"
    | "manage_station"
    | "export_excel"
    | "view_all",
  roleId?: string,
): Promise<boolean> {
  let accessLevel = 0;

  if (roleId) {
    const role = await prisma.role.findUnique({ where: { id: roleId } });
    if (role) accessLevel = role.accessLevel;
  }

  // Map legacy roles to access levels if dynamic role not found
  if (accessLevel === 0) {
    switch (userRole) {
      case "ADMIN":
        accessLevel = 100;
        break;
      case "HON":
        accessLevel = 80;
        break;
      case "HN":
        accessLevel = 60;
        break;
      case "SNI":
        accessLevel = 40;
        break;
    }
  }

  switch (action) {
    case "create_user":
    case "manage_user":
      // Require access level >= 100 for user management (Admin)
      return accessLevel >= 100;
    case "manage_station":
      // Require access level >= 80 for station management (Admin/HON)
      return accessLevel >= 80;
    case "export_excel":
      // Require access level >= 60 for export (Admin/HON/HN)
      return accessLevel >= 60;
    case "view_all":
      // Require access level >= 80 to view all wards
      return accessLevel >= 80;
    default:
      return false;
  }
}
