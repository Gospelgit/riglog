// Generic starter checklists. A company can import its own library (CSV) from More > Checklist library.
window.RIGLOG_TEMPLATES = {
  "Diesel Engine": [
    ["Daily","","Engine oil","Check oil level, condition and leaks.","Level within OEM range; no active leak."],
    ["Daily","","Coolant","Check coolant level, hoses and radiator.","Correct level; no leak or overheating."],
    ["Daily","","Fuel system","Inspect fuel lines, filters and connections.","No leak or contamination."],
    ["Daily","","Air intake","Check air filter restriction and intake hoses.","Clean, secure, unrestricted."],
    ["Daily","","Operating condition","Monitor oil pressure, temperature, vibration and noise.","Parameters within OEM range."],
    ["Weekly","","Cooling system","Clean radiator; inspect fan, belts and thermostat.","Cooling system clean and effective."],
    ["Weekly","","Mountings","Inspect engine mounts, coupling and fasteners.","Secure; no abnormal movement."],
    ["Hours","250","250 h service","Change engine oil and filter, fuel filter per OEM.","Service done with correct parts and fluids."],
    ["Hours","1000","1,000 h service","Detailed inspection of cooling, fuel, lubrication and turbo.","No unacceptable wear."],
    ["Periodic","","Major overhaul","Complete OEM major service at specified hours.","Engine fit for duty."]
  ],
  "Generator": [
    ["Daily","","Output","Check voltage, frequency and load.","Stable and within limits."],
    ["Daily","","Connections","Inspect terminals, cables and protective devices.","Secure and undamaged."],
    ["Daily","","Alarms","Check meters, alarms and shutdown indications.","Controls and alarms working."],
    ["Weekly","","Alternator","Inspect windings, bearings, cooling and coupling.","No abnormal condition."],
    ["Hours","500","500 h service","Engine, filter and lubrication service per OEM.","Service completed."],
    ["Periodic","","Insulation test","Insulation resistance and protection testing.","Results acceptable."]
  ],
  "Mud Pump": [
    ["Daily","","Power end oil","Check oil level, condition, leaks and temperature.","Within OEM range; no leak."],
    ["Daily","","Fluid end","Inspect liners, pistons, valves, seats and covers.","No abnormal leak or critical wear."],
    ["Daily","","Pressure system","Check discharge pressure, pulsation dampener and gauges.","Stable and within limits."],
    ["Daily","","Vibration and noise","Monitor pump vibration, noise and temperature.","No abnormal condition."],
    ["Weekly","","Fluid end inspection","Inspect valves, seats, liners, pistons, rods and packing.","Within OEM limits."],
    ["Weekly","","Relief devices","Inspect dampener, gauges and relief valve.","Serviceable."],
    ["Hours","500","500 h service","Lubrication, oil/filter and fluid-end service.","Service completed."],
    ["Hours","1000","1,000 h inspection","Detailed power-end and fluid-end inspection.","No unacceptable wear."],
    ["Periodic","","Pressure test","Pressure test and overhaul of critical parts.","Fit for service."]
  ],
  "Air Compressor": [
    ["Daily","","Oil level","Check compressor oil level and condition.","Within range and clean."],
    ["Daily","","Pressure","Check discharge pressure and cut-in/cut-out.","Within approved range."],
    ["Daily","","Drain","Drain condensate from receiver.","Condensate removed."],
    ["Weekly","","Safety devices","Inspect relief valve, pressure switch and controls.","Intact and serviceable."],
    ["Hours","1000","1,000 h service","Oil, filter and air filter service.","Pressure and flow satisfactory."]
  ],
  "Crane": [
    ["Daily","","Structure","Inspect boom, chassis, outriggers and welds.","No crack or deformation."],
    ["Daily","","Wire rope and hook","Inspect rope, sheaves, hook and latch.","No rejectable defect; latch positive."],
    ["Daily","","Hydraulics","Inspect cylinders, hoses and fittings.","No leak or damage."],
    ["Daily","","Limit devices","Test controls, alarms and limit switches.","Working."],
    ["Weekly","","Detailed inspection","Boom, rope, hydraulics, outriggers and controls.","Within OEM and statutory limits."],
    ["Annual","","Load test and certification","Statutory inspection and load test.","Certificate current."]
  ],
  "Fire Extinguishers": [
    ["Weekly","","Location and condition","Check presence, access, pin, seal and gauge.","In place, charged, unobstructed."],
    ["Annual","","Service","Service, refill or hydrostatic test per maker.","Service tag current."]
  ]  ,
  "Top Drive": [
    ["Daily","","Lube oil and hydraulics","Check gearbox oil, hydraulic level, pressures and leaks.","Levels and pressures within OEM range; no leak."],
    ["Daily","","Pipe handler","Inspect link tilt, IBOP actuator, back-up wrench and grabber dies.","Functions correctly; dies sharp and secure."],
    ["Daily","","Guide and dolly","Inspect guide rail, dolly rollers and retaining pins.","Secure; no abnormal wear or loose pins."],
    ["Daily","","Torque and rpm readout","Compare drill floor readout with actual operation.","Readings consistent; alarms working."],
    ["Weekly","","Dropped object check","Inspect bolts, safety wire, covers and secondary retention.","All secured; nothing loose."],
    ["Weekly","","IBOP function test","Function test upper and lower IBOP.","Opens and closes fully."],
    ["Hours","250","250 h service","Grease bearings, wash pipe packing check, filter change per OEM.","Service completed."],
    ["Hours","1000","1,000 h service","Gearbox oil change, motor and brake inspection per OEM.","No unacceptable wear."],
    ["Periodic","","Main shaft and load path NDT","Category III/IV inspection of load path per OEM and API RP 8B.","Inspection certificate current."]
  ],
  "Drawworks": [
    ["Daily","","Brakes","Check brake function, band or disc wear, and cooling water.","Brake holds rated load; wear within limits."],
    ["Daily","","Crown and floor saver","Function test crown-o-matic / anti-collision.","Stops block at set point."],
    ["Daily","","Chains, clutches and lubrication","Check oil level, chain lube, clutch air and leaks.","Within OEM range; no leak."],
    ["Daily","","Drill line spooling","Inspect drum spooling and line condition on drum.","Even spooling; no crushing or kinks."],
    ["Weekly","","Mountings and guards","Inspect skid bolts, guards and drum flanges.","Secure and intact."],
    ["Hours","500","500 h service","Lubrication, brake adjustment and inspection per OEM.","Service completed."],
    ["Periodic","","Brake system overhaul","Replace pads/bands and inspect rims or discs per OEM.","Fit for service."]
  ],
  "Drill Line": [
    ["Daily","","Visual inspection","Inspect line at drum, deadline anchor and sheaves for broken wires.","No broken wires beyond limits; no kinks."],
    ["Daily","","Ton-miles","Record ton-miles since last slip and cut.","Within slip-and-cut programme."],
    ["Weekly","","Deadline anchor","Inspect anchor, clamp, weight sensor and wire rope clips.","Secure; sensor reading correct."],
    ["Periodic","","Slip and cut","Slip and cut line per ton-mile programme.","Done and recorded."]
  ],
  // Hoisting equipment, one type per item (Caleb: "hoisting equipment" is a group name, 14 Dec).
  "Crown Block": [
    ["Weekly","","Crown sheaves","Inspect crown sheaves, bearings, guards and bumper blocks.","Sheaves turn freely; no damage; guards fitted."],
    ["Periodic","","Category III/IV inspection","Load path inspection per API RP 8B.","Certificate current."]
  ],
  "Travelling Block and Hook": [
    ["Daily","","Block and hook","Inspect sheaves, hook latch, pins and guards.","No damage; latch works; pins secured."],
    ["Periodic","","Category III/IV inspection","Load path inspection per API RP 8B.","Certificate current."]
  ],
  "Elevators and Links": [
    ["Daily","","Elevators and links","Inspect latch, hinge pins, bore and links for wear and cracks.","Latch locks; wear within limits."],
    ["Periodic","","Category III/IV inspection","Load path inspection per API RP 8B.","Certificate current."]
  ],
  "Slips and Tongs": [
    ["Daily","","Slips and tongs","Inspect dies, inserts, hinge pins and safety lines.","Dies sharp; pins and lines secure."],
    ["Weekly","","Tong torque gauge","Check torque gauge and load cell reading.","Reading matches; gauge undamaged."]
  ],
  "Hoisting Equipment": [
    ["Daily","","Travelling block and hook","Inspect sheaves, hook latch, pins and guards.","No damage; latch works; pins secured."],
    ["Daily","","Elevators and links","Inspect latch, hinge pins, bore and links for wear and cracks.","Latch locks; wear within limits."],
    ["Daily","","Slips and tongs","Inspect dies, inserts, hinge pins and safety lines.","Dies sharp; pins and lines secure."],
    ["Weekly","","Crown block","Inspect crown sheaves, bearings and guards.","Sheaves turn freely; no damage."],
    ["Periodic","","Category III/IV inspection","Load path inspection per API RP 8B.","Certificate current."]
  ],
  "BOP and Well Control": [
    ["Daily","","Accumulator unit","Check accumulator pressure, manifold pressure, fluid level and pumps.","Pressures within required range; pumps auto-start."],
    ["Daily","","Control panels","Check remote and driller's panel indications and air supply.","Panels match valve positions."],
    ["Weekly","","Function test","Function test annular and rams from each panel; record closing times.","All functions close within required time."],
    ["Weekly","","Choke and kill lines","Inspect choke manifold, valves, gauges and lines.","Valves operate; no leak."],
    ["Periodic","","Pressure test","Low and high pressure test of BOP and manifold per programme.","Tests pass and are charted."],
    ["Periodic","","Accumulator drawdown test","Drawdown test per API 53.","Meets minimum pressure."]
  ],
  "Shale Shaker": [
    ["Daily","","Screens","Inspect screens for tears, blinding and seal.","No torn screens; correct mesh in use."],
    ["Daily","","Vibrator motors","Check motor temperature, noise and mounting bolts.","Normal operation; bolts tight."],
    ["Daily","","Basket and isolators","Inspect basket, springs or rubber isolators and deck seals.","No cracks; isolators intact."],
    ["Weekly","","Motor electrical","Inspect cables, glands and earthing (hazardous area).","Intact and certified."],
    ["Hours","2000","Motor bearings","Grease or replace vibrator motor bearings per OEM.","Service completed."]
  ],
  "Solids Control and Degasser": [
    ["Daily","","Degasser","Check vacuum, discharge line and float valve.","Operating; discharge routed safely."],
    ["Daily","","Desander and desilter","Check cone discharge, pressure and plugging.","Spray discharge; feed pressure correct."],
    ["Daily","","Centrifuge","Check vibration, bowl speed and feed.","Within OEM limits."],
    ["Weekly","","Agitators and mud guns","Inspect gearboxes, shafts and oil level.","No leak or abnormal noise."]
  ],
  "Mud Tanks and Trip Tank": [
    ["Daily","","Trip tank","Check level indicator, pump and alarm.","Readings accurate; alarm working."],
    ["Daily","","PVT sensors","Check pit volume totaliser and flow-out sensor against tanks.","Readings agree; alarms set."],
    ["Weekly","","Tanks and gratings","Inspect tank walls, gratings, handrails and valves.","No leak; walkways safe."],
    ["Periodic","","Clean out","Clean tanks and inspect internal condition.","Clean; no corrosion holes."]
  ],
  "Mud Motor": [
    ["Daily","","Run hours","Record circulating and drilling hours against motor limit.","Within rated life."],
    ["Daily","","Surface test","Surface function test before running in hole.","Rotates freely; pressure drop normal."],
    ["Daily","","Bit-to-bend and AKO","Confirm bend setting and record after each run.","Setting matches plan."],
    ["Periodic","","Redress","Send for redress after run or at hour limit.","Redress report received."]
  ],
  "MWD Tool": [
    ["Daily","","Surface system","Check transducer, decoder, depth tracking and rig floor display.","Pulses decoded; depth correct."],
    ["Daily","","Survey QC","Check survey gravity, magnetic field and dip against reference.","Surveys pass QC limits."],
    ["Daily","","Battery and circulating hours","Record battery use and circulating hours.","Within tool limits."],
    ["Periodic","","Shop service","Return for calibration and service per vendor schedule.","Calibration certificate current."]
  ],
  "Drill String": [
    ["Daily","","Connections","Inspect pin, box and shoulders when making up; dope correctly.","No galling or damage."],
    ["Daily","","Rotating hours","Record rotating hours and footage per string component.","Tracked against inspection plan."],
    ["Weekly","","Jars and subs","Record jar hours and inspect crossover subs and float valves.","Within limits."],
    ["Periodic","","DS-1 inspection","Inspect drill pipe, HWDP and collars per DS-1 / API RP 7G-2.","Inspection report current."]
  ],
  "Power System (SCR/VFD)": [
    ["Daily","","Control house","Check air conditioning, alarms and earth fault indication.","Room cool; no active alarm."],
    ["Daily","","Load sharing","Check generator load sharing and power limit.","Balanced; within limits."],
    ["Weekly","","Cabinets","Inspect filters, cable terminations and cooling fans.","Clean and secure."],
    ["Periodic","","Thermal scan and protection test","Thermal imaging and protection relay testing.","No hot spots; relays trip correctly."]
  ]  ,
  "Cementing Unit": [
    ["Daily","","Engines and transmission","Check oil, coolant, fuel and transmission levels; leaks.","Levels within OEM range; no leak."],
    ["Daily","","Triplex pumps","Inspect power end oil, fluid end packing, valves and seats.","No abnormal leak or wear."],
    ["Daily","","Mixing system","Check recirculating mixer, densometer, jets and hopper.","Clean, no blockage; densometer reading checked."],
    ["Daily","","Pressure and relief","Check pressure gauges, kick-out and relief valve settings.","Set below line rating; working."],
    ["Weekly","","Densometer calibration check","Verify densometer with fresh water (8.33 ppg).","Within tolerance."],
    ["Weekly","","Displacement tanks","Inspect tanks, valves and level markers.","Clean; markings readable."],
    ["Hours","250","250 h service","Engine and pump oil and filter service per OEM.","Service completed."],
    ["Periodic","","Pressure test","Pressure test unit manifold and discharge lines.","Test passed and recorded."]
  ],
  "Bulk Cement System": [
    ["Daily","","Silos and pods","Check vents, pressure relief valves, hatches and seals.","Relief valves free; hatches sealed."],
    ["Daily","","Air supply","Check air compressor, dryer and supply pressure.","Dry air at required pressure."],
    ["Weekly","","Transfer lines","Inspect hoses, couplings and valves for wear and leaks.","No wear through; couplings secure."],
    ["Periodic","","Pressure vessel inspection","Statutory inspection of pressure vessels.","Certificate current."]
  ],
  "Batch Mixer": [
    ["Daily","","Agitators and paddles","Check agitator drive, gearbox oil and shaft seals.","No leak or abnormal noise."],
    ["Daily","","Tub and valves","Inspect tub, valves and level indicators; wash out after job.","Clean; valves operate."],
    ["Weekly","","Centrifugal pumps","Inspect pump packing, impeller and suction lines.","No leak; flow normal."]
  ],
  "Cementing Head and Plugs": [
    ["Daily","","Before each job","Inspect cementing head, plug container, pins and indicator flag.","Pins and flag work; correct plugs loaded."],
    ["Daily","","Seals and threads","Inspect seals, O-rings and connections.","No damage; correct thread type."],
    ["Periodic","","Pressure test and certification","Pressure test to rated working pressure.","Certificate current."]
  ],
  "High-Pressure Treating Iron": [
    ["Daily","","Before rig-up","Inspect pipe, chiksans, unions and plug valves for damage and wash.","No visible damage; ID tags present."],
    ["Daily","","Restraints","Check whip checks and restraints on every connection.","All connections restrained."],
    ["Periodic","","Wall thickness and pressure test","UT wall thickness and pressure test per programme.","Within limits; certified."]
  ],
  "Gas Detector": [
    ["Daily","","Bump test","Bump test portable and fixed detectors before use.","Alarm responds to test gas."],
    ["Weekly","","Fixed detector heads","Inspect heads, cables and alarm beacons.","Clean and working."],
    ["Periodic","","Calibration","Calibrate with certified gas per maker.","Calibration certificate current."]
  ]
};

// Departments and the equipment types suggested for each when a team sets up.
window.RIGLOG_DEPTS = {
  "Drilling": ["Top Drive", "Drawworks", "Crown Block", "Travelling Block and Hook", "Elevators and Links", "Slips and Tongs", "Drill Line", "Mud Pump", "BOP and Well Control", "Drill String", "Mud Motor", "MWD Tool"],
  "Mud and Solids Control": ["Shale Shaker", "Solids Control and Degasser", "Mud Tanks and Trip Tank"],
  "Cementing": ["Cementing Unit", "Bulk Cement System", "Batch Mixer", "Cementing Head and Plugs", "High-Pressure Treating Iron"],
  "Mechanical Maintenance": ["Diesel Engine", "Air Compressor", "Crane"],
  "Electrical": ["Generator", "Power System (SCR/VFD)"],
  "HSE": ["Fire Extinguishers", "Gas Detector"]
};
// Items shown under one heading on the setup screen, and items set up by size instead of quantity.
window.RIGLOG_GROUPS = {"Crown Block": "Hoisting equipment", "Travelling Block and Hook": "Hoisting equipment", "Elevators and Links": "Hoisting equipment", "Slips and Tongs": "Hoisting equipment"};
window.RIGLOG_BY_SIZE = ["Drill Line"];
window.RIGLOG_PREFIX = {"Top Drive": "TD", "Drawworks": "DW", "Hoisting Equipment": "HE", "Crown Block": "CB", "Travelling Block and Hook": "TB", "Elevators and Links": "EL", "Slips and Tongs": "ST", "Drill Line": "DL", "Mud Pump": "MP", "BOP and Well Control": "BOP",
  "Drill String": "DS", "Mud Motor": "MM", "MWD Tool": "MWD", "Shale Shaker": "SS", "Solids Control and Degasser": "SC", "Mud Tanks and Trip Tank": "MT",
  "Cementing Unit": "CU", "Bulk Cement System": "BC", "Batch Mixer": "BM", "Cementing Head and Plugs": "CH", "High-Pressure Treating Iron": "HPI",
  "Diesel Engine": "DE", "Air Compressor": "AC", "Crane": "CR", "Generator": "GEN", "Power System (SCR/VFD)": "PWR", "Fire Extinguishers": "FE", "Gas Detector": "GD"};

// Prediction model family per equipment type. Each family uses its own clock:
//   rotating = run hours between failures (engines, pumps, hoisting, rotating machinery)
//   downhole = circulating/run hours of tools that go in the hole and come back for redress
//   calendar = days between failures (inspected or certified on a calendar, little run-hour wear)
// typical = sourced industry figure in the family's unit, or null when we have no source yet.
window.RIGLOG_MODELS = {
  "Diesel Engine": "rotating", "Generator": "rotating", "Mud Pump": "rotating", "Air Compressor": "rotating", "Crane": "rotating",
  "Top Drive": "rotating", "Drawworks": "rotating", "Hoisting Equipment": "rotating", "Crown Block": "rotating", "Travelling Block and Hook": "rotating", "Elevators and Links": "calendar", "Slips and Tongs": "calendar", "Drill Line": "rotating", "Shale Shaker": "rotating",
  "Solids Control and Degasser": "rotating", "Power System (SCR/VFD)": "rotating", "Cementing Unit": "rotating", "Batch Mixer": "rotating",
  "Mud Motor": "downhole", "MWD Tool": "downhole", "Drill String": "downhole",
  "BOP and Well Control": "calendar", "Mud Tanks and Trip Tank": "calendar", "Bulk Cement System": "calendar", "Cementing Head and Plugs": "calendar",
  "High-Pressure Treating Iron": "calendar", "Fire Extinguishers": "calendar", "Gas Detector": "calendar"
};
window.RIGLOG_TYPICAL = {};   // e.g. {"Mud Pump": {value: 0, unit: "h", source: "..."}} — added only with a source.
