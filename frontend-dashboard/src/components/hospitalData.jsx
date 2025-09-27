//  Generate and store hospital call data
export const generateHospitalData = () => {
  const data = [];

  // Hospital configuration matching your requirements exactly
  const hospitalConfig = {
    "1": {
      "NS1": {
        rooms: Array.from({ length: 18 }, (_, i) => ({
          roomId: String(i + 1).padStart(2, "0"), // "01", "02", ..., "18"
          beds: 1, // 18 beds total across 18 rooms = 1 bed per room
          toilets: 1,
        })),
        nurses: ["Nurse A", "Nurse B"],
      },
      "NS2": {
        rooms: [
          // Total: 4+4+4+3+3+3+3+3=27 beds across 8 rooms
          { roomId: "01", beds: 4, toilets: 1 },
          { roomId: "02", beds: 4, toilets: 1 },
          { roomId: "03", beds: 4, toilets: 1 },
          { roomId: "04", beds: 3, toilets: 1 },
          { roomId: "05", beds: 3, toilets: 1 },
          { roomId: "06", beds: 3, toilets: 1 },
          { roomId: "07", beds: 3, toilets: 1 },
          { roomId: "08", beds: 3, toilets: 1 },
        ],
        nurses: ["Nurse C", "Nurse D"],
      },
    },
    "2": {
      "NS1": {
        rooms: [
          // 22 beds across 15 rooms - distributed as per original spec
          { roomId: "01", beds: 2, toilets: 1 },
          { roomId: "02", beds: 2, toilets: 1 },
          { roomId: "03", beds: 2, toilets: 1 },
          { roomId: "04", beds: 2, toilets: 1 },
          { roomId: "05", beds: 2, toilets: 1 },
          { roomId: "06", beds: 2, toilets: 1 },
          { roomId: "07", beds: 2, toilets: 1 },
          { roomId: "08", beds: 1, toilets: 1 },
          { roomId: "09", beds: 1, toilets: 1 },
          { roomId: "10", beds: 1, toilets: 1 },
          { roomId: "11", beds: 1, toilets: 1 },
          { roomId: "12", beds: 1, toilets: 1 },
          { roomId: "13", beds: 1, toilets: 1 },
          { roomId: "14", beds: 1, toilets: 1 },
          { roomId: "15", beds: 1, toilets: 2 }, // Last room has 2 toilets to make 16 total
        ],
        nurses: ["Nurse E", "Nurse F"],
      },
    },
  };

  const deviceTypes = ["bed", "toilet"];
  const priorities = ["normal", "high"];

  // Generate data for the last year
  const startDate = new Date();
  startDate.setFullYear(startDate.getFullYear() - 1);

  // *** change: stop at yesterday ***
  const endDate = new Date();
  endDate.setDate(endDate.getDate() - 1); // restrict to 25-Sep-2025 if now is 26-Sep-2025

  let idCounter = 1;

  // Generate approximately 5-10 calls per day for the past year
  for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
    const callsPerDay = Math.floor(Math.random() * 6) + 5; // 5-10 calls per day

    for (let i = 0; i < callsPerDay; i++) {
      // Random time during the day
      const callTime = new Date(d);
      callTime.setHours(Math.floor(Math.random() * 24));
      callTime.setMinutes(Math.floor(Math.random() * 60));
      callTime.setSeconds(Math.floor(Math.random() * 60));

      // Select random floor and station
      const floors = Object.keys(hospitalConfig);
      const floor = floors[Math.floor(Math.random() * floors.length)];
      const stations = Object.keys(hospitalConfig[floor]);
      const station = stations[Math.floor(Math.random() * stations.length)];

      // Select random room from the station
      const rooms = hospitalConfig[floor][station].rooms;
      const room = rooms[Math.floor(Math.random() * rooms.length)];

      const roomId = room.roomId;

      // Select device type and number
      const deviceType = deviceTypes[Math.floor(Math.random() * deviceTypes.length)];
      const maxDevices = deviceType === "bed" ? room.beds : room.toilets;
      const deviceNumber = Math.floor(Math.random() * maxDevices) + 1;

      // Select nurse
      const nurses = hospitalConfig[floor][station].nurses;
      const assignedNurse = nurses[Math.floor(Math.random() * nurses.length)];

      // Determine shift based on time
      const hour = callTime.getHours();
      const shift = hour >= 7 && hour < 19 ? "A" : "B";

      // Create call event
      const callEvent = {
        id: idCounter++,
        timestamp: callTime.toISOString(),
        shift: shift,
        floor: floor,
        station: station,
        room_id: roomId,
        device_type: deviceType,
        device_number: deviceNumber,
        device_id: `${roomId}_${deviceType}_${deviceNumber}`,
        event: "call",
        priority: priorities[Math.floor(Math.random() * priorities.length)],
        assigned_nurse: assignedNurse,
        response_time_seconds: null,
      };

      data.push(callEvent);

      // 80% of calls get resolved
      if (Math.random() < 0.8) {
        const responseTime = Math.floor(Math.random() * 1800) + 30; // 30 seconds to 30 minutes
        const resetTime = new Date(callTime.getTime() + responseTime * 1000);

        const resetEvent = {
          id: idCounter++,
          timestamp: resetTime.toISOString(),
          shift: shift,
          floor: floor,
          station: station,
          room_id: roomId,
          device_type: deviceType,
          device_number: deviceNumber,
          device_id: `${roomId}_${deviceType}_${deviceNumber}`,
          event: "reset",
          reset_by: assignedNurse,
          response_time_seconds: responseTime,
          status: "resolved",
        };

        data.push(resetEvent);
      }
    }
  }

  return data.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
};

// Export the data
export const hospitalData = generateHospitalData();

// Helper function to get room configuration
export const getHospitalConfig = () => ({
  "1": {
    "NS1": {
      rooms: Array.from({ length: 18 }, (_, i) => ({
        roomId: String(i + 1).padStart(2, "0"),
        beds: 1,
        toilets: 1,
      })),
      nurses: ["Nurse A", "Nurse B"],
    },
    "NS2": {
      rooms: [
        { roomId: "01", beds: 4, toilets: 1 },
        { roomId: "02", beds: 4, toilets: 1 },
        { roomId: "03", beds: 4, toilets: 1 },
        { roomId: "04", beds: 3, toilets: 1 },
        { roomId: "05", beds: 3, toilets: 1 },
        { roomId: "06", beds: 3, toilets: 1 },
        { roomId: "07", beds: 3, toilets: 1 },
        { roomId: "08", beds: 3, toilets: 1 },
      ],
      nurses: ["Nurse C", "Nurse D"],
    },
  },
  "2": {
    "NS1": {
      rooms: [
        { roomId: "01", beds: 2, toilets: 1 },
        { roomId: "02", beds: 2, toilets: 1 },
        { roomId: "03", beds: 2, toilets: 1 },
        { roomId: "04", beds: 2, toilets: 1 },
        { roomId: "05", beds: 2, toilets: 1 },
        { roomId: "06", beds: 2, toilets: 1 },
        { roomId: "07", beds: 2, toilets: 1 },
        { roomId: "08", beds: 1, toilets: 1 },
        { roomId: "09", beds: 1, toilets: 1 },
        { roomId: "10", beds: 1, toilets: 1 },
        { roomId: "11", beds: 1, toilets: 1 },
        { roomId: "12", beds: 1, toilets: 1 },
        { roomId: "13", beds: 1, toilets: 1 },
        { roomId: "14", beds: 1, toilets: 1 },
        { roomId: "15", beds: 1, toilets: 2 },
      ],
      nurses: ["Nurse E", "Nurse F"],
    },
  },
});

export default hospitalData;
