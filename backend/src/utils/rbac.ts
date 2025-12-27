import { prisma } from '../server';
import { UserRole } from '@prisma/client';

/**
 * Get list of station IDs that a user can access
 */
export async function getUserAccessibleStations(
  userId: string,
  userRole: UserRole
): Promise<string[]> {
  // ADMIN and MANAGER can access all stations
  if (userRole === 'ADMIN' || userRole === 'MANAGER') {
    const allStations = await prisma.station.findMany({
      where: { isActive: true },
      select: { id: true },
    });
    return allStations.map(s => s.id);
  }

  // SHIFT_INCHARGE - only assigned stations
  if (userRole === 'SHIFT_INCHARGE') {
    const assignments = await prisma.userStationAssignment.findMany({
      where: {
        userId,
        isActive: true,
      },
      select: { stationId: true },
    });
    return assignments.map(a => a.stationId);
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
  if (userRole === 'ADMIN' || userRole === 'MANAGER') {
    return true;
  }

  if (userRole === 'SHIFT_INCHARGE') {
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
  action: 'create_user' | 'manage_user' | 'manage_station' | 'export_excel' | 'view_all'
): boolean {
  switch (action) {
    case 'create_user':
    case 'manage_user':
      return userRole === 'ADMIN' || userRole === 'MANAGER';
    case 'manage_station':
      return userRole === 'ADMIN' || userRole === 'MANAGER';
    case 'export_excel':
      return userRole === 'ADMIN';
    case 'view_all':
      return userRole === 'ADMIN' || userRole === 'MANAGER';
    default:
      return false;
  }
}

