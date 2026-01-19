import { prisma } from "../server";
import { UserRole } from "@prisma/client";

/**
 * Get list of station IDs that a user can access
 */
export async function getUserAccessibleStations(
  userId: string,
  userRole: UserRole
): Promise<string[]> {
  // ADMIN and HOUSE_OF_NURSING can access all stations
  if (userRole === "ADMIN" || userRole === "HOUSE_OF_NURSING") {
    const allStations = await prisma.station.findMany({
      where: { isActive: true },
      select: { id: true },
    });
    return allStations.map((s) => s.id);
  }

  // HOUSE_NURSING and SHIFT_INCHARGE - only assigned stations
  if (userRole === "HOUSE_NURSING" || userRole === "SHIFT_INCHARGE") {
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
  if (userRole === "ADMIN" || userRole === "HOUSE_OF_NURSING") {
    return true;
  }

  if (userRole === "HOUSE_NURSING" || userRole === "SHIFT_INCHARGE") {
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
      return userRole === "ADMIN" || userRole === "HOUSE_OF_NURSING";
    case "export_excel":
      // Admin, HON, and HN can export
      return (
        userRole === "ADMIN" ||
        userRole === "HOUSE_OF_NURSING" ||
        userRole === "HOUSE_NURSING"
      );
    case "view_all":
      // Admin and HON can view all stations
      return userRole === "ADMIN" || userRole === "HOUSE_OF_NURSING";
    default:
      return false;
  }
}
