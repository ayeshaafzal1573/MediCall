```mermaid
flowchart TD
    %% ==========================================
    %% 1. STYLE DEFINITIONS
    %% ==========================================
    classDef startend fill:#2d3436,stroke:#636e72,stroke-width:2px,color:white;
    classDef process fill:#e3f2fd,stroke:#2196f3,stroke-width:2px;
    classDef decision fill:#fff9c4,stroke:#fbc02d,stroke-width:2px,shape:diamond;
    classDef storage fill:#e1bee7,stroke:#8e24aa,stroke-width:2px,shape:cylinder;
    classDef io fill:#ffccbc,stroke:#d84315,stroke-width:2px,shape:parallelogram;
    classDef logic fill:#c8e6c9,stroke:#43a047,stroke-width:2px;
    classDef fail fill:#ffcdd2,stroke:#c62828,stroke-width:2px;

    %% ==========================================
    %% 2. SETUP PHASE
    %% ==========================================
    Start([Power On])
    
    %% Hardware Initialization
    InitHW["<b>Initialize Core</b><br/>Serial, EEPROM 128B<br/>LittleFS Mount"]
    InitNCS["<b>Init NCS Hardware</b><br/>MCP23017 Check<br/>Setup PinModes<br/>Load Bed Types"]
    
    %% Fail-Safe Recovery
    LoadState["<b>Load Last State</b><br/>Read EEPROM 31-36"]
    
    %% NEW: Load Op Mode
    LoadOpMode["<b>Load Op Mode</b><br/>Read EEPROM 61<br/>(0=Local, 1=Cloud, 2=Hybrid)"]

    CheckState{"<b>Was Active?</b><br/>(Power Loss)"}
    RestoreRelay["<b>FAIL-SAFE ACTIVATE</b><br/>Turn Relay & LEDs ON<br/>Immediately"]

    %% Logic: Check if Device is configured
    CheckID{"<b>EEPROM Check</b><br/>Device ID Set?"}
    
    %% Parameter Setup (Global Buffers)
    SetupGlobal["<b>Init WiFiManager</b><br/>Create Global Buffers"]
    
    %% NEW: Add Op Mode Param
    AddParamAll["<b>Add All Params</b><br/>Device ID Input<br/>Bed Type Inputs<br/><b>Op Mode Input</b>"]
    AddParamBed["<b>Add Bed Params</b><br/>Skip ID Input"]

    %% AutoConnect Logic
    WiFiConnect{"<b>AutoConnect</b><br/>Saved WiFi Available?"}
    
    StartAP_First["<b>Start AP: First Boot</b><br/>SSID: Asani NCS First Boot"]
    StartAP_Secure["<b>Start AP: Secured</b><br/>SSID: Asani NCS Secured"]
    
    PortalWait[/"<b>User Config</b><br/>Enter ID, Bed Types<br/>& Op Mode"/]
    
    SaveTrigger{"<b>User Saved?</b>"}
    SaveEEPROM_Setup["<b>Save to EEPROM</b><br/>Device ID, Types, IP<br/>& <b>Op Mode</b>"]
    Restart_Setup["<b>System Restart</b>"]

    %% Post-Connection Setup
    SetupServices["<b>Setup Services</b><br/>Web Server /unit<br/>NTP Client Start"]
    
    %% UPDATED: Non-Blocking NTP
    NTPSync{"<b>NTP Sync (2s Timeout)</b><br/>Try Google/Pool NTP"}
    SSLInit["<b>Init BearSSL</b><br/>Load Certs from Flash<br/>Set Buffers 1024/512"]
    
    %% UPDATED: Init based on Op Mode
    InitMQTT["<b>Init MQTT Clients</b><br/>Setup based on Op Mode:<br/>0: Local Only<br/>1: Cloud Only<br/>2: Both"]

    %% ==========================================
    %% 3. MAIN LOOP
    %% ==========================================
    Loop(("<b>Main Loop</b>"))
    
    %% Service Maintenance
    WMProc["<b>WiFiManager</b><br/>wm.process"]
    WebProc["<b>Web Server</b><br/>Handle /unit Download<br/>Handle /delete"]
    
    %% NEW: Active WiFi Retry
    WiFiRetry["<b>Handle WiFi Retry</b><br/>Retry every 60s if Disconnected<br/>Stop Portal if Connected"]

    %% Connectivity Checks
    CheckWiFiLoop{"WiFi Connected?"}
    
    %% UPDATED: Reconnect Logic
    ReconnectMQTT["<b>Reconnect Logic</b><br/>Check <b>Op Mode</b><br/>Mode 0/2: Connect Local<br/>Mode 1/2: Connect Cloud (If NTP Valid)"]
    
    %% Startup Publish Logic
    StartupPubLogic{"<b>First Connect?</b><br/>(hasPublishedStartupStatus)"}
    RunStartupPub["<b>Publish All Bed States</b><br/>Sync Dashboard UI"]

    MQTTLoop["<b>client.loop</b>"]

    %% MQTT Callback Handling
    MsgRecv{"<b>MQTT Msg?</b><br/>Topic: .../x"}
    ParseJSON["<b>Parse JSON</b>"]
    CmdType{"<b>Command Type</b>"}
    
    CmdIP["<b>Save IP & Reboot</b>"]
    CmdRST["<b>System Restart</b>"]
    CmdRB["<b>Remote Reset Bed</b>"]
    CmdTST["<b>Toggle Test Mode</b>"]
    
    %% NEW: Commands
    CmdTS["<b>Manual Time Sync (ts)</b><br/>Set Unix Time<br/>Force ntpAvailable=true"]
    CmdOM["<b>Set Op Mode (om)</b><br/>Save to EEPROM<br/>Restart Device"]

    %% NCS Logic Core
    CheckTestMode{"<b>Test Mode?</b><br/>(_testMode flag)"}

    %% TEST MODE BRANCH
    ReadTestInputs["<b>Read Inputs</b><br/>(No Debounce Logging)"]
    UpdateLEDsOnly["<b>Update LEDs</b><br/>Relay Forced OFF"]
    
    TestPulse["<b>Test Mode Pulse</b><br/>Every 10s:<br/>Relay + Call LED ON (500ms)<br/>(Non-blocking)"]

    %% NORMAL MODE BRANCH
    ReadInputs["<b>Read Inputs</b><br/>Debounce 50ms"]
    
    %% Call Logic
    IsCall{"<b>Call Btn Low?</b><br/>& !Active"}
    SetCall["<b>Activate Call</b><br/>Set state = True"]
    
    %% Reset Logic
    IsReset{"<b>Reset Btn Low?</b><br/>& Active"}
    CheckDur{"<b>Duration Check</b><br/>> 1000ms?"}
    SetReset["<b>Reset Call</b><br/>Set state = False"]

    %% Output & Logging
    SaveStateEEPROM["<b>Save State EEPROM</b><br/>(Fail-Safe Update)"]
    ActOutputs["<b>Update Outputs</b><br/>LEDs & Relay"]
    
    CheckStorage{"<b>Storage > 90%?</b>"}
    TrimLogs["<b>Trim Logs</b><br/>Delete Oldest 10%<br/>of Largest File"]
    
    LogCSV[("<b>LittleFS Log</b><br/>Append to unitX.csv")]
    
    PubEvent["<b>Publish Event</b><br/>Topic: .../t"]

    %% Configuration Management
    CheckShouldSave{"<b>shouldSaveConfig?</b>"}
    SaveEEPROM_Loop["<b>Save Settings</b>"]
    Restart_Loop["<b>System Restart</b>"]

    %% Housekeeping & Periodic Publish
    TimeSync["<b>Housekeeping</b><br/>Handle Time (Detect NTP)<br/>Handle LEDs"]
    
    SerialPub["<b>Periodic Status Publish</b><br/>Every 5s<br/>Payload: ip, rs, ab, at, ntp, m"]

    Delay["Delay 50ms"]

    %% ==========================================
    %% 4. CONNECTIONS
    %% ==========================================
    Start:::startend --> InitHW:::process
    InitHW --> LoadState:::storage
    LoadState --> LoadOpMode:::storage
    LoadOpMode --> InitNCS:::process
    InitNCS --> CheckState:::decision
    
    CheckState -- Yes --> RestoreRelay:::fail
    RestoreRelay --> SetupGlobal:::process
    CheckState -- No --> SetupGlobal
    
    SetupGlobal --> CheckID:::decision

    %% Setup Branching
    CheckID -- No (First Boot) --> AddParamAll:::logic
    CheckID -- Yes (configured) --> AddParamBed:::logic
    
    AddParamAll --> WiFiConnect:::decision
    AddParamBed --> WiFiConnect

    WiFiConnect -- Yes --> SetupServices:::process
    
    %% Portal Logic
    WiFiConnect -- No --> CheckID_Portal{"ID Set?"}
    CheckID_Portal -- No --> StartAP_First:::io
    CheckID_Portal -- Yes --> StartAP_Secure:::io
    
    StartAP_First --> PortalWait:::io
    StartAP_Secure --> PortalWait
    
    PortalWait --> SaveTrigger:::decision
    SaveTrigger -- Yes --> SaveEEPROM_Setup:::storage
    SaveEEPROM_Setup --> Restart_Setup:::startend
    SaveTrigger -- No --> SetupServices

    %% Transition to Loop
    SetupServices --> NTPSync:::decision
    NTPSync -- Yes/No (Non-Blocking) --> SSLInit:::process
    SSLInit --> InitMQTT:::process
    InitMQTT --> Loop

    %% Loop Logic
    Loop --> WMProc:::process
    WMProc --> WebProc:::process
    WebProc --> WiFiRetry:::logic
    WiFiRetry --> CheckWiFiLoop:::decision

    %% Connectivity
    CheckWiFiLoop -- Yes/No --> ReconnectMQTT:::logic
    ReconnectMQTT --> CheckBrokersLoop{"Brokers Connected?"}

    CheckBrokersLoop -- Yes --> StartupPubLogic:::decision
    StartupPubLogic -- Yes (Once) --> RunStartupPub:::io
    RunStartupPub --> MQTTLoop
    StartupPubLogic -- No --> MQTTLoop:::process
    
    CheckBrokersLoop -- No --> MQTTLoop

    %% Callback Processing
    MQTTLoop --> MsgRecv:::decision
    MsgRecv -- Yes --> ParseJSON:::logic
    ParseJSON --> CmdType:::decision
    
    CmdType -- "ip" --> CmdIP:::storage
    CmdType -- "rst" --> CmdRST:::startend
    CmdType -- "rb" --> CmdRB:::process
    CmdType -- "tst" --> CmdTST:::process
    CmdType -- "ts" --> CmdTS:::storage
    CmdType -- "om" --> CmdOM:::storage
    
    CmdIP --> Restart_Loop
    CmdRB --> CheckTestMode
    CmdTST --> CheckTestMode
    CmdTS --> CheckShouldSave
    CmdOM --> Restart_Loop
    
    MsgRecv -- No --> CheckTestMode

    %% NCS Logic
    CheckTestMode -- Yes --> ReadTestInputs:::process
    ReadTestInputs --> UpdateLEDsOnly:::io
    UpdateLEDsOnly --> TestPulse:::logic
    TestPulse --> TimeSync
    
    CheckTestMode -- No --> ReadInputs:::process
    ReadInputs --> IsCall:::decision
    
    %% Call Path
    IsCall -- Yes --> SetCall:::logic
    SetCall --> SaveStateEEPROM:::storage
    SaveStateEEPROM --> ActOutputs:::process
    ActOutputs --> CheckStorage:::decision
    
    CheckStorage -- Yes --> TrimLogs:::process
    TrimLogs --> LogCSV
    CheckStorage -- No --> LogCSV:::storage
    
    LogCSV --> PubEvent:::io
    PubEvent --> CheckShouldSave

    %% Reset Path
    IsCall -- No --> IsReset:::decision
    IsReset -- Yes --> CheckDur:::decision
    CheckDur -- Yes --> SetReset:::logic
    SetReset --> SaveStateEEPROM
    
    CheckDur -- No --> CheckShouldSave
    IsReset -- No --> CheckShouldSave

    %% Config Save Path
    CheckShouldSave -- Yes --> SaveEEPROM_Loop:::storage
    SaveEEPROM_Loop --> Restart_Loop:::startend

    %% Housekeeping
    CheckShouldSave -- No --> TimeSync:::process
    TimeSync --> SerialPub:::process
    SerialPub --> Delay:::process
    Delay --> Loop
    ```