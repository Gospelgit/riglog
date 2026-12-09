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
  ]
};
