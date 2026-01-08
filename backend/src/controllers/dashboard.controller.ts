import { FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '../server';
import { getUserAccessibleStations } from '../utils/rbac';

export class DashboardController {
  /**
   * Get overview dashboard data
   */
  static async getOverview(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const validated = (request as any).validated;
    const { startDate, endDate, roomId, stationId, responseTimeFilter } = validated?.query || request.query || {};

    // Get accessible stations
    const stationIds = await getUserAccessibleStations(user.id, user.role);

    // Build where clause
    const where: any = {
      eventType: 'CALL',
      stationId: stationIds.length > 0 ? { in: stationIds } : undefined,
    };

    if (startDate) {
      where.timestamp = { ...where.timestamp, gte: new Date(startDate) };
    }
    if (endDate) {
      where.timestamp = { ...where.timestamp, lte: new Date(endDate) };
    }
    if (roomId) {
      where.roomId = roomId;
    }
    if (stationId && stationIds.includes(stationId)) {
      where.stationId = stationId;
    }

    // Helper to get current shift time range (local server time)
    const now = new Date();
    const hour = now.getHours();
    const minute = now.getMinutes();
    const currentMinutes = hour * 60 + minute;

    const morningStart = 8 * 60 + 30; // 08:30
    const eveningStart = 14 * 60 + 30; // 14:30
    const nightStart = 20 * 60 + 30; // 20:30

    let shiftStart: Date;
    let shiftEnd: Date;

    if (currentMinutes >= morningStart && currentMinutes < eveningStart) {
      // Morning shift today
      shiftStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        8,
        30,
        0,
        0
      );
      shiftEnd = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        14,
        30,
        0,
        0
      );
    } else if (currentMinutes >= eveningStart && currentMinutes < nightStart) {
      // Evening shift today
      shiftStart = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        14,
        30,
        0,
        0
      );
      shiftEnd = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        20,
        30,
        0,
        0
      );
    } else {
      // Night shift: 20:30 - 08:30 next day
      if (currentMinutes >= nightStart) {
        // Same-day night start, next-day end
        shiftStart = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
          20,
          30,
          0,
          0
        );
        shiftEnd = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() + 1,
          8,
          30,
          0,
          0
        );
      } else {
        // After midnight but before 08:30 → previous day's night shift
        shiftStart = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() - 1,
          20,
          30,
          0,
          0
        );
        shiftEnd = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
          8,
          30,
          0,
          0
        );
      }
    }

    // Determine what to fetch based on responseTimeFilter
    // "all" = Active calls (PENDING/IN_PROGRESS)
    // Other values = Resolved calls filtered by response time
    let callsQuery: any;
    
    if (responseTimeFilter && responseTimeFilter !== 'all') {
      // Fetch RESOLVED calls filtered by response time for CURRENT SHIFT ONLY
      const responseTimeRanges: Record<string, { gte?: number; lte?: number; lt?: number; gt?: number }> = {
        less3: { lt: 180 }, // Less than 3 minutes (0 to 179 seconds)
        '3to5': { gte: 180, lte: 300 }, // 3-5 minutes (180 to 300 seconds)
        '5to10': { gte: 300, lte: 600 }, // 5-10 minutes (300 to 600 seconds)
        more10: { gt: 600 }, // More than 10 minutes (> 600 seconds)
      };

      const rangeFilter = responseTimeRanges[responseTimeFilter];
      if (!rangeFilter) {
        // Invalid filter, fall back to active calls
        responseTimeFilter = 'all';
      } else {
        callsQuery = {
          where: {
            ...where,
            eventType: 'CALL', // Only CALL events, not RESET events
            status: 'RESOLVED',
            responseTimeSeconds: { 
              not: null,
              ...rangeFilter
            },
            timestamp: {
              gte: shiftStart,
              lt: shiftEnd,
            },
          },
        include: {
          port: {
            include: {
              device: {
                include: {
                  room: {
                    include: {
                      station: {
                        include: { floor: true },
                      },
                    },
                  },
                },
              },
            },
          },
          loggedByUser: {
            select: {
              id: true,
              name: true,
              role: true,
            },
          },
        },
        orderBy: [
          { timestamp: 'desc' },
        ],
      };
      }
    }
    
    if (!callsQuery) {
      // Fallback to active calls if filter was invalid or 'all'
      // Fetch active calls (PENDING or IN_PROGRESS status) for CURRENT SHIFT ONLY
      // PENDING = Call is active and waiting to be resolved
      // IN_PROGRESS = Call is being handled by a nurse
      callsQuery = {
        where: {
          ...where,
          status: { in: ['PENDING', 'IN_PROGRESS'] },
          timestamp: {
            gte: shiftStart,
            lt: shiftEnd,
          },
        },
        include: {
          port: {
            include: {
              device: {
                include: {
                  room: {
                    include: {
                      station: {
                        include: { floor: true },
                      },
                    },
                  },
                },
              },
            },
          },
          loggedByUser: {
            select: {
              id: true,
              name: true,
              role: true,
            },
          },
        },
        orderBy: [
          { status: 'asc' },
          { timestamp: 'desc' },
        ],
      };
    }

    const callsRaw = await prisma.callEvent.findMany(callsQuery);

    // Map nested relations to top-level fields expected by frontend
    const activeCalls = callsRaw.map((call) => {
      const room = (call as any).port?.device?.room || null;
      const station = room?.station || null;

      return {
        ...call,
        room,
        station,
      };
    });

    // ALWAYS calculate active calls count for stats (regardless of filter)
    // Use the EXACT same query structure as when filter is 'all' to ensure sync
    // This ensures card count matches table count when filter is 'all'
    const activeCallsStatsWhere = {
      ...where,
      status: { in: ['PENDING', 'IN_PROGRESS'] },
      timestamp: {
        gte: shiftStart,
        lt: shiftEnd,
      },
    };
    
    const activeCallsCountForStats = await prisma.callEvent.count({
      where: activeCallsStatsWhere,
    });
    
    // When filter is 'all', verify counts match (for debugging)
    if ((responseTimeFilter === 'all' || !responseTimeFilter) && activeCalls.length !== activeCallsCountForStats) {
      // If counts don't match, log a warning - they should match since queries are identical
      // This helps debug sync issues
      console.warn(`[Dashboard] Active calls count mismatch: findMany returned ${activeCalls.length}, COUNT returned ${activeCallsCountForStats}. Using COUNT for card.`);
    }

    // Get total stats for the current shift window only
    // Total Calls = All CALL events in current shift (both resolved and in-progress)
    const shiftWhere = {
      ...where,
      eventType: 'CALL', // Only count CALL events, not RESET events
      timestamp: {
        gte: shiftStart,
        lt: shiftEnd,
      },
    };

    const totalCalls = await prisma.callEvent.count({
      where: shiftWhere,
    });

    // Resolved calls = CALL events that have been resolved (have a corresponding RESET or status=RESOLVED)
    // We check for CALL events that are RESOLVED, or we can check for RESET events in the same shift
    const resolvedCalls = await prisma.callEvent.count({
      where: {
        ...shiftWhere,
        status: "RESOLVED",
      },
    });

    // Avg Response Time = Average of responseTimeSeconds from RESOLVED calls only
    // We need to get RESOLVED CALL events that have responseTimeSeconds
    const avgResponseTimeResult = await prisma.callEvent.aggregate({
      where: {
        eventType: "CALL",
        status: "RESOLVED",
        responseTimeSeconds: { not: null },
        stationId: stationIds.length > 0 ? { in: stationIds } : undefined,
        timestamp: {
          gte: shiftStart,
          lt: shiftEnd,
        },
      },
      _avg: {
        responseTimeSeconds: true,
      },
    });

    const avgResponseTimeSeconds = avgResponseTimeResult._avg.responseTimeSeconds || 0;

    return {
      stats: {
        activeCalls: activeCallsCountForStats, // Always use the separate active calls count (current shift only)
        totalCallsToday: totalCalls,
        avgResponseTime: avgResponseTimeSeconds > 0 ? Math.round((avgResponseTimeSeconds / 60) * 10) / 10 : 0, // Convert to minutes, round to 1 decimal
        completionRate: totalCalls > 0 ? (resolvedCalls / totalCalls) * 100 : 0,
      },
      activeCalls: activeCalls, // This contains either active calls or resolved calls based on filter
      recentCalls: activeCalls.slice(0, 50),
    };
  }

  /**
   * Get call frequency data
   */
  static async getCallFrequency(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const validated = (request as any).validated;
    const { startDate, endDate, roomId, stationId } = validated?.query || request.query || {};

    const stationIds = await getUserAccessibleStations(user.id, user.role);

    const where: any = {
      eventType: 'CALL',
      stationId: stationIds.length > 0 ? { in: stationIds } : undefined,
    };

    if (startDate) {
      where.timestamp = { ...where.timestamp, gte: new Date(startDate) };
    }
    if (endDate) {
      where.timestamp = { ...where.timestamp, lte: new Date(endDate) };
    }
    if (roomId) {
      where.roomId = roomId;
    }
    if (stationId && stationIds.includes(stationId)) {
      where.stationId = stationId;
    }

    const calls = await prisma.callEvent.findMany({
      where,
      include: {
        port: {
          include: {
            device: {
              include: {
                room: true,
              },
            },
          },
        },
      },
      orderBy: { timestamp: 'asc' },
    });

    // Group by date and shift
    const trends: Array<{
      date: string;
      morning: number;
      evening: number;
      night: number;
    }> = [];

    const callsByShift: Record<string, number> = {
      MORNING: 0,
      EVENING: 0,
      NIGHT: 0,
    };

    calls.forEach((call) => {
      const date = new Date(call.timestamp).toISOString().split('T')[0];
      callsByShift[call.shift] = (callsByShift[call.shift] || 0) + 1;

      let trend = trends.find((t) => t.date === date);
      if (!trend) {
        trend = { date, morning: 0, evening: 0, night: 0 };
        trends.push(trend);
      }
      trend[call.shift.toLowerCase() as 'morning' | 'evening' | 'night']++;
    });

    const responseTimes = calls.map(() => 0); // Placeholder
    const responseTimeValues = responseTimes.filter((rt): rt is number => rt > 0);

    return {
      totalCalls: calls.length,
      callsByShift,
      trends,
      min: responseTimeValues.length > 0 ? Math.min(...responseTimeValues) : 0,
      max: responseTimeValues.length > 0 ? Math.max(...responseTimeValues) : 0,
      avg: responseTimeValues.length > 0
        ? responseTimeValues.reduce((a, b) => a + b, 0) / responseTimeValues.length
        : 0,
    };
  }

  /**
   * Get response time data
   */
  static async getResponseTime(request: FastifyRequest, reply: FastifyReply) {
    const user = (request as any).user;
    const validated = (request as any).validated;
    const { startDate, endDate, roomId, stationId, responseTimeFilter } = validated?.query || request.query || {};

    const stationIds = await getUserAccessibleStations(user.id, user.role);

    const where: any = {
      eventType: 'RESET',
      responseTimeSeconds: { not: null },
      stationId: stationIds.length > 0 ? { in: stationIds } : undefined,
    };

    if (startDate) {
      where.timestamp = { ...where.timestamp, gte: new Date(startDate) };
    }
    if (endDate) {
      where.timestamp = { ...where.timestamp, lte: new Date(endDate) };
    }
    if (roomId) {
      where.roomId = roomId;
    }
    if (stationId && stationIds.includes(stationId)) {
      where.stationId = stationId;
    }

    // Filter by response time range
    if (responseTimeFilter && responseTimeFilter !== 'all') {
      const ranges: Record<string, { gte?: number; lte?: number; lt?: number; gt?: number }> = {
        less3: { lt: 180 }, // Less than 3 minutes
        '3to5': { gte: 180, lte: 300 }, // 3-5 minutes
        '5to10': { gte: 300, lte: 600 }, // 5-10 minutes
        more10: { gt: 600 }, // More than 10 minutes
      };
      if (ranges[responseTimeFilter]) {
        where.responseTimeSeconds = ranges[responseTimeFilter];
      }
    }

    const resets = await prisma.callEvent.findMany({
      where,
      include: {
        port: {
          include: {
            device: {
              include: {
                room: true,
              },
            },
          },
        },
      },
      orderBy: { timestamp: 'asc' },
    });

    const responseTimes = resets
      .map((r) => r.responseTimeSeconds)
      .filter((rt): rt is number => rt !== null);

    // Group by date and shift
    const trends: Array<{
      date: string;
      morning: number;
      evening: number;
      night: number;
      total: number;
    }> = [];

    const responseTimeByShift: Record<string, number> = {
      MORNING: 0,
      EVENING: 0,
      NIGHT: 0,
    };

    resets.forEach((reset) => {
      const date = new Date(reset.timestamp).toISOString().split('T')[0];
      const responseTime = reset.responseTimeSeconds || 0;

      if (responseTimeByShift[reset.shift] === undefined) {
        responseTimeByShift[reset.shift] = 0;
      }
      responseTimeByShift[reset.shift] += responseTime;

      let trend = trends.find((t) => t.date === date);
      if (!trend) {
        trend = { date, morning: 0, evening: 0, night: 0, total: 0 };
        trends.push(trend);
      }
      trend[reset.shift.toLowerCase() as 'morning' | 'evening' | 'night'] += responseTime;
      trend.total += responseTime;
    });

    // Calculate averages
    Object.keys(responseTimeByShift).forEach((shift) => {
      const count = resets.filter((r) => r.shift === shift).length;
      if (count > 0) {
        responseTimeByShift[shift] = responseTimeByShift[shift] / count;
      }
    });

    return {
      avgResponseTime: responseTimes.length > 0
        ? responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length
        : 0,
      responseTimeByShift,
      trends,
      min: responseTimes.length > 0 ? Math.min(...responseTimes) : 0,
      max: responseTimes.length > 0 ? Math.max(...responseTimes) : 0,
      avg: responseTimes.length > 0
        ? responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length
        : 0,
    };
  }
}

