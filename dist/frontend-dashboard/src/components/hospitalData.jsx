// Generate and store hospital call data with updated nomenclature
export const generateHospitalData = () => {
  const data = [];

  // Hospital configuration matching Python backend EXACTLY
  const hospitalConfig = {
    1: {
      "Ward-1": {
        rooms: {
          201: {
            type: "Pvt. Room",
            beds: [{ id: "B-201" }],
            toilets: [{ id: "T-201" }],
          },
          202: {
            type: "Pvt. Room",
            beds: [{ id: "B-202" }],
            toilets: [{ id: "T-202" }],
          },
          203: {
            type: "Pvt. Room",
            beds: [{ id: "B-203" }],
            toilets: [{ id: "T-203" }],
          },
          204: {
            type: "Pvt. Room",
            beds: [{ id: "B-204" }],
            toilets: [{ id: "T-204" }],
          },
          205: {
            type: "Pvt. Room",
            beds: [{ id: "B-205" }],
            toilets: [{ id: "T-205" }],
          },
          206: {
            type: "Pvt. Room",
            beds: [{ id: "B-206" }],
            toilets: [{ id: "T-206" }],
          },
          207: {
            type: "Pvt. Room",
            beds: [{ id: "B-207" }],
            toilets: [{ id: "T-207" }],
          },
          208: {
            type: "Pvt. Room",
            beds: [{ id: "B-208" }],
            toilets: [{ id: "T-208" }],
          },
          209: {
            type: "Pvt. Room",
            beds: [{ id: "B-209" }],
            toilets: [{ id: "T-209" }],
          },
          212: {
            type: "Pvt. Room",
            beds: [{ id: "B-212" }],
            toilets: [{ id: "T-212" }],
          },
          213: {
            type: "Pvt. Room",
            beds: [{ id: "B-213" }],
            toilets: [{ id: "T-213" }],
          },
          214: {
            type: "Pvt. Room",
            beds: [{ id: "B-214" }],
            toilets: [{ id: "T-214" }],
          },
          215: {
            type: "Pvt. Room",
            beds: [{ id: "B-215" }],
            toilets: [{ id: "T-215" }],
          },
          216: {
            type: "Pvt. Room",
            beds: [{ id: "B-216" }],
            toilets: [{ id: "T-216" }],
          },
          217: {
            type: "Pvt. Room",
            beds: [{ id: "B-217" }],
            toilets: [{ id: "T-217" }],
          },
          218: {
            type: "Pvt. Room",
            beds: [{ id: "B-218" }],
            toilets: [{ id: "T-218" }],
          },
          219: {
            type: "Pvt. Room",
            beds: [{ id: "B-219" }],
            toilets: [{ id: "T-219" }],
          },
          220: {
            type: "Pvt. Room",
            beds: [{ id: "B-220" }],
            toilets: [{ id: "T-220" }],
          },
        },
        nurses: ["Nurse A", "Nurse B"],
      },
      "Ward-2": {
        rooms: {
          252: {
            type: "S-Pvt Bed-M",
            beds: [{ id: "B-252" }],
            toilets: [{ id: "T-252" }],
          },
          253: { type: "S-Pvt Bed-M", beds: [{ id: "B-253" }], toilets: [] },
          254: { type: "S-Pvt Bed-M", beds: [{ id: "B-254" }], toilets: [] },
          255: {
            type: "S-Pvt Bed-F",
            beds: [{ id: "B-255" }],
            toilets: [{ id: "T-255" }],
          },
          256: { type: "S-Pvt Bed-F", beds: [{ id: "B-256" }], toilets: [] },
          257: { type: "S-Pvt Bed-F", beds: [{ id: "B-257" }], toilets: [] },
          258: {
            type: "GW-F",
            beds: [{ id: "B-258" }],
            toilets: [{ id: "T-258" }],
          },
          259: { type: "GW-F", beds: [{ id: "B-259" }], toilets: [] },
          260: { type: "GW-F", beds: [{ id: "B-260" }], toilets: [] },
          261: { type: "GW-F", beds: [{ id: "B-261" }], toilets: [] },
          262: {
            type: "GW-M",
            beds: [{ id: "B-262" }],
            toilets: [{ id: "T-262" }],
          },
          263: { type: "GW-M", beds: [{ id: "B-263" }], toilets: [] },
          264: { type: "GW-M", beds: [{ id: "B-264" }], toilets: [] },
          265: { type: "GW-M", beds: [{ id: "B-265" }], toilets: [] },
          270: {
            type: "GW-F",
            beds: [{ id: "B-270" }],
            toilets: [{ id: "T-270" }],
          },
          271: { type: "GW-F", beds: [{ id: "B-271" }], toilets: [] },
          272: { type: "GW-F", beds: [{ id: "B-272" }], toilets: [] },
          273: { type: "GW-F", beds: [{ id: "B-273" }], toilets: [] },
          274: {
            type: "S-Pvt Bed-F",
            beds: [{ id: "B-274" }],
            toilets: [{ id: "T-274" }],
          },
          275: { type: "S-Pvt Bed-F", beds: [{ id: "B-275" }], toilets: [] },
          276: { type: "S-Pvt Bed-F", beds: [{ id: "B-276" }], toilets: [] },
          277: {
            type: "S-Pvt Bed-F",
            beds: [{ id: "B-277" }],
            toilets: [{ id: "T-277" }],
          },
          278: { type: "S-Pvt Bed-F", beds: [{ id: "B-278" }], toilets: [] },
          279: { type: "S-Pvt Bed-F", beds: [{ id: "B-279" }], toilets: [] },
          280: {
            type: "S-Pvt Bed-M",
            beds: [{ id: "B-280" }],
            toilets: [{ id: "T-280" }],
          },
          281: { type: "S-Pvt Bed-M", beds: [{ id: "B-281" }], toilets: [] },
          282: { type: "S-Pvt Bed-M", beds: [{ id: "B-282" }], toilets: [] },
        },
        nurses: ["Nurse C", "Nurse D"],
      },
    },
    2: {
      "Ward-3": {
        rooms: {
          301: {
            type: "Pvt. Room",
            beds: [{ id: "B-301" }],
            toilets: [{ id: "T-301" }],
          },
          302: {
            type: "Pvt. Room",
            beds: [{ id: "B-302" }],
            toilets: [{ id: "T-302" }],
          },
          303: {
            type: "Pvt. Room",
            beds: [{ id: "B-303" }],
            toilets: [{ id: "T-303" }],
          },
          304: {
            type: "Pvt. Room",
            beds: [{ id: "B-304" }],
            toilets: [{ id: "T-304" }],
          },
          305: {
            type: "Pvt. Room",
            beds: [{ id: "B-305" }],
            toilets: [{ id: "T-305" }],
          },
          306: {
            type: "Pvt. Room",
            beds: [{ id: "B-306" }],
            toilets: [{ id: "T-306" }],
          },
          307: {
            type: "Pvt. Room",
            beds: [{ id: "B-307" }],
            toilets: [{ id: "T-307" }],
          },
          308: {
            type: "Pvt. Room",
            beds: [{ id: "B-308" }],
            toilets: [{ id: "T-308" }],
          },
          309: {
            type: "Pvt. Room",
            beds: [{ id: "B-309" }],
            toilets: [{ id: "T-309" }],
          },
          310: {
            type: "Pvt. Room",
            beds: [{ id: "B-310" }],
            toilets: [{ id: "T-310" }],
          },
          311: {
            type: "Pvt. Room",
            beds: [{ id: "B-311" }],
            toilets: [{ id: "T-311" }],
          },
          312: {
            type: "Pvt. Room",
            beds: [{ id: "B-312" }],
            toilets: [{ id: "T-312" }],
          },
          313: {
            type: "Pvt. Room",
            beds: [{ id: "B-313" }],
            toilets: [{ id: "T-313" }],
          },
          314: {
            type: "Pvt. Room",
            beds: [{ id: "B-314" }],
            toilets: [{ id: "T-314" }],
          },
          351: { type: "General Ward", beds: [{ id: "B-351" }], toilets: [] },
          352: {
            type: "General Ward",
            beds: [{ id: "B-352" }],
            toilets: [{ id: "T-001" }],
          },
          353: { type: "General Ward", beds: [{ id: "B-353" }], toilets: [] },
          354: { type: "General Ward", beds: [{ id: "B-354" }], toilets: [] },
          355: { type: "General Ward", beds: [{ id: "B-355" }], toilets: [] },
          356: {
            type: "General Ward",
            beds: [{ id: "B-356" }],
            toilets: [{ id: "T-002" }],
          },
          357: { type: "General Ward", beds: [{ id: "B-357" }], toilets: [] },
          358: { type: "General Ward", beds: [{ id: "B-358" }], toilets: [] },
        },
        nurses: ["Nurse E", "Nurse F"],
      },
    },
  };

  const priorities = ["normal"];

  // Generate data for the last 90 days (more realistic dataset)
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - 90);

  const endDate = new Date();
  endDate.setDate(endDate.getDate() - 1);

  let idCounter = 1;

  // Generate approximately 8-15 calls per day
  for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
    const callsPerDay = Math.floor(Math.random() * 8) + 8; // 8-15 calls per day

    for (let i = 0; i < callsPerDay; i++) {
      // Random time during the day
      const callTime = new Date(d);
      callTime.setHours(Math.floor(Math.random() * 24));
      callTime.setMinutes(Math.floor(Math.random() * 60));
      callTime.setSeconds(Math.floor(Math.random() * 60));

      // Select random floor and ward
      const floors = Object.keys(hospitalConfig);
      const floor = floors[Math.floor(Math.random() * floors.length)];
      const wards = Object.keys(hospitalConfig[floor]);
      const station = wards[Math.floor(Math.random() * wards.length)];

      // Select random room from the ward
      const rooms = Object.keys(hospitalConfig[floor][station].rooms);
      const roomId = rooms[Math.floor(Math.random() * rooms.length)];
      const roomData = hospitalConfig[floor][station].rooms[roomId];

      // Select device type and get device ID
      const deviceType = Math.random() < 0.7 ? "bed" : "toilet"; // 70% beds, 30% toilets
      const devices = deviceType === "bed" ? roomData.beds : roomData.toilets;

      if (devices.length === 0) continue; // Skip if no devices of this type

      const device = devices[Math.floor(Math.random() * devices.length)];
      const deviceId = device.id;

      // Select nurse
      const nurses = hospitalConfig[floor][station].nurses;
      const assignedNurse = nurses[Math.floor(Math.random() * nurses.length)];

      // Determine shift based on hospital timing (Morning, Evening, Night)
      const hour = callTime.getHours();
      const minute = callTime.getMinutes();
      const currentMinutes = hour * 60 + minute;

      const morningStart = 8 * 60 + 30; // 08:30
      const eveningStart = 14 * 60 + 30; // 14:30
      const nightStart = 20 * 60 + 30; // 20:30

      let shift;
      if (currentMinutes >= morningStart && currentMinutes < eveningStart) {
        shift = "Morning";
      } else if (
        currentMinutes >= eveningStart &&
        currentMinutes < nightStart
      ) {
        shift = "Evening";
      } else {
        shift = "Night";
      }

      // Create call event
      const callEvent = {
        id: idCounter++,
        timestamp: callTime.toISOString(),
        shift: shift,
        floor: floor,
        station: station,
        room_id: roomId,
        room_type: roomData.type,
        device_type: deviceType,
        device_id: deviceId,
        event: "call",
        priority: priorities[Math.floor(Math.random() * priorities.length)],
        assigned_nurse: assignedNurse,
        response_time_seconds: null,
      };

      data.push(callEvent);

      // 85% of calls get resolved
      if (Math.random() < 0.85) {
        // Response time varies by shift and priority
        let baseResponseTime;
        if (shift === "Morning") {
          baseResponseTime = Math.floor(Math.random() * 300) + 120; // 2-7 mins
        } else if (shift === "Evening") {
          baseResponseTime = Math.floor(Math.random() * 400) + 150; // 2.5-9 mins
        } else {
          baseResponseTime = Math.floor(Math.random() * 500) + 180; // 3-11 mins
        }

        const responseTime = baseResponseTime;
        const resetTime = new Date(callTime.getTime() + responseTime * 1000);

        const resetEvent = {
          id: idCounter++,
          timestamp: resetTime.toISOString(),
          shift: shift,
          floor: floor,
          station: station,
          room_id: roomId,
          room_type: roomData.type,
          device_type: deviceType,
          device_id: deviceId,
          event: "reset",
          reset_by: assignedNurse,
          response_time_seconds: responseTime,
          status: "resolved",
          assigned_nurse: assignedNurse,
        };

        data.push(resetEvent);
      }
    }
  }

  return data.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
};

// Export the data
export const hospitalData = generateHospitalData();

export default hospitalData;
