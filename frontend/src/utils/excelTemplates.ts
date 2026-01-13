import * as XLSX from "xlsx";

/**
 * Generate Excel template with column headers matching the table structure
 * for Staff Management
 */
export const downloadStaffTemplate = () => {
  const exampleData = [
    {
      Name: "John Doe",
      Email: "john.doe@hospital.com",
      Password: "Hospital@123",
      Role: "SHIFT_INCHARGE",
      Shift: "MORNING",
      StationNames: "Ward-1",
    },
    {
      Name: "Jane Smith",
      Email: "jane.smith@hospital.com",
      Password: "Hospital@123",
      Role: "SHIFT_INCHARGE",
      Shift: "EVENING",
      StationNames: "Ward-2",
    },
    {
      Name: "Robert Johnson",
      Email: "robert.johnson@hospital.com",
      Password: "Hospital@123",
      Role: "SHIFT_INCHARGE",
      Shift: "NIGHT",
      StationNames: "Ward-3",
    },
    {
      Name: "Mary Williams",
      Email: "mary.williams@hospital.com",
      Password: "Hospital@123",
      Role: "HOUSE_NURSING",
      Shift: "",
      StationNames: "Ward-1, Ward-2",
    },
    {
      Name: "David Brown",
      Email: "david.brown@hospital.com",
      Password: "Hospital@123",
      Role: "HOUSE_OF_NURSING",
      Shift: "",
      StationNames: "Ward-1, Ward-2, Ward-3",
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(exampleData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Staff Template");
  XLSX.writeFile(workbook, "staff_import_template.xlsx");
};

/**
 * Generate Excel template with column headers matching the table structure
 * for Devices Management
 */
export const downloadDevicesTemplate = () => {
  const exampleData = [
    {
      DeviceId: "NCS-001",
      RoomNumber: "201",
      TotalPorts: 6,
    },
    {
      DeviceId: "NCS-002",
      RoomNumber: "202",
      TotalPorts: 6,
    },
    {
      DeviceId: "NCS-003",
      RoomNumber: "252",
      TotalPorts: 6,
    },
    {
      DeviceId: "NCS-004",
      RoomNumber: "301",
      TotalPorts: 6,
    },
    {
      DeviceId: "NCS-005",
      RoomNumber: "351",
      TotalPorts: 6,
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(exampleData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Devices Template");
  XLSX.writeFile(workbook, "devices_import_template.xlsx");
};

/**
 * Generate Excel template with column headers matching the table structure
 * for Floors Management
 */
export const downloadFloorsTemplate = () => {
  const exampleData = [
    {
      FloorNumber: "1",
      Name: "First Floor",
    },
    {
      FloorNumber: "2",
      Name: "Second Floor",
    },
    {
      FloorNumber: "3",
      Name: "Third Floor",
    },
    {
      FloorNumber: "G",
      Name: "Ground Floor",
    },
    {
      FloorNumber: "B1",
      Name: "Basement Level 1",
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(exampleData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Floors Template");
  XLSX.writeFile(workbook, "floors_import_template.xlsx");
};

/**
 * Generate Excel template with column headers matching the table structure
 * for Beds Management
 */
export const downloadBedsTemplate = () => {
  const exampleData = [
    {
      DeviceId: "NCS-001",
      RoomNumber: "201",
      PortNumber: 1,
      PortId: "B-201",
      PortType: "BED",
      DisplayName: "Bed - Room 201",
    },
    {
      DeviceId: "NCS-001",
      RoomNumber: "201",
      PortNumber: 2,
      PortId: "T-201",
      PortType: "TOILET",
      DisplayName: "Toilet - Room 201",
    },
    {
      DeviceId: "NCS-002",
      RoomNumber: "252",
      PortNumber: 1,
      PortId: "B-252",
      PortType: "BED",
      DisplayName: "Bed - Room 252",
    },
    {
      DeviceId: "NCS-002",
      RoomNumber: "252",
      PortNumber: 2,
      PortId: "T-252",
      PortType: "TOILET",
      DisplayName: "Shared Toilet T-252 (Rooms 252-254)",
    },
    {
      DeviceId: "NCS-003",
      RoomNumber: "301",
      PortNumber: 1,
      PortId: "B-301",
      PortType: "BED",
      DisplayName: "Bed - Room 301",
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(exampleData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Beds Template");
  XLSX.writeFile(workbook, "beds_import_template.xlsx");
};

/**
 * Generate Excel template with column headers matching the table structure
 * for Stations Management
 */
export const downloadStationsTemplate = () => {
  const exampleData = [
    {
      Name: "Ward-1",
      ScreenName: "Ward 1 Display",
      Description: "First Floor - Private Rooms",
      FloorNumber: "1",
    },
    {
      Name: "Ward-2",
      ScreenName: "Ward 2 Display",
      Description: "First Floor - Semi-Private & General Wards",
      FloorNumber: "1",
    },
    {
      Name: "Ward-3",
      ScreenName: "Ward 3 Display",
      Description: "Second Floor - Private & General Wards",
      FloorNumber: "2",
    },
    {
      Name: "Ward-4",
      ScreenName: "Ward 4 Display",
      Description: "Second Floor - General Wards",
      FloorNumber: "2",
    },
    {
      Name: "Ward-5",
      ScreenName: "Ward 5 Display",
      Description: "Third Floor - Private Rooms",
      FloorNumber: "3",
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(exampleData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Stations Template");
  XLSX.writeFile(workbook, "stations_import_template.xlsx");
};

/**
 * Generate Excel template with column headers matching the table structure
 * for Rooms Management
 */
export const downloadRoomsTemplate = () => {
  const exampleData = [
    {
      RoomNumber: "201",
      RoomType: "PRIVATE_ROOM",
      StationName: "Ward-1",
      DisplayName: "Private Room 201",
      Description: "Private room with bed and toilet",
    },
    {
      RoomNumber: "252",
      RoomType: "SEMI_PRIVATE_M",
      StationName: "Ward-2",
      DisplayName: "Semi-Private Bed Male 252",
      Description: "Semi-private male room with shared toilet T-252",
    },
    {
      RoomNumber: "258",
      RoomType: "GENERAL_WARD_F",
      StationName: "Ward-2",
      DisplayName: "General Ward Female 258",
      Description: "General ward female room with shared toilet T-258",
    },
    {
      RoomNumber: "301",
      RoomType: "PRIVATE_ROOM",
      StationName: "Ward-3",
      DisplayName: "Private Room 301",
      Description: "Private room with bed and toilet",
    },
    {
      RoomNumber: "351",
      RoomType: "GENERAL_WARD",
      StationName: "Ward-3",
      DisplayName: "General Ward 351",
      Description: "General ward with shared toilet T-001",
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(exampleData);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Rooms Template");
  XLSX.writeFile(workbook, "rooms_import_template.xlsx");
};

