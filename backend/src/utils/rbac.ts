import { prisma } from "../server";
import { UserRole } from "@prisma/client";

/**
 * Get list of station IDs that a user can access
 */
export async function getUserAccessibleStations(
  userId: string,
  userRole: UserRole
): Promise<string[]> {
  // ADMIN and HON can access all stations
  if (userRole === "ADMIN" || userRole === "HON") {
    const allStations = await prisma.station.findMany({
      where: { isActive: true },
      select: { id: true },
    });
    return allStations.map((s) => s.id);
  }

  // HN and SNI - only assigned stations
  if (userRole === "HN" || userRole === "SNI") {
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
  stationId: string
): Promise<boolean> {
  if (userRole === "ADMIN" || userRole === "HON") {
    return true;
  }

  if (userRole === "HN" || userRole === "SNI") {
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
export function canPerformAction(
  userRole: UserRole,
  action:
    | "create_user"
    | "manage_user"
    | "manage_station"
    | "export_excel"
    | "view_all"
): boolean {
  switch (action) {
    case "create_user":
    case "manage_user":
      // Only Admin can manage users
      return userRole === "ADMIN";
    case "manage_station":
      // Only Admin and HON can manage stations
      return userRole === "ADMIN" || userRole === "HON";
    case "export_excel":
      // Admin, HON, and HN can export
      return (
        userRole === "ADMIN" ||
        userRole === "HON" ||
        userRole === "HN"
      );
    case "view_all":
      // Admin and HON can view all stations
      return userRole === "ADMIN" || userRole === "HON";
    default:
      return false;
  }
}
