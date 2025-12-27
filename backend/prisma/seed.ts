import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seed...');

  // Create Floors
  console.log('📊 Creating floors...');
  const floor1 = await prisma.floor.upsert({
    where: { floorNumber: '1' },
    update: {},
    create: {
      floorNumber: '1',
      name: 'First Floor',
      isActive: true,
    },
  });

  const floor2 = await prisma.floor.upsert({
    where: { floorNumber: '2' },
    update: {},
    create: {
      floorNumber: '2',
      name: 'Second Floor',
      isActive: true,
    },
  });

  // Create Stations
  console.log('🏥 Creating stations...');
  const station1 = await prisma.station.upsert({
    where: {
      floorId_name: {
        floorId: floor1.id,
        name: 'Ward-1',
      },
    },
    update: {},
    create: {
      floorId: floor1.id,
      name: 'Ward-1',
      description: 'First Ward',
      screenName: 'Ward 1 Display',
      isActive: true,
    },
  });

  const station2 = await prisma.station.upsert({
    where: {
      floorId_name: {
        floorId: floor1.id,
        name: 'Ward-2',
      },
    },
    update: {},
    create: {
      floorId: floor1.id,
      name: 'Ward-2',
      description: 'Second Ward',
      screenName: 'Ward 2 Display',
      isActive: true,
    },
  });

  // Create Rooms (72 rooms total - example with first 10)
  console.log('🚪 Creating rooms...');
  const rooms = [];
  const roomTypes = ['Pvt. Room', 'S-Pvt Bed-M', 'S-Pvt Bed-F', 'GW-F', 'GW-M', 'General Ward'];

  for (let i = 1; i <= 10; i++) {
    const roomNumber = `20${i}`;
    const station = i <= 5 ? station1 : station2;
    const roomType = roomTypes[i % roomTypes.length];

    const room = await prisma.room.upsert({
      where: {
        stationId_roomNumber: {
          stationId: station.id,
          roomNumber: roomNumber,
        },
      },
      update: {},
      create: {
        stationId: station.id,
        roomNumber: roomNumber,
        roomType: roomType,
        isActive: true,
      },
    });
    rooms.push(room);
  }

  // Create Devices for rooms
  console.log('🔌 Creating devices...');
  const devices = [];
  for (let i = 0; i < rooms.length; i++) {
    const room = rooms[i];
    const deviceId = `D-${room.roomNumber}`;

    const device = await prisma.device.upsert({
      where: { deviceId },
      update: {},
      create: {
        deviceId: deviceId,
        roomId: room.id,
        totalPorts: 6,
        status: 'ACTIVE',
        connectionStatus: 'OFFLINE',
        mqttTopicPrefix: 'ah/2/NCS',
        firmwareVersion: '1.0.2',
      },
    });
    devices.push(device);

    // Create DevicePorts for each device (6 ports)
    console.log(`  Creating ports for device ${deviceId}...`);
    for (let portNum = 1; portNum <= 6; portNum++) {
      // Port 1 = Bed, Port 2 = Toilet, Ports 3-6 = Bed (default)
      const portType = portNum === 2 ? 'TOILET' : 'BED';
      const portId = portType === 'BED' 
        ? `B-${room.roomNumber}-${portNum}` 
        : `T-${room.roomNumber}-${portNum}`;

      await prisma.devicePort.upsert({
        where: {
          deviceId_portNumber: {
            deviceId: device.id,
            portNumber: portNum,
          },
        },
        update: {
          portId: portId,
          portType: portType,
          mqttTopic: `ah/2/NCS/${deviceId}/${portNum}/t`,
        },
        create: {
          deviceId: device.id,
          portNumber: portNum,
          portId: portId,
          portType: portType,
          mqttTopic: `ah/2/NCS/${deviceId}/${portNum}/t`,
          isActive: true,
        },
      });
    }
  }

  // Create Users
  console.log('👤 Creating users...');
  const adminPassword = await bcrypt.hash('admin123', 10);
  const managerPassword = await bcrypt.hash('manager123', 10);
  const shiftPassword = await bcrypt.hash('shift123', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@ncs.com' },
    update: {},
    create: {
      email: 'admin@ncs.com',
      password: adminPassword,
      name: 'System Administrator',
      role: 'ADMIN',
      isActive: true,
    },
  });

  const manager = await prisma.user.upsert({
    where: { email: 'manager@ncs.com' },
    update: {},
    create: {
      email: 'manager@ncs.com',
      password: managerPassword,
      name: 'Hospital Manager',
      role: 'MANAGER',
      isActive: true,
    },
  });

  const shiftIncharge = await prisma.user.upsert({
    where: { email: 'shift@ncs.com' },
    update: {},
    create: {
      email: 'shift@ncs.com',
      password: shiftPassword,
      name: 'Shift In-charge',
      role: 'SHIFT_INCHARGE',
      isActive: true,
    },
  });

  // Assign Shift In-charge to Station
  console.log('🔗 Assigning shift in-charge to stations...');
  const existingAssignment = await prisma.userStationAssignment.findFirst({
    where: {
      userId: shiftIncharge.id,
      stationId: station1.id,
      isActive: true,
    },
  });

  if (!existingAssignment) {
    await prisma.userStationAssignment.create({
      data: {
        userId: shiftIncharge.id,
        stationId: station1.id,
        assignedBy: manager.id,
        isActive: true,
      },
    });
  }

  // Create System Config
  console.log('⚙️  Creating system configuration...');
  await prisma.systemConfig.upsert({
    where: { key: 'SHIFT_MORNING_START' },
    update: {},
    create: {
      key: 'SHIFT_MORNING_START',
      value: '08:30',
      category: 'SHIFT',
      description: 'Morning shift start time',
    },
  });

  await prisma.systemConfig.upsert({
    where: { key: 'SHIFT_MORNING_END' },
    update: {},
    create: {
      key: 'SHIFT_MORNING_END',
      value: '14:30',
      category: 'SHIFT',
      description: 'Morning shift end time',
    },
  });

  await prisma.systemConfig.upsert({
    where: { key: 'SHIFT_EVENING_START' },
    update: {},
    create: {
      key: 'SHIFT_EVENING_START',
      value: '14:30',
      category: 'SHIFT',
      description: 'Evening shift start time',
    },
  });

  await prisma.systemConfig.upsert({
    where: { key: 'SHIFT_EVENING_END' },
    update: {},
    create: {
      key: 'SHIFT_EVENING_END',
      value: '20:30',
      category: 'SHIFT',
      description: 'Evening shift end time',
    },
  });

  await prisma.systemConfig.upsert({
    where: { key: 'SHIFT_NIGHT_START' },
    update: {},
    create: {
      key: 'SHIFT_NIGHT_START',
      value: '20:30',
      category: 'SHIFT',
      description: 'Night shift start time',
    },
  });

  await prisma.systemConfig.upsert({
    where: { key: 'SHIFT_NIGHT_END' },
    update: {},
    create: {
      key: 'SHIFT_NIGHT_END',
      value: '08:30',
      category: 'SHIFT',
      description: 'Night shift end time',
    },
  });

  console.log('✅ Database seed completed!');
  console.log('\n📋 Default Login Credentials:');
  console.log('  ADMIN:');
  console.log('    Email: admin@ncs.com');
  console.log('    Password: admin123');
  console.log('  MANAGER:');
  console.log('    Email: manager@ncs.com');
  console.log('    Password: manager123');
  console.log('  SHIFT_INCHARGE:');
  console.log('    Email: shift@ncs.com');
  console.log('    Password: shift123');
}

main()
  .catch((e) => {
    console.error('❌ Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
