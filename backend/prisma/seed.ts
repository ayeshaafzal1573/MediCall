import { PrismaClient, RoomType } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Starting comprehensive hospital database seed...\n");

  // ============================================
  // 1. CREATE FLOORS
  // ============================================
  console.log("📊 Creating floors...");
  const floor1 = await prisma.floor.upsert({
    where: { floorNumber: "1" },
    update: {},
    create: {
      floorNumber: "1",
      name: "First Floor",
      isActive: true,
    },
  });

  const floor2 = await prisma.floor.upsert({
    where: { floorNumber: "2" },
    update: {},
    create: {
      floorNumber: "2",
      name: "Second Floor",
      isActive: true,
    },
  });
  console.log("✅ Floors created: First Floor, Second Floor\n");

  // ============================================
  // 2. CREATE STATIONS (WARDS)
  // ============================================
  console.log("🏥 Creating stations (wards)...");
  const ward1 = await prisma.station.upsert({
    where: {
      floorId_name: {
        floorId: floor1.id,
        name: "Ward-1",
      },
    },
    update: {},
    create: {
      floorId: floor1.id,
      name: "Ward-1",
      description: "First Floor - Private Rooms",
      screenName: "Ward 1 Display",
      isActive: true,
    },
  });

  const ward2 = await prisma.station.upsert({
    where: {
      floorId_name: {
        floorId: floor1.id,
        name: "Ward-2",
      },
    },
    update: {},
    create: {
      floorId: floor1.id,
      name: "Ward-2",
      description: "First Floor - Semi-Private & General Wards",
      screenName: "Ward 2 Display",
      isActive: true,
    },
  });

  const ward3 = await prisma.station.upsert({
    where: {
      floorId_name: {
        floorId: floor2.id,
        name: "Ward-3",
      },
    },
    update: {},
    create: {
      floorId: floor2.id,
      name: "Ward-3",
      description: "Second Floor - Private & General Wards",
      screenName: "Ward 3 Display",
      isActive: true,
    },
  });
  console.log("✅ Stations created: Ward-1, Ward-2, Ward-3\n");

  // ============================================
  // 3. CREATE WARD-1 ROOMS (201-220) - PRIVATE ROOMS
  // ============================================
  console.log("🚪 Creating Ward-1 rooms (201-220)...");
  for (let roomNum = 201; roomNum <= 220; roomNum++) {
    const room = await prisma.room.upsert({
      where: {
        stationId_roomNumber: {
          stationId: ward1.id,
          roomNumber: roomNum.toString(),
        },
      },
      update: {},
      create: {
        stationId: ward1.id,
        roomNumber: roomNum.toString(),
        roomType: RoomType.PRIVATE_ROOM,
        displayName: `Private Room ${roomNum}`,
        description: "Private room with bed and toilet",
        isActive: true,
      },
    });

    // Create Device for this room
    const device = await prisma.device.upsert({
      where: { deviceId: `D-${roomNum}` },
      update: {},
      create: {
        deviceId: `D-${roomNum}`,
        roomId: room.id,
        displayName: `Device for Room ${roomNum}`,
        totalPorts: 6,
        status: "ACTIVE",
        connectionStatus: "OFFLINE",
        testMode: false,
      },
    });

    // Create Bed Port (Port 1)
    await prisma.devicePort.upsert({
      where: { portId: `B-${roomNum}` },
      update: {},
      create: {
        deviceId: device.id,
        portNumber: 1,
        portId: `B-${roomNum}`,
        portType: "BED",
        displayName: `Bed ${roomNum}`,
        mqttTopic: `ah/2/NCS/D-${roomNum}/1/t`,
        isActive: true,
        isShared: false,
      },
    });

    // Create Toilet Port (Port 2)
    await prisma.devicePort.upsert({
      where: { portId: `T-${roomNum}` },
      update: {},
      create: {
        deviceId: device.id,
        portNumber: 2,
        portId: `T-${roomNum}`,
        portType: "TOILET",
        displayName: `Toilet ${roomNum}`,
        mqttTopic: `ah/2/NCS/D-${roomNum}/2/t`,
        isActive: true,
        isShared: false,
      },
    });
  }
  console.log("✅ Ward-1: 20 private rooms created (201-220)\n");

  // ============================================
  // 4. CREATE WARD-2 ROOMS (252-282) - SEMI-PRIVATE & GENERAL WARDS
  // ============================================
  console.log("🚪 Creating Ward-2 rooms (252-282)...");

  // Rooms 252-254: Semi-Private Male with shared toilet T-252
  for (let roomNum = 252; roomNum <= 254; roomNum++) {
    const room = await prisma.room.upsert({
      where: {
        stationId_roomNumber: {
          stationId: ward2.id,
          roomNumber: roomNum.toString(),
        },
      },
      update: {},
      create: {
        stationId: ward2.id,
        roomNumber: roomNum.toString(),
        roomType: RoomType.SEMI_PRIVATE_M,
        displayName: `Semi-Private Bed Male ${roomNum}`,
        isActive: true,
      },
    });

    const device = await prisma.device.upsert({
      where: { deviceId: `D-${roomNum}` },
      update: {},
      create: {
        deviceId: `D-${roomNum}`,
        roomId: room.id,
        displayName: `Device for Room ${roomNum}`,
        totalPorts: 6,
        status: "ACTIVE",
        connectionStatus: "OFFLINE",
      },
    });

    // Bed port
    await prisma.devicePort.upsert({
      where: { portId: `B-${roomNum}` },
      update: {},
      create: {
        deviceId: device.id,
        portNumber: 1,
        portId: `B-${roomNum}`,
        portType: "BED",
        displayName: `Bed ${roomNum}`,
        mqttTopic: `ah/2/NCS/D-${roomNum}/1/t`,
        isActive: true,
      },
    });

    // Only room 252 has the shared toilet port
    if (roomNum === 252) {
      await prisma.devicePort.upsert({
        where: { portId: "T-252" },
        update: {},
        create: {
          deviceId: device.id,
          portNumber: 2,
          portId: "T-252",
          portType: "TOILET",
          displayName: "Shared Toilet 252-254",
          mqttTopic: `ah/2/NCS/D-252/2/t`,
          isActive: true,
          isShared: true,
          sharedToiletId: "T-252",
        },
      });
    }
  }

  // Rooms 255-257: Semi-Private Male with shared toilet T-255
  for (let roomNum = 255; roomNum <= 257; roomNum++) {
    const room = await prisma.room.upsert({
      where: {
        stationId_roomNumber: {
          stationId: ward2.id,
          roomNumber: roomNum.toString(),
        },
      },
      update: {},
      create: {
        stationId: ward2.id,
        roomNumber: roomNum.toString(),
        roomType: RoomType.SEMI_PRIVATE_M,
        displayName: `Semi-Private Bed Male ${roomNum}`,
        isActive: true,
      },
    });

    const device = await prisma.device.upsert({
      where: { deviceId: `D-${roomNum}` },
      update: {},
      create: {
        deviceId: `D-${roomNum}`,
        roomId: room.id,
        totalPorts: 6,
        status: "ACTIVE",
        connectionStatus: "OFFLINE",
      },
    });

    await prisma.devicePort.upsert({
      where: { portId: `B-${roomNum}` },
      update: {},
      create: {
        deviceId: device.id,
        portNumber: 1,
        portId: `B-${roomNum}`,
        portType: "BED",
        displayName: `Bed ${roomNum}`,
        mqttTopic: `ah/2/NCS/D-${roomNum}/1/t`,
        isActive: true,
      },
    });

    if (roomNum === 255) {
      await prisma.devicePort.upsert({
        where: { portId: "T-255" },
        update: {},
        create: {
          deviceId: device.id,
          portNumber: 2,
          portId: "T-255",
          portType: "TOILET",
          displayName: "Shared Toilet 255-257",
          mqttTopic: `ah/2/NCS/D-255/2/t`,
          isActive: true,
          isShared: true,
        },
      });
    }
  }

  // Rooms 258-282: General Ward Female (simplified - every 3rd room has shared toilet)
  for (let roomNum = 258; roomNum <= 282; roomNum++) {
    const room = await prisma.room.upsert({
      where: {
        stationId_roomNumber: {
          stationId: ward2.id,
          roomNumber: roomNum.toString(),
        },
      },
      update: {},
      create: {
        stationId: ward2.id,
        roomNumber: roomNum.toString(),
        roomType: RoomType.GENERAL_WARD_F,
        displayName: `General Ward Female ${roomNum}`,
        isActive: true,
      },
    });

    const device = await prisma.device.upsert({
      where: { deviceId: `D-${roomNum}` },
      update: {},
      create: {
        deviceId: `D-${roomNum}`,
        roomId: room.id,
        totalPorts: 6,
        status: "ACTIVE",
        connectionStatus: "OFFLINE",
      },
    });

    await prisma.devicePort.upsert({
      where: { portId: `B-${roomNum}` },
      update: {},
      create: {
        deviceId: device.id,
        portNumber: 1,
        portId: `B-${roomNum}`,
        portType: "BED",
        displayName: `Bed ${roomNum}`,
        mqttTopic: `ah/2/NCS/D-${roomNum}/1/t`,
        isActive: true,
      },
    });

    // Every room divisible by 3 gets a shared toilet
    if (roomNum % 3 === 0) {
      await prisma.devicePort.upsert({
        where: { portId: `T-${roomNum}` },
        update: {},
        create: {
          deviceId: device.id,
          portNumber: 2,
          portId: `T-${roomNum}`,
          portType: "TOILET",
          displayName: `Shared Toilet ${roomNum}`,
          mqttTopic: `ah/2/NCS/D-${roomNum}/2/t`,
          isActive: true,
          isShared: true,
        },
      });
    }
  }
  console.log("✅ Ward-2: 31 rooms created (252-282)\n");

  // ============================================
  // 5. CREATE WARD-3 ROOMS (301-358) - SECOND FLOOR
  // ============================================
  console.log("🚪 Creating Ward-3 rooms (301-358)...");

  // Rooms 301-350: Private Rooms (like Ward-1)
  for (let roomNum = 301; roomNum <= 350; roomNum++) {
    const room = await prisma.room.upsert({
      where: {
        stationId_roomNumber: {
          stationId: ward3.id,
          roomNumber: roomNum.toString(),
        },
      },
      update: {},
      create: {
        stationId: ward3.id,
        roomNumber: roomNum.toString(),
        roomType: RoomType.PRIVATE_ROOM,
        displayName: `Private Room ${roomNum}`,
        isActive: true,
      },
    });

    const device = await prisma.device.upsert({
      where: { deviceId: `D-${roomNum}` },
      update: {},
      create: {
        deviceId: `D-${roomNum}`,
        roomId: room.id,
        totalPorts: 6,
        status: "ACTIVE",
        connectionStatus: "OFFLINE",
      },
    });

    await prisma.devicePort.upsert({
      where: { portId: `B-${roomNum}` },
      update: {},
      create: {
        deviceId: device.id,
        portNumber: 1,
        portId: `B-${roomNum}`,
        portType: "BED",
        displayName: `Bed ${roomNum}`,
        mqttTopic: `ah/2/NCS/D-${roomNum}/1/t`,
        isActive: true,
      },
    });

    await prisma.devicePort.upsert({
      where: { portId: `T-${roomNum}` },
      update: {},
      create: {
        deviceId: device.id,
        portNumber: 2,
        portId: `T-${roomNum}`,
        portType: "TOILET",
        displayName: `Toilet ${roomNum}`,
        mqttTopic: `ah/2/NCS/D-${roomNum}/2/t`,
        isActive: true,
      },
    });
  }

  // Rooms 351-354: General Ward with shared toilet T-001
  for (let roomNum = 351; roomNum <= 354; roomNum++) {
    const room = await prisma.room.upsert({
      where: {
        stationId_roomNumber: {
          stationId: ward3.id,
          roomNumber: roomNum.toString(),
        },
      },
      update: {},
      create: {
        stationId: ward3.id,
        roomNumber: roomNum.toString(),
        roomType: RoomType.GENERAL_WARD,
        displayName: `General Ward ${roomNum}`,
        isActive: true,
      },
    });

    const device = await prisma.device.upsert({
      where: { deviceId: `D-${roomNum}` },
      update: {},
      create: {
        deviceId: `D-${roomNum}`,
        roomId: room.id,
        totalPorts: 6,
        status: "ACTIVE",
        connectionStatus: "OFFLINE",
      },
    });

    await prisma.devicePort.upsert({
      where: { portId: `B-${roomNum}` },
      update: {},
      create: {
        deviceId: device.id,
        portNumber: 1,
        portId: `B-${roomNum}`,
        portType: "BED",
        displayName: `Bed ${roomNum}`,
        mqttTopic: `ah/2/NCS/D-${roomNum}/1/t`,
        isActive: true,
      },
    });

    // Only room 351 gets T-001
    if (roomNum === 351) {
      await prisma.devicePort.upsert({
        where: { portId: "T-001" },
        update: {},
        create: {
          deviceId: device.id,
          portNumber: 2,
          portId: "T-001",
          portType: "TOILET",
          displayName: "Shared Toilet T-001",
          mqttTopic: `ah/2/NCS/D-351/2/t`,
          isActive: true,
          isShared: true,
        },
      });
    }
  }

  // Rooms 355-358: General Ward with shared toilet T-002
  for (let roomNum = 355; roomNum <= 358; roomNum++) {
    const room = await prisma.room.upsert({
      where: {
        stationId_roomNumber: {
          stationId: ward3.id,
          roomNumber: roomNum.toString(),
        },
      },
      update: {},
      create: {
        stationId: ward3.id,
        roomNumber: roomNum.toString(),
        roomType: RoomType.GENERAL_WARD,
        displayName: `General Ward ${roomNum}`,
        isActive: true,
      },
    });

    const device = await prisma.device.upsert({
      where: { deviceId: `D-${roomNum}` },
      update: {},
      create: {
        deviceId: `D-${roomNum}`,
        roomId: room.id,
        totalPorts: 6,
        status: "ACTIVE",
        connectionStatus: "OFFLINE",
      },
    });

    await prisma.devicePort.upsert({
      where: { portId: `B-${roomNum}` },
      update: {},
      create: {
        deviceId: device.id,
        portNumber: 1,
        portId: `B-${roomNum}`,
        portType: "BED",
        displayName: `Bed ${roomNum}`,
        mqttTopic: `ah/2/NCS/D-${roomNum}/1/t`,
        isActive: true,
      },
    });

    if (roomNum === 355) {
      await prisma.devicePort.upsert({
        where: { portId: "T-002" },
        update: {},
        create: {
          deviceId: device.id,
          portNumber: 2,
          portId: "T-002",
          portType: "TOILET",
          displayName: "Shared Toilet T-002",
          mqttTopic: `ah/2/NCS/D-355/2/t`,
          isActive: true,
          isShared: true,
        },
      });
    }
  }
  console.log("✅ Ward-3: 58 rooms created (301-358)\n");

  // ============================================
  // 6. CREATE USERS
  // ============================================
  console.log("👤 Creating users...");
  const adminPassword = await bcrypt.hash("admin123", 10);
  const honPassword = await bcrypt.hash("hon123", 10);
  const hnPassword = await bcrypt.hash("hn123", 10);
  const shiftPassword = await bcrypt.hash("shift123", 10);

  const admin = await prisma.user.upsert({
    where: { email: "admin@ncs.com" },
    update: {},
    create: {
      email: "admin@ncs.com",
      password: adminPassword,
      name: "System Administrator",
      role: "ADMIN",
      isActive: true,
    },
  });

  const houseOfNursing = await prisma.user.upsert({
    where: { email: "hon@ncs.com" },
    update: {},
    create: {
      email: "hon@ncs.com",
      password: honPassword,
      name: "House of Nursing",
      role: "HOUSE_OF_NURSING",
      isActive: true,
    },
  });

  const houseNursing = await prisma.user.upsert({
    where: { email: "hn@ncs.com" },
    update: {},
    create: {
      email: "hn@ncs.com",
      password: hnPassword,
      name: "House Nursing Ward-1",
      role: "HOUSE_NURSING",
      isActive: true,
    },
  });

  const shiftIncharge = await prisma.user.upsert({
    where: { email: "shift@ncs.com" },
    update: {},
    create: {
      email: "shift@ncs.com",
      password: shiftPassword,
      name: "Shift In-charge Ward-1",
      role: "SHIFT_INCHARGE",
      shift: "MORNING",
      isActive: true,
    },
  });
  console.log("✅ Users created\n");

  // ============================================
  // 7. ASSIGN USERS TO STATIONS
  // ============================================
  console.log("🔗 Assigning users to stations...");
  
  // Assign HOUSE_NURSING (HN) to Ward-1 - all shifts (shift = null means all shifts)
  const existingHNAssignment = await prisma.userStationAssignment.findFirst({
    where: {
      userId: houseNursing.id,
      stationId: ward1.id,
      isActive: true,
    },
  });

  if (!existingHNAssignment) {
    await prisma.userStationAssignment.create({
      data: {
        userId: houseNursing.id,
        stationId: ward1.id,
        shift: null, // null = all shifts
        assignedBy: admin.id,
        isActive: true,
      },
    });
  }

  // Assign SHIFT_INCHARGE (SI) to Ward-1 - MORNING shift only
  const existingSIAssignment = await prisma.userStationAssignment.findFirst({
    where: {
      userId: shiftIncharge.id,
      stationId: ward1.id,
      isActive: true,
    },
  });

  if (!existingSIAssignment) {
    await prisma.userStationAssignment.create({
      data: {
        userId: shiftIncharge.id,
        stationId: ward1.id,
        shift: "MORNING", // Specific shift for SI
        assignedBy: admin.id,
        isActive: true,
      },
    });
  }
  console.log("✅ User station assignments created\n");

  // ============================================
  // 8. CREATE SYSTEM CONFIG
  // ============================================
  console.log("⚙️  Creating system configuration...");
  await prisma.systemConfig.upsert({
    where: { key: "SHIFT_MORNING_START" },
    update: {},
    create: {
      key: "SHIFT_MORNING_START",
      value: "08:30",
      category: "SHIFT",
      description: "Morning shift start time",
    },
  });

  await prisma.systemConfig.upsert({
    where: { key: "SHIFT_MORNING_END" },
    update: {},
    create: {
      key: "SHIFT_MORNING_END",
      value: "14:30",
      category: "SHIFT",
      description: "Morning shift end time",
    },
  });

  await prisma.systemConfig.upsert({
    where: { key: "SHIFT_EVENING_START" },
    update: {},
    create: {
      key: "SHIFT_EVENING_START",
      value: "14:30",
      category: "SHIFT",
      description: "Evening shift start time",
    },
  });

  await prisma.systemConfig.upsert({
    where: { key: "SHIFT_EVENING_END" },
    update: {},
    create: {
      key: "SHIFT_EVENING_END",
      value: "20:30",
      category: "SHIFT",
      description: "Evening shift end time",
    },
  });

  await prisma.systemConfig.upsert({
    where: { key: "SHIFT_NIGHT_START" },
    update: {},
    create: {
      key: "SHIFT_NIGHT_START",
      value: "20:30",
      category: "SHIFT",
      description: "Night shift start time",
    },
  });

  await prisma.systemConfig.upsert({
    where: { key: "SHIFT_NIGHT_END" },
    update: {},
    create: {
      key: "SHIFT_NIGHT_END",
      value: "08:30",
      category: "SHIFT",
      description: "Night shift end time",
    },
  });
  console.log("✅ System configuration created\n");

  // ============================================
  // 9. CREATE LED INDICATOR CONFIGURATION
  // ============================================
  console.log("🎨 Creating LED indicator configuration...");
  await prisma.lEDIndicatorConfig.upsert({
    where: { name: "Default" },
    update: {},
    create: {
      name: "Default",
      greenThreshold: 5, // Green indicator: 0 to 5 minutes
      orangeThreshold: 10, // Orange indicator: >5 and <=10 minutes
      // Red indicator: >10 minutes (calculated)
      description: "Default LED dashboard indicator color thresholds",
      isActive: true,
      updatedBy: admin.id,
    },
  });
  console.log("✅ LED indicator configuration created\n");

  // ============================================
  // SUMMARY
  // ============================================
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log("✅ DATABASE SEED COMPLETED SUCCESSFULLY!\n");
  console.log("📊 Summary:");
  console.log("   • Floors: 2 (First Floor, Second Floor)");
  console.log("   • Stations: 3 (Ward-1, Ward-2, Ward-3)");
  console.log("   • Rooms: 109 total");
  console.log("     - Ward-1: 20 private rooms (201-220)");
  console.log("     - Ward-2: 31 rooms (252-282)");
  console.log("     - Ward-3: 58 rooms (301-358)");
  console.log("   • Devices: 109 (1 per room)");
  console.log("   • Ports: 218+ (beds + toilets)");
  console.log("   • Users: 4 (Admin, House of Nursing, House Nursing, Shift-Incharge)");
  console.log("   • System Config: 6 shift settings");
  console.log("   • LED Indicator Config: 1 default configuration");
  console.log("\n📋 Default Login Credentials:");
  console.log("   ADMIN:");
  console.log("     Email: admin@ncs.com");
  console.log("     Password: admin123");
  console.log("   HOUSE_OF_NURSING (HON):");
  console.log("     Email: hon@ncs.com");
  console.log("     Password: hon123");
  console.log("   HOUSE_NURSING (HN):");
  console.log("     Email: hn@ncs.com");
  console.log("     Password: hn123");
  console.log("   SHIFT_INCHARGE (SI):");
  console.log("     Email: shift@ncs.com");
  console.log("     Password: shift123");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");
}

main()
  .catch((e) => {
    console.error("❌ Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
