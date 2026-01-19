import { PrismaClient, PortType } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Starting comprehensive hospital database seed...\n");

  // ============================================
  // 1. CREATE ROOM TYPE CONFIGS
  // ============================================
  console.log("🏷️  Creating room type configurations...");

  const roomTypePrivate = await prisma.roomTypeConfig.upsert({
    where: { code: "PRIVATE_ROOM" },
    update: {},
    create: {
      code: "PRIVATE_ROOM",
      name: "Private Room",
      shortName: "Pvt. Room",
      description: "Private room with single bed + toilet",
      isDefault: true,
      isActive: true,
    },
  });

  const roomTypeSemiPrivateM = await prisma.roomTypeConfig.upsert({
    where: { code: "SEMI_PRIVATE_M" },
    update: {},
    create: {
      code: "SEMI_PRIVATE_M",
      name: "Semi-Private Male",
      shortName: "S-Pvt Bed-M",
      description: "Semi-private bed for male patients",
      isDefault: true,
      isActive: true,
    },
  });

  const roomTypeSemiPrivateF = await prisma.roomTypeConfig.upsert({
    where: { code: "SEMI_PRIVATE_F" },
    update: {},
    create: {
      code: "SEMI_PRIVATE_F",
      name: "Semi-Private Female",
      shortName: "S-Pvt Bed-F",
      description: "Semi-private bed for female patients",
      isDefault: true,
      isActive: true,
    },
  });

  const roomTypeGeneralWardM = await prisma.roomTypeConfig.upsert({
    where: { code: "GENERAL_WARD_M" },
    update: {},
    create: {
      code: "GENERAL_WARD_M",
      name: "General Ward Male",
      shortName: "GW-M",
      description: "General ward for male patients",
      isDefault: true,
      isActive: true,
    },
  });

  const roomTypeGeneralWardF = await prisma.roomTypeConfig.upsert({
    where: { code: "GENERAL_WARD_F" },
    update: {},
    create: {
      code: "GENERAL_WARD_F",
      name: "General Ward Female",
      shortName: "GW-F",
      description: "General ward for female patients",
      isDefault: true,
      isActive: true,
    },
  });

  const roomTypeGeneralWard = await prisma.roomTypeConfig.upsert({
    where: { code: "GENERAL_WARD" },
    update: {},
    create: {
      code: "GENERAL_WARD",
      name: "General Ward",
      shortName: "General Ward",
      description: "General ward (unspecified)",
      isDefault: true,
      isActive: true,
    },
  });

  console.log("✅ Room type configurations created\n");

  // ============================================
  // 2. CREATE FLOORS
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
  // 3. CREATE STATIONS (WARDS)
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
  // 4. CREATE WARD-1 ROOMS (201-220) - PRIVATE ROOMS
  // ============================================
  console.log("🚪 Creating Ward-1 rooms (201-220)...");
  for (let roomNum = 201; roomNum <= 220; roomNum++) {
    await prisma.room.upsert({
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
        roomTypeId: roomTypePrivate.id,
        displayName: `Private Room ${roomNum}`,
        description: "Private room with bed and toilet",
        isActive: true,
      },
    });
  }
  console.log("✅ Ward-1: 20 private rooms created (201-220)\n");

  // ============================================
  // 4. CREATE WARD-2 ROOMS (252-282) - SEMI-PRIVATE & GENERAL WARDS
  // ============================================
  console.log("🚪 Creating Ward-2 rooms (252-282)...");

  // Group 1: S-Pvt Bed-M (252-254) - 3 rooms, shared toilet T-252
  for (let roomNum = 252; roomNum <= 254; roomNum++) {
    await prisma.room.upsert({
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
        roomTypeId: roomTypeSemiPrivateM.id,
        displayName: `Semi-Private Bed Male ${roomNum}`,
        description: "Semi-private male room with shared toilet T-252",
        isActive: true,
      },
    });
  }

  // Group 2: S-Pvt Bed-M (255-257) - 3 rooms, shared toilet T-255
  for (let roomNum = 255; roomNum <= 257; roomNum++) {
    await prisma.room.upsert({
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
        roomTypeId: roomTypeSemiPrivateM.id,
        displayName: `Semi-Private Bed Male ${roomNum}`,
        description: "Semi-private male room with shared toilet T-255",
        isActive: true,
      },
    });
  }

  // Group 3: GW-F (258-261) - 4 rooms, shared toilet T-258
  for (let roomNum = 258; roomNum <= 261; roomNum++) {
    await prisma.room.upsert({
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
        roomTypeId: roomTypeGeneralWardF.id,
        displayName: `General Ward Female ${roomNum}`,
        description: "General ward female room with shared toilet T-258",
        isActive: true,
      },
    });
  }

  // Group 4: GW-M (262-265) - 4 rooms, shared toilet T-262
  for (let roomNum = 262; roomNum <= 265; roomNum++) {
    await prisma.room.upsert({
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
        roomTypeId: roomTypeGeneralWardM.id,
        displayName: `General Ward Male ${roomNum}`,
        description: "General ward male room with shared toilet T-262",
        isActive: true,
      },
    });
  }

  // Note: Rooms 266-269 are NOT created (gap in room numbers)

  // Group 5: GW-F (270-273) - 4 rooms, shared toilet T-270
  for (let roomNum = 270; roomNum <= 273; roomNum++) {
    await prisma.room.upsert({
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
        roomTypeId: roomTypeGeneralWardF.id,
        displayName: `General Ward Female ${roomNum}`,
        description: "General ward female room with shared toilet T-270",
        isActive: true,
      },
    });
  }

  // Group 6: S-Pvt Bed-F (274-276) - 3 rooms, shared toilet T-274
  for (let roomNum = 274; roomNum <= 276; roomNum++) {
    await prisma.room.upsert({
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
        roomTypeId: roomTypeSemiPrivateF.id,
        displayName: `Semi-Private Bed Female ${roomNum}`,
        description: "Semi-private female room with shared toilet T-274",
        isActive: true,
      },
    });
  }

  // Group 7: S-Pvt Bed-F (277-279) - 3 rooms, shared toilet T-277
  for (let roomNum = 277; roomNum <= 279; roomNum++) {
    await prisma.room.upsert({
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
        roomTypeId: roomTypeSemiPrivateF.id,
        displayName: `Semi-Private Bed Female ${roomNum}`,
        description: "Semi-private female room with shared toilet T-277",
        isActive: true,
      },
    });
  }

  // Group 8: S-Pvt Bed-M (280-282) - 3 rooms, shared toilet T-280
  for (let roomNum = 280; roomNum <= 282; roomNum++) {
    await prisma.room.upsert({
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
        roomTypeId: roomTypeSemiPrivateM.id,
        displayName: `Semi-Private Bed Male ${roomNum}`,
        description: "Semi-private male room with shared toilet T-280",
        isActive: true,
      },
    });
  }
  console.log("✅ Ward-2: 27 rooms created (252-257, 258-265, 270-282)\n");

  // ============================================
  // 5. CREATE WARD-3 ROOMS (301-314, 351-358) - SECOND FLOOR
  // ============================================
  console.log("🚪 Creating Ward-3 rooms (301-314, 351-358)...");

  // Rooms 301-314: Private Rooms (14 rooms)
  for (let roomNum = 301; roomNum <= 314; roomNum++) {
    await prisma.room.upsert({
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
        roomTypeId: roomTypePrivate.id,
        displayName: `Private Room ${roomNum}`,
        description: "Private room with bed and toilet",
        isActive: true,
      },
    });
  }

  // Rooms 351-354: General Ward (shared toilet T-001)
  for (let roomNum = 351; roomNum <= 354; roomNum++) {
    await prisma.room.upsert({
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
        roomTypeId: roomTypeGeneralWard.id,
        displayName: `General Ward ${roomNum}`,
        description: "General ward with shared toilet T-001",
        isActive: true,
      },
    });
  }

  // Rooms 355-358: General Ward (shared toilet T-002)
  for (let roomNum = 355; roomNum <= 358; roomNum++) {
    await prisma.room.upsert({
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
        roomTypeId: roomTypeGeneralWard.id,
        displayName: `General Ward ${roomNum}`,
        description: "General ward with shared toilet T-002",
        isActive: true,
      },
    });
  }
  console.log(
    "✅ Ward-3: 22 rooms created (301-314: 14 private, 351-358: 8 general)\n"
  );

  // ============================================
  // 6. CREATE BEDS AND TOILETS FOR ALL ROOMS (deviceId = null)
  // ============================================
  console.log("🛏️  Creating beds and toilets for all rooms...");

  const allRooms = await prisma.room.findMany({
    include: { roomType: true },
  });
  let bedCount = 0;
  let toiletCount = 0;

  for (const room of allRooms) {
    // Create Bed for each room (deviceId = null)
    await prisma.devicePort.upsert({
      where: { portId: `B-${room.roomNumber}` },
      update: {},
      create: {
        deviceId: null, // No device assigned yet
        roomId: room.id,
        portNumber: 1, // Bed is typically port 1
        portId: `B-${room.roomNumber}`,
        portType: PortType.BED,
        displayName: `Bed - Room ${room.roomNumber}`,
        mqttTopic: "", // Will be set when device is assigned
        isActive: true,
      },
    });
    bedCount++;

    // Create Toilet based on room grouping
    let toiletPortId: string;
    let toiletDisplayName: string;

    // Check if this is a private room (has its own toilet)
    if (
      room.roomType.code === "PRIVATE_ROOM" ||
      (parseInt(room.roomNumber) >= 300 && parseInt(room.roomNumber) <= 314)
    ) {
      // Private room - individual toilet
      toiletPortId = `T-${room.roomNumber}`;
      toiletDisplayName = `Toilet - Room ${room.roomNumber}`;
    } else {
      // Shared toilet logic based on room groupings
      const roomNum = parseInt(room.roomNumber);

      // Ward-2 shared toilet mappings
      if (roomNum >= 252 && roomNum <= 254) {
        toiletPortId = "T-252";
        toiletDisplayName = "Shared Toilet T-252 (Rooms 252-254)";
      } else if (roomNum >= 255 && roomNum <= 257) {
        toiletPortId = "T-255";
        toiletDisplayName = "Shared Toilet T-255 (Rooms 255-257)";
      } else if (roomNum >= 258 && roomNum <= 261) {
        toiletPortId = "T-258";
        toiletDisplayName = "Shared Toilet T-258 (Rooms 258-261)";
      } else if (roomNum >= 262 && roomNum <= 265) {
        toiletPortId = "T-262";
        toiletDisplayName = "Shared Toilet T-262 (Rooms 262-265)";
      } else if (roomNum >= 270 && roomNum <= 273) {
        toiletPortId = "T-270";
        toiletDisplayName = "Shared Toilet T-270 (Rooms 270-273)";
      } else if (roomNum >= 274 && roomNum <= 276) {
        toiletPortId = "T-274";
        toiletDisplayName = "Shared Toilet T-274 (Rooms 274-276)";
      } else if (roomNum >= 277 && roomNum <= 279) {
        toiletPortId = "T-277";
        toiletDisplayName = "Shared Toilet T-277 (Rooms 277-279)";
      } else if (roomNum >= 280 && roomNum <= 282) {
        toiletPortId = "T-280";
        toiletDisplayName = "Shared Toilet T-280 (Rooms 280-282)";
      } else if (roomNum >= 351 && roomNum <= 354) {
        toiletPortId = "T-001";
        toiletDisplayName = "Shared Toilet T-001 (Rooms 351-354)";
      } else if (roomNum >= 355 && roomNum <= 358) {
        toiletPortId = "T-002";
        toiletDisplayName = "Shared Toilet T-002 (Rooms 355-358)";
      } else {
        // Default individual toilet
        toiletPortId = `T-${room.roomNumber}`;
        toiletDisplayName = `Toilet - Room ${room.roomNumber}`;
      }
    }

    // Create toilet (will not duplicate if already exists due to shared toilets)
    const existingToilet = await prisma.devicePort.findUnique({
      where: { portId: toiletPortId },
    });

    if (!existingToilet) {
      await prisma.devicePort.create({
        data: {
          deviceId: null, // No device assigned yet
          roomId: room.id,
          portNumber: 2, // Toilet is typically port 2
          portId: toiletPortId,
          portType: PortType.TOILET,
          displayName: toiletDisplayName,
          mqttTopic: "", // Will be set when device is assigned
          isActive: true,
        },
      });
      toiletCount++;
    }
  }

  console.log(`✅ Beds created: ${bedCount} beds (deviceId = null)`);
  console.log(`✅ Toilets created: ${toiletCount} toilets (deviceId = null)\n`);

  // ============================================
  // 7. CREATE USERS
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
  // 8. ASSIGN USERS TO STATIONS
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
  // 9. CREATE SYSTEM CONFIG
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
  // 10. CREATE LED INDICATOR CONFIGURATION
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
  console.log("   • Rooms: 69 total");
  console.log("     - Ward-1: 20 private rooms (201-220)");
  console.log("     - Ward-2: 27 rooms (252-257, 258-265, 270-282)");
  console.log("     - Ward-3: 22 rooms (301-314: private, 351-358: general)");
  console.log(`   • Beds: ${bedCount} (all with deviceId = null)`);
  console.log(`   • Toilets: ${toiletCount} (all with deviceId = null)`);
  console.log("   • Devices: 0 (created when devices connect via MQTT)");
  console.log(
    "   • Users: 4 (Admin, House of Nursing, House Nursing, Shift-Incharge)"
  );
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
  console.log("\n📝 Next Steps:");
  console.log("   1. Connect devices via MQTT (devices will be auto-created)");
  console.log("   2. Assign beds/toilets to devices via Beds Dashboard");
  console.log("   3. Configure port types via MQTT (Location Type command)");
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
