// import React, { useState, useEffect, useRef } from 'react';
// import {
//   Bell,
//   BellRing,
//   Clock,
//   Users,
//   Activity,
//   AlertTriangle,
//   CheckCircle,
//   Phone,
//   PhoneOff,
//   Wifi,
//   WifiOff,
//   Settings,
//   Download,
//   Filter,
//   Search,
//   Calendar,
//   BarChart3,
//   TrendingUp,
//   User,
//   Bed,
//   Building,
//   Home
// } from 'lucide-react';
// import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LineChart, Line } from 'recharts';

// const HospitalDashboard = () => {
//   const [activeTab, setActiveTab] = useState('overview');
//   const [calls, setCalls] = useState([]);
//   const [roomStatus, setRoomStatus] = useState({});
//   const [globalStats, setGlobalStats] = useState({
//     activeCalls: 0,
//     emergencyCalls: 0,
//     avgResponseTime: 3.2,
//     totalCalls: 45
//   });
//   const [wsConnected, setWsConnected] = useState(false);
//   const [callHistory, setCallHistory] = useState([
//     {
//       id: 1,
//       room: '101',
//       bed: 'A',
//       type: 'CALL',
//       timestamp: new Date(),
//       nurse: 'Nurse B',
//       responseTime: 60,
//       priority: 'normal'
//     },
//     {
//       id: 2,
//       room: '102',
//       bed: 'B',
//       type: 'EMERGENCY',
//       timestamp: new Date(Date.now() - 240000),
//       nurse: 'Nurse A',
//       responseTime: 108,
//       priority: 'high'
//     },
//     {
//       id: 3,
//       room: '103',
//       bed: 'A',
//       type: 'CALL',
//       timestamp: new Date(Date.now() - 420000),
//       nurse: 'Nurse A',
//       responseTime: 60,
//       priority: 'normal'
//     },
//     {
//       id: 4,
//       room: '103',
//       bed: 'B',
//       type: 'BATHROOM',
//       timestamp: new Date(Date.now() - 960000),
//       nurse: 'Nurse B',
//       responseTime: 360,
//       priority: 'normal'
//     },
//     {
//       id: 5,
//       room: '105',
//       bed: 'A',
//       type: 'CALL',
//       timestamp: new Date(Date.now() - 960000),
//       nurse: 'Nurse A',
//       responseTime: 60,
//       priority: 'normal'
//     }
//   ]);
//   const [nursePerformance, setNursePerformance] = useState([
//     { name: 'Nurse A', callsHandled: 18, avgResponseTime: 3.4, emergencyResponse: 1.8 },
//     { name: 'Nurse B', callsHandled: 22, avgResponseTime: 2.1, emergencyResponse: 1.2 }
//   ]);
//   const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
//   const [searchTerm, setSearchTerm] = useState('');
//   const [filterPriority, setFilterPriority] = useState('all');

//   const wsRef = useRef(null);

//   // Initialize room status
//   useEffect(() => {
//     const rooms = ['101', '102', '103', '104', '105', '106', '107', '108'];
//     const initialRoomStatus = {};

//     rooms.forEach(room => {
//       initialRoomStatus[room] = {
//         online: Math.random() > 0.2, // 80% online
//         lastHeartbeat: new Date(),
//         callCount: Math.floor(Math.random() * 10),
//         beds: {
//           A: {
//             hasCall: false,
//             callTime: null,
//             priority: ['105', '106'].includes(room) ? 'high' : 'normal'
//           },
//           B: {
//             hasCall: false,
//             callTime: null,
//             priority: ['105', '106'].includes(room) ? 'high' : 'normal'
//           }
//         }
//       };
//     });

//     setRoomStatus(initialRoomStatus);
//   }, []);

//   // WebSocket connection with better error handling
//   useEffect(() => {
//     const connectWebSocket = () => {
//       try {
//         // Use WebSocket instead of MQTT for browser compatibility
//         const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
//         const wsUrl = `${protocol}//mqtt.asani.io:1883`; // WebSocket endpoint

//         wsRef.current = new WebSocket(wsUrl);

//         wsRef.current.onopen = () => {
//           console.log('WebSocket connected');
//           setWsConnected(true);
//         };

//         wsRef.current.onmessage = (event) => {
//           try {
//             const data = JSON.parse(event.data);
//             handleWebSocketMessage(data);
//           } catch (error) {
//             console.error('Error parsing WebSocket message:', error);
//           }
//         };

//         wsRef.current.onclose = (event) => {
//           console.log('WebSocket disconnected:', event.code, event.reason);
//           setWsConnected(false);

//           // Attempt to reconnect after 3 seconds
//           setTimeout(() => {
//             if (wsRef.current?.readyState === WebSocket.CLOSED) {
//               connectWebSocket();
//             }
//           }, 3000);
//         };

//         wsRef.current.onerror = (error) => {
//           console.error('WebSocket error:', error);
//           setWsConnected(false);
//         };

//       } catch (error) {
//         console.error('Failed to create WebSocket connection:', error);
//         setWsConnected(false);

//         // Retry connection after 5 seconds
//         setTimeout(connectWebSocket, 5000);
//       }
//     };

//     const handleWebSocketMessage = (data) => {
//       if (data.type === 'mqtt_status') {
//         // Handle MQTT status updates
//         console.log('MQTT Status:', data);
//       } else if (data.type === 'sensor_data') {
//         // Handle sensor data from MQTT
//         const { deviceId, deviceType, topic, data: sensorData } = data;

//         // Parse room and bed from deviceId or topic
//         const roomMatch = topic.match(/room\/(\d+)/);
//         const bedMatch = topic.match(/bed\/([AB])/);

//         if (roomMatch && bedMatch) {
//           const roomId = roomMatch[1];
//           const bedId = bedMatch[1];

//           // Update room status based on sensor data
//           setRoomStatus(prev => {
//             const newStatus = { ...prev };
//             if (newStatus[roomId]) {
//               if (sensorData.call || deviceType === 'call') {
//                 newStatus[roomId].beds[bedId].hasCall = true;
//                 newStatus[roomId].beds[bedId].callTime = new Date();

//                 // Add to call history
//                 setCallHistory(prevHistory => [{
//                   id: Date.now(),
//                   room: roomId,
//                   bed: bedId,
//                   type: sensorData.emergency ? 'EMERGENCY' : 'CALL',
//                   timestamp: new Date(),
//                   nurse: null,
//                   responseTime: null,
//                   priority: newStatus[roomId].beds[bedId].priority
//                 }, ...prevHistory].slice(0, 50));

//               } else if (sensorData.reset || deviceType === 'reset') {
//                 newStatus[roomId].beds[bedId].hasCall = false;
//                 newStatus[roomId].beds[bedId].callTime = null;
//               }

//               newStatus[roomId].online = true;
//               newStatus[roomId].lastHeartbeat = new Date();
//             }
//             return newStatus;
//           });
//         }
//       }
//     };

//     connectWebSocket();

//     return () => {
//       if (wsRef.current) {
//         wsRef.current.close();
//       }
//     };
//   }, []);

//   const formatTime = (date) => {
//     return new Intl.DateTimeFormat('en-US', {
//       hour: '2-digit',
//       minute: '2-digit',
//       second: '2-digit'
//     }).format(date);
//   };

//   const formatDuration = (seconds) => {
//     const mins = Math.floor(seconds / 60);
//     const secs = seconds % 60;
//     return `${mins}:${secs.toString().padStart(2, '0')}`;
//   };

//   const getCallDuration = (callTime) => {
//     if (!callTime) return 0;
//     return Math.floor((new Date() - callTime) / 1000);
//   };

//   const filteredHistory = callHistory.filter(call => {
//     const matchesSearch = searchTerm === '' ||
//       call.room.toLowerCase().includes(searchTerm.toLowerCase()) ||
//       (call.nurse && call.nurse.toLowerCase().includes(searchTerm.toLowerCase()));

//     const matchesPriority = filterPriority === 'all' || call.priority === filterPriority;

//     return matchesSearch && matchesPriority;
//   });

//   // Chart data
//   const frequencyData = [
//     { name: 'Mon', daily: 12, monthly: 120, yearly: 1200 },
//     { name: 'Tue', daily: 19, monthly: 110, yearly: 1100 },
//     { name: 'Wed', daily: 15, monthly: 130, yearly: 1300 },
//     { name: 'Thu', daily: 22, monthly: 140, yearly: 1400 },
//     { name: 'Fri', daily: 18, monthly: 135, yearly: 1350 },
//     { name: 'Sat', daily: 8, monthly: 90, yearly: 900 },
//     { name: 'Sun', daily: 6, monthly: 85, yearly: 850 }
//   ];

//   const responseTimeData = [
//     { name: 'Week 1', daily: 3.2, weekly: 3.5, monthly: 3.4 },
//     { name: 'Week 2', daily: 2.8, weekly: 3.1, monthly: 3.2 },
//     { name: 'Week 3', daily: 3.5, weekly: 3.3, monthly: 3.1 },
//     { name: 'Week 4', daily: 2.9, weekly: 2.9, monthly: 3.0 }
//   ];

//   const nurseResponseData = nursePerformance.map(n => ({
//     name: n.name,
//     responseTime: n.avgResponseTime
//   }));

//   const shiftData = [
//     { name: 'Morning', frequency: 25, avgResponse: 3.1 },
//     { name: 'Afternoon', frequency: 18, avgResponse: 2.8 },
//     { name: 'Night', frequency: 12, avgResponse: 4.2 }
//   ];

//   const OverviewView = () => (
//     <div className="space-y-6">
//       {/* Stats Cards */}
//       <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
//         <div className="bg-gradient-to-r from-blue-500 to-blue-600 text-white p-6 rounded-xl shadow-lg">
//           <div className="flex items-center justify-between">
//             <div>
//               <p className="text-blue-100 text-sm">Total Calls</p>
//               <p className="text-3xl font-bold">{globalStats.totalCalls}</p>
//             </div>
//             <Bell className="w-8 h-8 text-blue-200" />
//           </div>
//         </div>

//         <div className="bg-gradient-to-r from-orange-500 to-red-500 text-white p-6 rounded-xl shadow-lg">
//           <div className="flex items-center justify-between">
//             <div>
//               <p className="text-orange-100 text-sm">Emergency Calls</p>
//               <p className="text-3xl font-bold">{globalStats.emergencyCalls}</p>
//             </div>
//             <AlertTriangle className="w-8 h-8 text-orange-200" />
//           </div>
//         </div>

//         <div className="bg-gradient-to-r from-green-500 to-emerald-500 text-white p-6 rounded-xl shadow-lg">
//           <div className="flex items-center justify-between">
//             <div>
//               <p className="text-green-100 text-sm">Average Response Time</p>
//               <p className="text-3xl font-bold">{globalStats.avgResponseTime}<span className="text-lg"> min</span></p>
//             </div>
//             <Clock className="w-8 h-8 text-green-200" />
//           </div>
//         </div>

//         <div className="bg-gradient-to-r from-purple-500 to-indigo-500 text-white p-6 rounded-xl shadow-lg">
//           <div className="flex items-center justify-between">
//             <div>
//               <p className="text-purple-100 text-sm">Top 5 Most Active Rooms</p>
//               <div className="space-y-1 mt-2">
//                 {Object.entries(roomStatus)
//                   .sort(([,a], [,b]) => (b.callCount || 0) - (a.callCount || 0))
//                   .slice(0, 5)
//                   .map(([roomId, room]) => (
//                     <div key={roomId} className="flex justify-between text-sm">
//                       <span>{roomId}</span>
//                       <div className="bg-white bg-opacity-20 px-2 py-0.5 rounded text-xs">
//                         {room.callCount || 0}
//                       </div>
//                     </div>
//                   ))}
//               </div>
//             </div>
//           </div>
//         </div>
//       </div>

//       {/* Room-wise Call History */}
//       <div className="bg-white rounded-xl shadow-lg p-6">
//         <div className="flex justify-between items-center mb-4">
//           <h3 className="text-xl font-semibold text-gray-800">Room-wise Call History</h3>
//           <button className="flex items-center gap-2 bg-blue-500 hover:bg-blue-600 text-white px-4 py-2 rounded-lg text-sm transition-colors">
//             <Download className="w-4 h-4" />
//             Export
//           </button>
//         </div>

//         <div className="overflow-x-auto">
//           <table className="w-full">
//             <thead>
//               <tr className="border-b-2 border-gray-200">
//                 <th className="text-left py-3 px-4 font-semibold text-gray-700">Room No.</th>
//                 <th className="text-left py-3 px-4 font-semibold text-gray-700">Call Type</th>
//                 <th className="text-left py-3 px-4 font-semibold text-gray-700">Acknowledged At</th>
//                 <th className="text-left py-3 px-4 font-semibold text-gray-700">Attended By</th>
//                 <th className="text-left py-3 px-4 font-semibold text-gray-700">Response Time</th>
//               </tr>
//             </thead>
//             <tbody>
//               {callHistory.slice(0, 5).map((call) => (
//                 <tr key={call.id} className="border-b border-gray-100 hover:bg-gray-50">
//                   <td className="py-3 px-4 text-sm font-medium text-gray-900">{call.room}</td>
//                   <td className="py-3 px-4">
//                     <span className={`inline-flex px-2 py-1 rounded text-xs font-medium ${
//                       call.type === 'EMERGENCY'
//                         ? 'bg-red-100 text-red-800'
//                         : call.type === 'BATHROOM'
//                         ? 'bg-yellow-100 text-yellow-800'
//                         : 'bg-blue-100 text-blue-800'
//                     }`}>
//                       {call.type}
//                     </span>
//                   </td>
//                   <td className="py-3 px-4 text-sm text-gray-600">
//                     {call.timestamp.toLocaleTimeString()}
//                   </td>
//                   <td className="py-3 px-4 text-sm text-gray-600">{call.nurse || 'Pending'}</td>
//                   <td className="py-3 px-4 text-sm text-gray-600">
//                     {call.responseTime ? `${Math.floor(call.responseTime / 60)} min` : 'Pending'}
//                   </td>
//                 </tr>
//               ))}
//             </tbody>
//           </table>
//         </div>
//       </div>

//       {/* Shift Summary and Nurse Performance */}
//       <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
//         <div className="bg-white rounded-xl shadow-lg p-6">
//           <h3 className="text-lg font-semibold mb-4 text-gray-800">Shift Summary Report</h3>
//           <div className="overflow-x-auto">
//             <table className="w-full">
//               <thead>
//                 <tr className="border-b border-gray-200">
//                   <th className="text-left py-2 px-3 text-sm font-semibold text-gray-700">Nurse Name</th>
//                   <th className="text-left py-2 px-3 text-sm font-semibold text-gray-700">Calls Handled</th>
//                   <th className="text-left py-2 px-3 text-sm font-semibold text-gray-700">Avg Response Time</th>
//                   <th className="text-left py-2 px-3 text-sm font-semibold text-gray-700">Emergency Response</th>
//                 </tr>
//               </thead>
//               <tbody>
//                 {nursePerformance.map((nurse, index) => (
//                   <tr key={index} className="border-b border-gray-100">
//                     <td className="py-2 px-3 text-sm text-gray-900">{nurse.name}</td>
//                     <td className="py-2 px-3 text-sm text-gray-600">{nurse.callsHandled}</td>
//                     <td className="py-2 px-3 text-sm text-gray-600">{nurse.avgResponseTime} min</td>
//                     <td className="py-2 px-3 text-sm text-gray-600">{nurse.emergencyResponse} min</td>
//                   </tr>
//                 ))}
//               </tbody>
//             </table>
//           </div>
//         </div>

//         <div className="bg-white rounded-xl shadow-lg p-6">
//           <h3 className="text-lg font-semibold mb-4 text-gray-800">Nurse Performance Report</h3>
//           <div className="space-y-4">
//             {nursePerformance.map((nurse, index) => (
//               <div key={index} className="border border-gray-200 rounded-lg p-4">
//                 <div className="flex items-center gap-3 mb-3">
//                   <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
//                     <User className="w-5 h-5 text-blue-600" />
//                   </div>
//                   <div>
//                     <h4 className="font-medium text-gray-900">{nurse.name}</h4>
//                   </div>
//                 </div>

//                 <div className="grid grid-cols-2 gap-4 text-sm">
//                   <div>
//                     <span className="text-gray-500">Calls Handled:</span>
//                     <div className="font-semibold text-gray-900">{nurse.callsHandled}</div>
//                   </div>
//                   <div>
//                     <span className="text-gray-500">Avg Response:</span>
//                     <div className="font-semibold text-gray-900">{nurse.avgResponseTime} min</div>
//                   </div>
//                   <div>
//                     <span className="text-gray-500">Missed or Delayed (5 min):</span>
//                     <div className="font-semibold text-gray-900">2.8</div>
//                   </div>
//                 </div>
//               </div>
//             ))}
//           </div>
//         </div>
//       </div>
//     </div>
//   );

//   const FrequencyView = () => (
//     <div className="space-y-6">
//       <h2 className="text-2xl font-bold text-gray-800">Nurse Calls Frequency</h2>
//       <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
//         <div className="bg-white p-6 rounded-xl shadow-lg">
//           <h3 className="text-lg font-semibold mb-4 text-gray-700">Daily</h3>
//           <ResponsiveContainer width="100%" height={300}>
//             <BarChart data={frequencyData}>
//               <CartesianGrid strokeDasharray="3 3" />
//               <XAxis dataKey="name" />
//               <YAxis />
//               <Tooltip />
//               <Legend />
//               <Bar dataKey="daily" fill="#3b82f6" />
//             </BarChart>
//           </ResponsiveContainer>
//         </div>
//         <div className="bg-white p-6 rounded-xl shadow-lg">
//           <h3 className="text-lg font-semibold mb-4 text-gray-700">Monthly</h3>
//           <ResponsiveContainer width="100%" height={300}>
//             <BarChart data={frequencyData}>
//               <CartesianGrid strokeDasharray="3 3" />
//               <XAxis dataKey="name" />
//               <YAxis />
//               <Tooltip />
//               <Legend />
//               <Bar dataKey="monthly" fill="#06b6d4" />
//             </BarChart>
//           </ResponsiveContainer>
//         </div>
//         <div className="bg-white p-6 rounded-xl shadow-lg">
//           <h3 className="text-lg font-semibold mb-4 text-gray-700">Yearly</h3>
//           <ResponsiveContainer width="100%" height={300}>
//             <BarChart data={frequencyData}>
//               <CartesianGrid strokeDasharray="3 3" />
//               <XAxis dataKey="name" />
//               <YAxis />
//               <Tooltip />
//               <Legend />
//               <Bar dataKey="yearly" fill="#0ea5e9" />
//             </BarChart>
//           </ResponsiveContainer>
//         </div>
//       </div>
//     </div>
//   );

//   const ResponseTimeView = () => (
//     <div className="space-y-6">
//       <h2 className="text-2xl font-bold text-gray-800">Nurse Calls Response Time</h2>
//       <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
//         <div className="bg-white p-6 rounded-xl shadow-lg">
//           <h3 className="text-lg font-semibold mb-4 text-gray-700">Daily Average</h3>
//           <ResponsiveContainer width="100%" height={300}>
//             <LineChart data={responseTimeData}>
//               <CartesianGrid strokeDasharray="3 3" />
//               <XAxis dataKey="name" />
//               <YAxis />
//               <Tooltip />
//               <Legend />
//               <Line type="monotone" dataKey="daily" stroke="#3b82f6" strokeWidth={2} />
//             </LineChart>
//           </ResponsiveContainer>
//         </div>
//         <div className="bg-white p-6 rounded-xl shadow-lg">
//           <h3 className="text-lg font-semibold mb-4 text-gray-700">Weekly</h3>
//           <ResponsiveContainer width="100%" height={300}>
//             <LineChart data={responseTimeData}>
//               <CartesianGrid strokeDasharray="3 3" />
//               <XAxis dataKey="name" />
//               <YAxis />
//               <Tooltip />
//               <Legend />
//               <Line type="monotone" dataKey="weekly" stroke="#06b6d4" strokeWidth={2} />
//             </LineChart>
//           </ResponsiveContainer>
//         </div>
//         <div className="bg-white p-6 rounded-xl shadow-lg">
//           <h3 className="text-lg font-semibold mb-4 text-gray-700">Monthly</h3>
//           <ResponsiveContainer width="100%" height={300}>
//             <LineChart data={responseTimeData}>
//               <CartesianGrid strokeDasharray="3 3" />
//               <XAxis dataKey="name" />
//               <YAxis />
//               <Tooltip />
//               <Legend />
//               <Line type="monotone" dataKey="monthly" stroke="#0ea5e9" strokeWidth={2} />
//             </LineChart>
//           </ResponsiveContainer>
//         </div>
//       </div>
//     </div>
//   );

//   const NurseBarsView = () => (
//     <div className="space-y-6">
//       <h2 className="text-2xl font-bold text-gray-800">Bar Chart of Each Nurse Call Response Time</h2>
//       <div className="bg-white p-6 rounded-xl shadow-lg">
//         <ResponsiveContainer width="100%" height={400}>
//           <BarChart data={nurseResponseData}>
//             <CartesianGrid strokeDasharray="3 3" />
//             <XAxis dataKey="name" />
//             <YAxis />
//             <Tooltip />
//             <Legend />
//             <Bar dataKey="responseTime" fill="#3b82f6" />
//           </BarChart>
//         </ResponsiveContainer>
//       </div>
//     </div>
//   );

//   const ShiftsView = () => (
//     <div className="space-y-6">
//       <h2 className="text-2xl font-bold text-gray-800">Shift-wise Nurse Calls Frequency and Response Time</h2>
//       <div className="bg-white p-6 rounded-xl shadow-lg">
//         <ResponsiveContainer width="100%" height={400}>
//           <BarChart data={shiftData}>
//             <CartesianGrid strokeDasharray="3 3" />
//             <XAxis dataKey="name" />
//             <YAxis yAxisId="left" orientation="left" stroke="#3b82f6" />
//             <YAxis yAxisId="right" orientation="right" stroke="#06b6d4" />
//             <Tooltip />
//             <Legend />
//             <Bar yAxisId="left" dataKey="frequency" fill="#3b82f6" name="Frequency" />
//             <Bar yAxisId="right" dataKey="avgResponse" fill="#06b6d4" name="Avg Response (min)" />
//           </BarChart>
//         </ResponsiveContainer>
//       </div>
//     </div>
//   );

//   return (
//     <div className="min-h-screen bg-gray-50 flex">
//       {/* Left Sidebar */}
//       <aside className="w-64 bg-white shadow-lg border-r border-gray-200 flex flex-col">
//         <div className="p-4 flex items-center gap-2 border-b border-gray-200">
//           <div className="w-8 h-8 bg-red-500 rounded flex items-center justify-center text-white font-bold text-sm">
//             A
//           </div>
//           <div>
//             <h1 className="text-lg font-bold text-gray-800">asani.io</h1>
//             <p className="text-sm text-gray-600">Integrated Nurse Calling System</p>
//           </div>
//         </div>
//         <nav className="flex-1 overflow-y-auto">
//           <ul className="space-y-1 p-4">
//             <li>
//               <button
//                 onClick={() => setActiveTab('overview')}
//                 className={`w-full text-left py-3 px-4 rounded-lg font-medium text-sm transition-colors flex items-center gap-3 ${
//                   activeTab === 'overview'
//                     ? 'bg-blue-50 text-blue-700 border-r-2 border-blue-700'
//                     : 'text-gray-600 hover:bg-gray-50'
//                 }`}
//               >
//                 <Home className="w-4 h-4" />
//                 Overview
//               </button>
//             </li>
//             <li>
//               <button
//                 onClick={() => setActiveTab('frequency')}
//                 className={`w-full text-left py-3 px-4 rounded-lg font-medium text-sm transition-colors flex items-center gap-3 ${
//                   activeTab === 'frequency'
//                     ? 'bg-blue-50 text-blue-700 border-r-2 border-blue-700'
//                     : 'text-gray-600 hover:bg-gray-50'
//                 }`}
//               >
//                 <BarChart3 className="w-4 h-4" />
//                 Calls Frequency
//               </button>
//             </li>
//             <li>
//               <button
//                 onClick={() => setActiveTab('response')}
//                 className={`w-full text-left py-3 px-4 rounded-lg font-medium text-sm transition-colors flex items-center gap-3 ${
//                   activeTab === 'response'
//                     ? 'bg-blue-50 text-blue-700 border-r-2 border-blue-700'
//                     : 'text-gray-600 hover:bg-gray-50'
//                 }`}
//               >
//                 <Clock className="w-4 h-4" />
//                 Response Time
//               </button>
//             </li>
//             <li>
//               <button
//                 onClick={() => setActiveTab('nursebars')}
//                 className={`w-full text-left py-3 px-4 rounded-lg font-medium text-sm transition-colors flex items-center gap-3 ${
//                   activeTab === 'nursebars'
//                     ? 'bg-blue-50 text-blue-700 border-r-2 border-blue-700'
//                     : 'text-gray-600 hover:bg-gray-50'
//                 }`}
//               >
//                 <Users className="w-4 h-4" />
//                 Nurse Response Bars
//               </button>
//             </li>
//             <li>
//               <button
//                 onClick={() => setActiveTab('shifts')}
//                 className={`w-full text-left py-3 px-4 rounded-lg font-medium text-sm transition-colors flex items-center gap-3 ${
//                   activeTab === 'shifts'
//                     ? 'bg-blue-50 text-blue-700 border-r-2 border-blue-700'
//                     : 'text-gray-600 hover:bg-gray-50'
//                 }`}
//               >
//                 <TrendingUp className="w-4 h-4" />
//                 Shift Analytics
//               </button>
//             </li>
//           </ul>
//         </nav>

//         <div className="p-4 border-t border-gray-200">
//           <div className="text-sm text-gray-500 mb-2">Today</div>
//           <div className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm ${
//             wsConnected ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
//           }`}>
//             <div className={`w-2 h-2 rounded-full ${
//               wsConnected ? 'bg-green-500' : 'bg-red-500'
//             } animate-pulse`}></div>
//             {wsConnected ? 'Connected' : 'Disconnected'}
//           </div>
//         </div>
//       </aside>

//       {/* Main Content */}
//       <div className="flex-1 flex flex-col">
//         {/* Header */}
//         <header className="bg-white shadow-sm border-b border-gray-200">
//           <div className="px-6 py-4 flex justify-between items-center">
//             <div>
//               <h2 className="text-xl font-semibold text-gray-800 capitalize">
//                 {activeTab === 'nursebars' ? 'Nurse Response Analysis' : activeTab}
//               </h2>
//               <p className="text-sm text-gray-600 mt-1">
//                 {new Date().toLocaleDateString('en-US', {
//                   weekday: 'long',
//                   year: 'numeric',
//                   month: 'long',
//                   day: 'numeric'
//                 })}
//               </p>
//             </div>

//             <div className="flex items-center gap-4">
//               <div className="text-sm text-gray-500">
//                 {new Date().toLocaleTimeString()}
//               </div>
//               <div className="text-sm text-gray-700 font-medium">
//                 Admin
//               </div>
//               <button className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors">
//                 <Settings className="w-5 h-5" />
//               </button>
//             </div>
//           </div>
//         </header>

//         <main className="flex-1 px-6 py-8 overflow-y-auto">
//           {activeTab === 'overview' && <OverviewView />}
//           {activeTab === 'frequency' && <FrequencyView />}
//           {activeTab === 'response' && <ResponseTimeView />}
//           {activeTab === 'nursebars' && <NurseBarsView />}
//           {activeTab === 'shifts' && <ShiftsView />}
//         </main>
//       </div>
//     </div>
//   );
// };

// export default HospitalDashboard;