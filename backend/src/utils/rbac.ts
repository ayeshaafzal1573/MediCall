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

  if (userRole === "ADMIN" || userRole === "HON" || userRole === "HN") {
    const allStations = await prisma.station.findMany({
      where: { isActive: true },
      select: { id: true },
    });
    return allStations.map((s) => s.id);
  }

  if (userRole === "SNI" || roleId) {
    const assignments = await prisma.userStationAssignment.findMany({
      where: { userId, isActive: true },
      select: { stationId: true },
    });
    return assignments.map((a) => a.stationId);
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

  if (userRole === "ADMIN" || userRole === "HON" || userRole === "HN") {
    return true;
  }

  if (userRole === "HN" || userRole === "SNI" || roleId) {
    const assignment = await prisma.userStationAssignment.findFirst({
      where: { userId, stationId, isActive: true },
    });
    return !!assignment;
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
