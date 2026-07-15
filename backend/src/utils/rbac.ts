import { prisma } from "../server";
import { UserRole } from "@prisma/client";

export async function getUserAccessibleStations(
  userId: string,
  userRole: UserRole,
  roleId?: string,
): Promise<string[]> {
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

  if (userRole === "ADMIN" || userRole === "HON") {
    const allStations = await prisma.station.findMany({
      where: { isActive: true },
      select: { id: true },
    });
    return allStations.map((s) => s.id);
  }

  // HN (floor-wise) and SNI: restricted to assigned stations
  if (userRole === "HN" || userRole === "SNI") {
    const assignments = await prisma.userStationAssignment.findMany({
      where: { userId, isActive: true },
      select: { stationId: true },
    });
    if (assignments.length > 0) {
      return assignments.map((a) => a.stationId);
    }
    // HN fallback: if no station assignments, return all stations
    if (userRole === "HN") {
      const allStations = await prisma.station.findMany({
        where: { isActive: true },
        select: { id: true },
      });
      return allStations.map((s) => s.id);
    }
    return [];
  }

  return [];
}

export async function hasStationAccess(
  userId: string,
  userRole: UserRole,
  stationId: string,
  roleId?: string,
): Promise<boolean> {
  if (roleId) {
    const role = await prisma.role.findUnique({ where: { id: roleId } });
    if (role && role.canAccessAllStations) {
      return true;
    }
  }

  if (userRole === "ADMIN" || userRole === "HON") {
    return true;
  }

  // HN (floor-wise) and SNI: check station assignment
  if (userRole === "HN" || userRole === "SNI") {
    const assignment = await prisma.userStationAssignment.findFirst({
      where: { userId, stationId, isActive: true },
    });
    if (assignment) return true;
    // HN fallback: if no assignments exist, allow access
    if (userRole === "HN") {
      const userAssignments = await prisma.userStationAssignment.findMany({
        where: { userId, isActive: true },
      });
      return userAssignments.length === 0;
    }
    return false;
  }

  return false;
}

export async function canPerformAction(
  userRole: UserRole,
  action: "create_user" | "manage_user" | "manage_station" | "export_excel" | "view_all",
  roleId?: string,
): Promise<boolean> {
  let accessLevel = 0;

  if (roleId) {
    const role = await prisma.role.findUnique({ where: { id: roleId } });
    if (role) accessLevel = role.accessLevel;
  }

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
      return accessLevel >= 100;
    case "manage_station":
      return accessLevel >= 80;
    case "export_excel":
      return accessLevel >= 60;
    case "view_all":
      return accessLevel >= 80;
    default:
      return false;
  }
}
