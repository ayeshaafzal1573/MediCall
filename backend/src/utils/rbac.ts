import { UserRole } from "@prisma/client";
import { prisma } from "../server";

const ACCESS_LEVELS: Record<UserRole, number> = {
  ADMIN: 100,
  HON: 80,
  HN: 60,
  SNI: 40,
};

export async function getUserAccessibleStations(
  userId: string,
  userRole: UserRole,
): Promise<string[]> {
  if (userRole === "ADMIN" || userRole === "HON") {
    const allStations = await prisma.station.findMany({
      where: { isActive: true },
      select: { id: true },
    });
    return allStations.map((s) => s.id);
  }

  if (userRole === "HN" || userRole === "SNI") {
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
): Promise<boolean> {
  if (userRole === "ADMIN" || userRole === "HON") return true;

  if (userRole === "HN" || userRole === "SNI") {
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
): Promise<boolean> {
  const accessLevel = ACCESS_LEVELS[userRole] || 0;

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
