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
    "✅ Ward-3: 22 rooms created (301-314: 14 private, 351-358: 8 general)\n",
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
  // 7. CREATE ROLES
  // ============================================
  console.log("🔑 Creating roles...");

  const roleAdmin = await prisma.role.upsert({
    where: { code: "ADMIN" },
    update: {},
    create: {
      code: "ADMIN",
      name: "System Administrator",
      description: "Full system access and configuration",
      accessLevel: 100,
      canAccessAllStations: true,
      canAccessAllShifts: true,
      isSystemRole: true,
      isActive: true,
    },
  });

  const roleHON = await prisma.role.upsert({
    where: { code: "HON" },
    update: {},
    create: {
      code: "HON",
      name: "Head of Nursing",
      description: "Overview of all wards and shifts",
      accessLevel: 80,
      canAccessAllStations: true,
      canAccessAllShifts: true,
      isSystemRole: true,
      isActive: true,
    },
  });

  const roleHN = await prisma.role.upsert({
    where: { code: "HN" },
    update: {},
    create: {
      code: "HN",
      name: "Head Nurse",
      description: "Assigned ward management",
      accessLevel: 60,
      canAccessAllStations: false,
      canAccessAllShifts: true,
      isSystemRole: true,
      isActive: true,
    },
  });

  const roleSNI = await prisma.role.upsert({
    where: { code: "SNI" },
    update: {},
    create: {
      code: "SNI",
      name: "Shift Incharge",
      description: "Specific shift and ward management",
      accessLevel: 40,
      canAccessAllStations: false,
      canAccessAllShifts: false,
      isSystemRole: true,
      isActive: true,
    },
  });

  console.log("✅ Roles created: ADMIN, HON, HN, SNI\n");

  // ============================================
  // 8. CREATE USERS (14 accounts total)
  // ============================================
  console.log("👤 Creating users...");
  // Updated password section - only the changed lines
  const adminPassword = await bcrypt.hash("Admin@imam", 10);
  const honPassword = await bcrypt.hash("Hon@imam", 10);
  const hnWard1Password = await bcrypt.hash("Hn@W1", 10);
  const hnWard2Password = await bcrypt.hash("Hn@W2", 10);
  const hnWard3Password = await bcrypt.hash("Hn@W3", 10);
  const sniWard1MorningPassword = await bcrypt.hash("Sni@W1M", 10);
  const sniWard1EveningPassword = await bcrypt.hash("Sni@W1E", 10);
  const sniWard1NightPassword = await bcrypt.hash("Sni@W1N", 10);
  const sniWard2MorningPassword = await bcrypt.hash("Sni@W2M", 10);
  const sniWard2EveningPassword = await bcrypt.hash("Sni@W2E", 10);
  const sniWard2NightPassword = await bcrypt.hash("Sni@W2N", 10);
  const sniWard3MorningPassword = await bcrypt.hash("Sni@W3M", 10);
  const sniWard3EveningPassword = await bcrypt.hash("Sni@W3E", 10);
  const sniWard3NightPassword = await bcrypt.hash("Sni@W3N", 10);

  // ADMIN: 1 account
  const admin = await prisma.user.upsert({
    where: { email: "admin@imamclinic.com" },
    update: {
      roleId: roleAdmin.id,
    },
    create: {
      email: "admin@imamclinic.com",
      password: adminPassword,
      name: "System Administrator",
      role: "ADMIN",
      roleId: roleAdmin.id,
      isActive: true,
    },
  });

  // HON: 1 account (Head of Nursing - All wards & all shifts)
  const hon = await prisma.user.upsert({
    where: { email: "hon@imamclinic.com" },
    update: {
      roleId: roleHON.id,
    },
    create: {
      email: "hon@imamclinic.com",
      password: honPassword,
      name: "Head of Nursing",
      role: "HON",
      roleId: roleHON.id,
      isActive: true,
    },
  });

  // HN: 3 accounts (Head Nurse - Ward-1, Ward-2, Ward-3)
  const hn1 = await prisma.user.upsert({
    where: { email: "hn.ward1@imamclinic.com" },
    update: {
      roleId: roleHN.id,
    },
    create: {
      email: "hn.ward1@imamclinic.com",
      password: hnWard1Password,
      name: "Head Nurse Ward-1",
      role: "HN",
      roleId: roleHN.id,
      isActive: true,
    },
  });

  const hn2 = await prisma.user.upsert({
    where: { email: "hn.ward2@imamclinic.com" },
    update: {
      roleId: roleHN.id,
    },
    create: {
      email: "hn.ward2@imamclinic.com",
      password: hnWard2Password,
      name: "Head Nurse Ward-2",
      role: "HN",
      roleId: roleHN.id,
      isActive: true,
    },
  });

  const hn3 = await prisma.user.upsert({
    where: { email: "hn.ward3@imamclinic.com" },
    update: {
      roleId: roleHN.id,
    },
    create: {
      email: "hn.ward3@imamclinic.com",
      password: hnWard3Password,
      name: "Head Nurse Ward-3",
      role: "HN",
      roleId: roleHN.id,
      isActive: true,
    },
  });

  // SNI: 9 accounts (Shift Incharge - Morning/Evening/Night for Ward-1, Ward-2, Ward-3)
  // Ward-1 SNIs
  const sni1Morning = await prisma.user.upsert({
    where: { email: "sni.ward1.morning@imamclinic.com" },
    update: {
      roleId: roleSNI.id,
    },
    create: {
      email: "sni.ward1.morning@imamclinic.com",
      password: sniWard1MorningPassword,
      name: "Shift Incharge Ward-1 Morning",
      role: "SNI",
      roleId: roleSNI.id,
      shift: "MORNING",
      isActive: true,
    },
  });

  const sni1Evening = await prisma.user.upsert({
    where: { email: "sni.ward1.evening@imamclinic.com" },
    update: {
      roleId: roleSNI.id,
    },
    create: {
      email: "sni.ward1.evening@imamclinic.com",
      password: sniWard1EveningPassword,
      name: "Shift Incharge Ward-1 Evening",
      role: "SNI",
      roleId: roleSNI.id,
      shift: "EVENING",
      isActive: true,
    },
  });

  const sni1Night = await prisma.user.upsert({
    where: { email: "sni.ward1.night@imamclinic.com" },
    update: {
      roleId: roleSNI.id,
    },
    create: {
      email: "sni.ward1.night@imamclinic.com",
      password: sniWard1NightPassword,
      name: "Shift Incharge Ward-1 Night",
      role: "SNI",
      roleId: roleSNI.id,
      shift: "NIGHT",
      isActive: true,
    },
  });

  // Ward-2 SNIs
  const sni2Morning = await prisma.user.upsert({
    where: { email: "sni.ward2.morning@imamclinic.com" },
    update: {
      roleId: roleSNI.id,
    },
    create: {
      email: "sni.ward2.morning@imamclinic.com",
      password: sniWard2MorningPassword,
      name: "Shift Incharge Ward-2 Morning",
      role: "SNI",
      roleId: roleSNI.id,
      shift: "MORNING",
      isActive: true,
    },
  });

  const sni2Evening = await prisma.user.upsert({
    where: { email: "sni.ward2.evening@imamclinic.com" },
    update: {
      roleId: roleSNI.id,
    },
    create: {
      email: "sni.ward2.evening@imamclinic.com",
      password: sniWard2EveningPassword,
      name: "Shift Incharge Ward-2 Evening",
      role: "SNI",
      roleId: roleSNI.id,
      shift: "EVENING",
      isActive: true,
    },
  });

  const sni2Night = await prisma.user.upsert({
    where: { email: "sni.ward2.night@imamclinic.com" },
    update: {
      roleId: roleSNI.id,
    },
    create: {
      email: "sni.ward2.night@imamclinic.com",
      password: sniWard2NightPassword,
      name: "Shift Incharge Ward-2 Night",
      role: "SNI",
      roleId: roleSNI.id,
      shift: "NIGHT",
      isActive: true,
    },
  });

  // Ward-3 SNIs
  const sni3Morning = await prisma.user.upsert({
    where: { email: "sni.ward3.morning@imamclinic.com" },
    update: {
      roleId: roleSNI.id,
    },
    create: {
      email: "sni.ward3.morning@imamclinic.com",
      password: sniWard3MorningPassword,
      name: "Shift Incharge Ward-3 Morning",
      role: "SNI",
      roleId: roleSNI.id,
      shift: "MORNING",
      isActive: true,
    },
  });

  const sni3Evening = await prisma.user.upsert({
    where: { email: "sni.ward3.evening@imamclinic.com" },
    update: {
      roleId: roleSNI.id,
    },
    create: {
      email: "sni.ward3.evening@imamclinic.com",
      password: sniWard3EveningPassword,
      name: "Shift Incharge Ward-3 Evening",
      role: "SNI",
      roleId: roleSNI.id,
      shift: "EVENING",
      isActive: true,
    },
  });

  const sni3Night = await prisma.user.upsert({
    where: { email: "sni.ward3.night@imamclinic.com" },
    update: {
      roleId: roleSNI.id,
    },
    create: {
      email: "sni.ward3.night@imamclinic.com",
      password: sniWard3NightPassword,
      name: "Shift Incharge Ward-3 Night",
      role: "SNI",
      roleId: roleSNI.id,
      shift: "NIGHT",
      isActive: true,
    },
  });

  console.log("✅ Users created (14 accounts: 1 ADMIN, 1 HON, 3 HN, 9 SNI)\n");

  // ============================================
  // 9. ASSIGN USERS TO STATIONS
  // ============================================
  console.log("🔗 Assigning users to stations...");

  // Assign HN (Head Nurse) users to their respective wards - all shifts (shift = null means all shifts)
  // HN1 -> Ward-1
  const existingHN1Assignment = await prisma.userStationAssignment.findFirst({
    where: {
      userId: hn1.id,
      stationId: ward1.id,
      isActive: true,
    },
  });
  if (!existingHN1Assignment) {
    await prisma.userStationAssignment.create({
      data: {
        userId: hn1.id,
        stationId: ward1.id,
        shift: null, // null = all shifts
        assignedBy: admin.id,
        isActive: true,
      },
    });
  }

  // HN2 -> Ward-2
  const existingHN2Assignment = await prisma.userStationAssignment.findFirst({
    where: {
      userId: hn2.id,
      stationId: ward2.id,
      isActive: true,
    },
  });
  if (!existingHN2Assignment) {
    await prisma.userStationAssignment.create({
      data: {
        userId: hn2.id,
        stationId: ward2.id,
        shift: null, // null = all shifts
        assignedBy: admin.id,
        isActive: true,
      },
    });
  }

  // HN3 -> Ward-3
  const existingHN3Assignment = await prisma.userStationAssignment.findFirst({
    where: {
      userId: hn3.id,
      stationId: ward3.id,
      isActive: true,
    },
  });
  if (!existingHN3Assignment) {
    await prisma.userStationAssignment.create({
      data: {
        userId: hn3.id,
        stationId: ward3.id,
        shift: null, // null = all shifts
        assignedBy: admin.id,
        isActive: true,
      },
    });
  }

  // Assign SNI (Shift Incharge) users to their respective wards and shifts
  // Ward-1 SNIs
  const sni1MorningAssignment = await prisma.userStationAssignment.findFirst({
    where: {
      userId: sni1Morning.id,
      stationId: ward1.id,
      isActive: true,
    },
  });
  if (!sni1MorningAssignment) {
    await prisma.userStationAssignment.create({
      data: {
        userId: sni1Morning.id,
        stationId: ward1.id,
        shift: "MORNING",
        assignedBy: admin.id,
        isActive: true,
      },
    });
  }

  const sni1EveningAssignment = await prisma.userStationAssignment.findFirst({
    where: {
      userId: sni1Evening.id,
      stationId: ward1.id,
      isActive: true,
    },
  });
  if (!sni1EveningAssignment) {
    await prisma.userStationAssignment.create({
      data: {
        userId: sni1Evening.id,
        stationId: ward1.id,
        shift: "EVENING",
        assignedBy: admin.id,
        isActive: true,
      },
    });
  }

  const sni1NightAssignment = await prisma.userStationAssignment.findFirst({
    where: {
      userId: sni1Night.id,
      stationId: ward1.id,
      isActive: true,
    },
  });
  if (!sni1NightAssignment) {
    await prisma.userStationAssignment.create({
      data: {
        userId: sni1Night.id,
        stationId: ward1.id,
        shift: "NIGHT",
        assignedBy: admin.id,
        isActive: true,
      },
    });
  }

  // Ward-2 SNIs
  const sni2MorningAssignment = await prisma.userStationAssignment.findFirst({
    where: {
      userId: sni2Morning.id,
      stationId: ward2.id,
      isActive: true,
    },
  });
  if (!sni2MorningAssignment) {
    await prisma.userStationAssignment.create({
      data: {
        userId: sni2Morning.id,
        stationId: ward2.id,
        shift: "MORNING",
        assignedBy: admin.id,
        isActive: true,
      },
    });
  }

  const sni2EveningAssignment = await prisma.userStationAssignment.findFirst({
    where: {
      userId: sni2Evening.id,
      stationId: ward2.id,
      isActive: true,
    },
  });
  if (!sni2EveningAssignment) {
    await prisma.userStationAssignment.create({
      data: {
        userId: sni2Evening.id,
        stationId: ward2.id,
        shift: "EVENING",
        assignedBy: admin.id,
        isActive: true,
      },
    });
  }

  const sni2NightAssignment = await prisma.userStationAssignment.findFirst({
    where: {
      userId: sni2Night.id,
      stationId: ward2.id,
      isActive: true,
    },
  });
  if (!sni2NightAssignment) {
    await prisma.userStationAssignment.create({
      data: {
        userId: sni2Night.id,
        stationId: ward2.id,
        shift: "NIGHT",
        assignedBy: admin.id,
        isActive: true,
      },
    });
  }

  // Ward-3 SNIs
  const sni3MorningAssignment = await prisma.userStationAssignment.findFirst({
    where: {
      userId: sni3Morning.id,
      stationId: ward3.id,
      isActive: true,
    },
  });
  if (!sni3MorningAssignment) {
    await prisma.userStationAssignment.create({
      data: {
        userId: sni3Morning.id,
        stationId: ward3.id,
        shift: "MORNING",
        assignedBy: admin.id,
        isActive: true,
      },
    });
  }

  const sni3EveningAssignment = await prisma.userStationAssignment.findFirst({
    where: {
      userId: sni3Evening.id,
      stationId: ward3.id,
      isActive: true,
    },
  });
  if (!sni3EveningAssignment) {
    await prisma.userStationAssignment.create({
      data: {
        userId: sni3Evening.id,
        stationId: ward3.id,
        shift: "EVENING",
        assignedBy: admin.id,
        isActive: true,
      },
    });
  }

  const sni3NightAssignment = await prisma.userStationAssignment.findFirst({
    where: {
      userId: sni3Night.id,
      stationId: ward3.id,
      isActive: true,
    },
  });
  if (!sni3NightAssignment) {
    await prisma.userStationAssignment.create({
      data: {
        userId: sni3Night.id,
        stationId: ward3.id,
        shift: "NIGHT",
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
  console.log("   • Users: 14 (1 ADMIN, 1 HON, 3 HN, 9 SNI)");
  console.log("   • System Config: 6 shift settings");
  console.log("   • LED Indicator Config: 1 default configuration");
  console.log("\n📋 Default Login Credentials:");
  console.log("   ADMIN (Administration IT):");
  console.log("     Email: admin@imamclinic.com");
  console.log("     Password: Admin@imam");
  console.log("   HON (Head of Nursing):");
  console.log("     Email: hon@imamclinic.com");
  console.log("     Password: Hon@imam");
  console.log("   HN (Head Nurse) - 3 accounts:");
  console.log("     Ward-1: hn.ward1@imamclinic.com (Password: Hn@W1)");
  console.log("     Ward-2: hn.ward2@imamclinic.com (Password: Hn@W2)");
  console.log("     Ward-3: hn.ward3@imamclinic.com (Password: Hn@W3)");
  console.log("   SNI (Shift Incharge) - 9 accounts:");
  console.log(
    "     Ward-1 Morning: sni.ward1.morning@imamclinic.com (Password: Sni@W1M)",
  );
  console.log(
    "     Ward-1 Evening: sni.ward1.evening@imamclinic.com (Password: Sni@W1E)",
  );
  console.log(
    "     Ward-1 Night: sni.ward1.night@imamclinic.com (Password: Sni@W1N)",
  );
  console.log(
    "     Ward-2 Morning: sni.ward2.morning@imamclinic.com (Password: Sni@W2M)",
  );
  console.log(
    "     Ward-2 Evening: sni.ward2.evening@imamclinic.com (Password: Sni@W2E)",
  );
  console.log(
    "     Ward-2 Night: sni.ward2.night@imamclinic.com (Password: Sni@W2N)",
  );
  console.log(
    "     Ward-3 Morning: sni.ward3.morning@imamclinic.com (Password: Sni@W3M)",
  );
  console.log(
    "     Ward-3 Evening: sni.ward3.evening@imamclinic.com (Password: Sni@W3E)",
  );
  console.log(
    "     Ward-3 Night: sni.ward3.night@imamclinic.com (Password: Sni@W3N)",
  );
  console.log("\n📝 Next Steps:");
  console.log("   1. Connect devices via MQTT (devices will be auto-created)");
  console.log("   2. Assign beds/toilets to devices via Beds Dashboard");
  console.log("   3. Configure port types via MQTT (Location Type command)");
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n");

  // ============================================
  // 12. CREATE DEFAULT NOTIFICATION CONFIG
  // ============================================
  console.log("🔔 Creating default notification configuration...");
  await prisma.notificationConfig.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      name: "Default Config",
      defaultTunePath: "/audio/doorbell.mp3",
      customTunePath: "",
      useCustomTune: false,
      playDuration: 10,
      playMode: "LOOP",
      isActive: true,
    },
  });
  console.log("✅ Default notification config created\n");
}

main()
  .catch((e) => {
    console.error("❌ Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
