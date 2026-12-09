import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { playAlertChime } from '../utils/soundAlert';

const STORAGE_KEY = 'aegis_response_state_v1';
const LITE_MODE_KEY = 'aegis_response_lite_mode_v1';
const MUTED_KEY = 'aegis_response_muted_v1';

function formatTimelineClock(date = new Date()) {
  return date.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

function createTimelineEntry(event, actor, status) {
  return {
    time: formatTimelineClock(),
    event,
    actor,
    status,
  };
}

const INITIAL_INCIDENTS = [
  {
    id: 'INC-101',
    type: 'Fire',
    title: 'Commercial Transformer Fire near Karve Statue',
    description:
      'High-voltage MSEDCL transformer sparked and ignited adjacent hoarding and electrical cables. Heavy smoke reported; nearby shops evacuating.',
    location: 'Kothrud, Pune',
    lat: 18.5074,
    lng: 73.8077,
    priority: 'Critical',
    status: 'Dispatched',
    timestamp: '2026-12-09T10:32:00+05:30',
    imageUrl: null,
    assignedUnitIds: ['RES-04', 'RES-01'],
    timeline: [
      { time: '10:32 AM', event: 'SOS Reported by Citizen', actor: 'Citizen', status: 'Reported' },
      { time: '10:33 AM', event: 'Verified by Command Center', actor: 'Command', status: 'Verified' },
      { time: '10:34 AM', event: 'FT-01 (Fire Truck) & AMB-01 Dispatched', actor: 'Command', status: 'Dispatched' },
      { time: '10:38 AM', event: 'FT-01 & AMB-01 Arrived On Scene', actor: 'FT-01', status: 'On Scene' },
    ],
  },
  {
    id: 'INC-102',
    type: 'Flood',
    title: 'Flash Waterlogging at Phase 2 Underpass',
    description:
      'Burst municipal water main combined with storm drain blockage has submerged the Hinjewadi Phase 2 underpass by ~3 feet. Two commuter cabs stranded.',
    location: 'Hinjewadi IT Park, Pune',
    lat: 18.5913,
    lng: 73.7389,
    priority: 'High',
    status: 'Verified',
    timestamp: '2026-12-09T10:18:00+05:30',
    imageUrl: null,
    assignedUnitIds: [],
    timeline: [
      { time: '10:18 AM', event: 'SOS Reported by Citizen', actor: 'Citizen', status: 'Reported' },
      { time: '10:21 AM', event: 'Verified by Command Center', actor: 'Command', status: 'Verified' },
    ],
  },
  {
    id: 'INC-103',
    type: 'Medical',
    title: 'Mass Heatstroke & Exhaustion at Marathon Route',
    description:
      'Multiple runners collapsed near Lane 7 junction due to sudden humidity spike. Local volunteers administering oral rehydration; urgent ALS support needed.',
    location: 'Koregaon Park, Pune',
    lat: 18.5362,
    lng: 73.894,
    priority: 'Critical',
    status: 'Dispatched',
    timestamp: '2026-12-09T10:44:00+05:30',
    imageUrl: null,
    assignedUnitIds: ['RES-02'],
    timeline: [
      { time: '10:44 AM', event: 'SOS Reported by Citizen', actor: 'Citizen', status: 'Reported' },
      { time: '10:45 AM', event: 'Verified by Command Center', actor: 'Command', status: 'Verified' },
      { time: '10:46 AM', event: 'AMB-02 (Ambulance) Dispatched', actor: 'Command', status: 'Dispatched' },
    ],
  },
  {
    id: 'INC-104',
    type: 'Accident',
    title: 'Multi-Vehicle Pileup on Solapur Highway',
    description:
      'Delivery truck lost braking control near Magarpatta Flyover ramp, colliding with three passenger cars. Minor fuel leak observed on carriageway.',
    location: 'Hadapsar, Pune',
    lat: 18.5089,
    lng: 73.9259,
    priority: 'High',
    status: 'Reported',
    timestamp: '2026-12-09T10:51:00+05:30',
    imageUrl: null,
    assignedUnitIds: [],
    timeline: [
      { time: '10:51 AM', event: 'SOS Reported by Citizen', actor: 'Citizen', status: 'Reported' },
    ],
  },
  {
    id: 'INC-105',
    type: 'Medical',
    title: 'Commuter Cardiac Emergency at ST Bus Stand',
    description:
      'Elderly passenger experiencing acute chest pain at Platform 4. On-site security cleared a triage area; awaiting paramedic pickup.',
    location: 'Swargate, Pune',
    lat: 18.5018,
    lng: 73.8636,
    priority: 'Moderate',
    status: 'Resolved',
    timestamp: '2026-12-09T09:40:00+05:30',
    imageUrl: null,
    assignedUnitIds: [],
    timeline: [
      { time: '9:40 AM', event: 'SOS Reported by Citizen', actor: 'Citizen', status: 'Reported' },
      { time: '9:42 AM', event: 'Verified by Command Center', actor: 'Command', status: 'Verified' },
      { time: '9:44 AM', event: 'AMB-03 (Ambulance) Dispatched', actor: 'Command', status: 'Dispatched' },
      { time: '10:05 AM', event: 'Incident Marked Resolved', actor: 'Command', status: 'Resolved' },
    ],
  },
];

const INITIAL_RESOURCES = [
  {
    id: 'RES-01',
    unitCode: 'AMB-01',
    type: 'Ambulance',
    stationName: 'Deenanath Mangeshkar EMS Base',
    lat: 18.5029,
    lng: 73.8325,
    status: 'On Scene',
    assignedIncidentId: 'INC-101',
  },
  {
    id: 'RES-02',
    unitCode: 'AMB-02',
    type: 'Ambulance',
    stationName: 'Ruby Hall Trauma Unit',
    lat: 18.5335,
    lng: 73.8772,
    status: 'Dispatched',
    assignedIncidentId: 'INC-103',
  },
  {
    id: 'RES-03',
    unitCode: 'AMB-03',
    type: 'Ambulance',
    stationName: 'Sassoon General Rapid Response',
    lat: 18.5261,
    lng: 73.8712,
    status: 'Available',
    assignedIncidentId: null,
  },
  {
    id: 'RES-04',
    unitCode: 'FT-01',
    type: 'Fire Truck',
    stationName: 'Kothrud Fire Station (PMRDA)',
    lat: 18.5048,
    lng: 73.8126,
    status: 'On Scene',
    assignedIncidentId: 'INC-101',
  },
  {
    id: 'RES-05',
    unitCode: 'FT-02',
    type: 'Fire Truck',
    stationName: 'Kasba Peth Central Fire HQ',
    lat: 18.5204,
    lng: 73.8567,
    status: 'Available',
    assignedIncidentId: null,
  },
  {
    id: 'RES-06',
    unitCode: 'FT-03',
    type: 'Fire Truck',
    stationName: 'Hadapsar Industrial Fire Post',
    lat: 18.5015,
    lng: 73.9384,
    status: 'Available',
    assignedIncidentId: null,
  },
  {
    id: 'RES-07',
    unitCode: 'NDRF-01',
    type: 'Rescue Squad',
    stationName: 'Aundh Flood & Urban Rescue Team',
    lat: 18.558,
    lng: 73.8075,
    status: 'Available',
    assignedIncidentId: null,
  },
  {
    id: 'RES-08',
    unitCode: 'NDRF-02',
    type: 'Rescue Squad',
    stationName: 'Viman Nagar Rapid Extraction Squad',
    lat: 18.5679,
    lng: 73.9143,
    status: 'Available',
    assignedIncidentId: null,
  },
];

const INITIAL_SHELTERS = [
  {
    id: 'SHL-01',
    name: 'Balewadi Sports Complex Relief Hub',
    address: 'Shree Shiv Chhatrapati Sports Complex, Mahalunge-Balewadi, Pune 411045',
    lat: 18.5782,
    lng: 73.7623,
    totalCapacity: 450,
    currentOccupancy: 142,
    facilities: ['Medical', 'Food & Water', 'Power Backup', 'Wheelchair Access'],
    contact: '+91 20 2739 4410',
  },
  {
    id: 'SHL-02',
    name: 'COEP Technological University Auditorium',
    address: 'Wellesley Rd, Shivajinagar, Pune 411005',
    lat: 18.5293,
    lng: 73.8565,
    totalCapacity: 300,
    currentOccupancy: 198,
    facilities: ['Food & Water', 'Power Backup', 'Wheelchair Access'],
    contact: '+91 20 2550 7100',
  },
  {
    id: 'SHL-03',
    name: 'MIT World Peace Community Hall',
    address: 'Paud Rd, Rambaug Colony, Kothrud, Pune 411038',
    lat: 18.5186,
    lng: 73.8147,
    totalCapacity: 250,
    currentOccupancy: 84,
    facilities: ['Medical', 'Food & Water', 'Power Backup'],
    contact: '+91 98220 41102',
  },
  {
    id: 'SHL-04',
    name: 'Magarpatta Cybercity Transit Shelter',
    address: 'Magarpatta City, Hadapsar, Pune 411013',
    lat: 18.5142,
    lng: 73.9278,
    totalCapacity: 350,
    currentOccupancy: 65,
    facilities: ['Medical', 'Food & Water', 'Power Backup', 'Wheelchair Access'],
    contact: '+91 20 2689 3320',
  },
  {
    id: 'SHL-05',
    name: 'Ganesh Kala Krida Manch Safe Zone',
    address: 'Nehru Stadium Complex, Swargate, Pune 411042',
    lat: 18.4995,
    lng: 73.8582,
    totalCapacity: 500,
    currentOccupancy: 275,
    facilities: ['Medical', 'Food & Water', 'Wheelchair Access'],
    contact: '+91 98231 77540',
  },
];

const SIMULATED_CRISIS_TEMPLATES = [
  {
    type: 'Fire',
    title: 'Chemical Warehouse Blaze in Bhosari MIDC',
    description:
      'Solvent drums ignited in Sector 7 industrial shed. Thick toxic plume drifting southeast; perimeter cordoned off by industrial security.',
    location: 'Bhosari MIDC, Pune',
    lat: 18.6298,
    lng: 73.8475,
  },
  {
    type: 'Flood',
    title: 'Mula-Mutha Riverbank Overflow at Sangam Bridge',
    description:
      'Sudden upstream dam discharge raised water levels 4 feet above warning mark. Low-lying riverside settlements require immediate evacuation.',
    location: 'Sangamwadi, Pune',
    lat: 18.5326,
    lng: 73.8647,
  },
  {
    type: 'Accident',
    title: 'Tanker Rollover near Chandni Chowk Flyover',
    description:
      'LPG transport tanker skidded on wet curve blocking westbound Mumbai-Bengaluru highway lanes. Gas valve inspection urgently required.',
    location: 'Chandni Chowk, Bavdhan, Pune',
    lat: 18.5082,
    lng: 73.7785,
  },
  {
    type: 'Medical',
    title: 'Scaffolding Collapse at Metro Station Site',
    description:
      'Temporary steel staging gave way near Yerwada station concourse. Six construction workers reported injured with suspected fractures.',
    location: 'Yerwada, Pune',
    lat: 18.5529,
    lng: 73.8797,
  },
  {
    type: 'Fire',
    title: 'High-Rise Electrical Shaft Fire in Baner',
    description:
      'Smoke detected across floors 6 to 12 of residential tower on Baner Road. Residents assembling on refuge floor awaiting ladder unit.',
    location: 'Baner Road, Pune',
    lat: 18.559,
    lng: 73.7868,
  },
];

const INITIAL_ACTIVITY_LOGS = [
  {
    id: 'LOG-1',
    timestamp: '2026-12-09T10:32:00+05:30',
    level: 'critical',
    message: 'CRITICAL Fire (INC-101) reported at Kothrud, Pune',
  },
  {
    id: 'LOG-2',
    timestamp: '2026-12-09T10:34:00+05:30',
    level: 'success',
    message: 'FT-01 & AMB-01 arrived on scene at Kothrud, Pune',
  },
  {
    id: 'LOG-3',
    timestamp: '2026-12-09T10:44:00+05:30',
    level: 'critical',
    message: 'CRITICAL Medical (INC-103) reported at Koregaon Park, Pune',
  },
  {
    id: 'LOG-4',
    timestamp: '2026-12-09T10:46:00+05:30',
    level: 'dispatch',
    message: 'AMB-02 dispatched to INC-103 — en route to Koregaon Park',
  },
];

function createLogEntry(level, message) {
  return {
    id: `LOG-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    level,
    message,
  };
}

function getInitialData() {
  return {
    incidents: INITIAL_INCIDENTS,
    resources: INITIAL_RESOURCES,
    shelters: INITIAL_SHELTERS,
    activityLogs: INITIAL_ACTIVITY_LOGS,
  };
}

function loadPersistedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = getInitialData();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      Array.isArray(parsed.incidents) &&
      Array.isArray(parsed.resources) &&
      Array.isArray(parsed.shelters)
    ) {
      return {
        ...parsed,
        activityLogs: Array.isArray(parsed.activityLogs)
          ? parsed.activityLogs
          : INITIAL_ACTIVITY_LOGS,
      };
    }
  } catch {
    // Fall back to seed data if storage is unavailable or corrupted
  }
  const seed = getInitialData();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
  } catch {
    // Ignore storage write errors
  }
  return seed;
}

function loadLiteMode() {
  try {
    return localStorage.getItem(LITE_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

function loadMuted() {
  try {
    return localStorage.getItem(MUTED_KEY) === 'true';
  } catch {
    return false;
  }
}

const CrisisContext = createContext(null);

export function CrisisProvider({ children }) {
  const [state, setState] = useState(loadPersistedState);
  const [isLiteMode, setIsLiteModeState] = useState(loadLiteMode);
  const [isMuted, setIsMutedState] = useState(loadMuted);
  const [alertFlash, setAlertFlash] = useState(false);
  const flashTimerRef = useRef(null);

  const triggerAlertFlash = useCallback(() => {
    setAlertFlash(true);
    if (flashTimerRef.current) {
      clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = setTimeout(() => {
      setAlertFlash(false);
      flashTimerRef.current = null;
    }, 1500);
  }, []);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) {
        clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const commitState = useCallback((updater) => {
    setState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, []);

  const setIsLiteMode = useCallback((value) => {
    setIsLiteModeState((prev) => {
      const next = typeof value === 'function' ? value(prev) : Boolean(value);
      try {
        localStorage.setItem(LITE_MODE_KEY, String(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, []);

  const toggleLiteMode = useCallback(() => {
    setIsLiteMode((prev) => !prev);
  }, [setIsLiteMode]);

  const toggleMute = useCallback(() => {
    setIsMutedState((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(MUTED_KEY, String(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, []);

  // Live GPS Unit Movement Simulation (1.0s telemetry tick)
  useEffect(() => {
    const interval = setInterval(() => {
      setState((prev) => {
        const dispatchedUnits = prev.resources.filter(
          (res) => res.status === 'Dispatched' && res.assignedIncidentId,
        );
        if (dispatchedUnits.length === 0) return prev;

        let changed = false;
        const newLogs = [];
        const arrivalEventsByIncident = new Map();

        const nextResources = prev.resources.map((res) => {
          if (res.status !== 'Dispatched' || !res.assignedIncidentId) {
            return res;
          }
          const target = prev.incidents.find(
            (inc) => inc.id === res.assignedIncidentId,
          );
          if (!target) return res;

          const dLat = target.lat - res.lat;
          const dLng = target.lng - res.lng;
          const dist = Math.hypot(dLat, dLng);
          changed = true;

          if (dist <= 0.0005) {
            newLogs.push(
              createLogEntry(
                'success',
                `${res.unitCode} arrived on scene at ${target.location}`,
              ),
            );
            const existingEvents = arrivalEventsByIncident.get(target.id) || [];
            existingEvents.push(
              createTimelineEntry(
                `${res.unitCode} (${res.type}) Arrived On Scene`,
                res.unitCode,
                'On Scene',
              ),
            );
            arrivalEventsByIncident.set(target.id, existingEvents);

            return {
              ...res,
              lat: Number(target.lat.toFixed(4)),
              lng: Number(target.lng.toFixed(4)),
              status: 'On Scene',
            };
          }

          const stepFraction = Math.max(0.14, 0.00045 / dist);
          const clampedStep = Math.min(1, stepFraction);

          return {
            ...res,
            lat: Number((res.lat + dLat * clampedStep).toFixed(5)),
            lng: Number((res.lng + dLng * clampedStep).toFixed(5)),
          };
        });

        if (!changed) return prev;

        const nextIncidents =
          arrivalEventsByIncident.size > 0
            ? prev.incidents.map((inc) => {
                const arrivals = arrivalEventsByIncident.get(inc.id);
                if (!arrivals) return inc;
                return {
                  ...inc,
                  timeline: [...(inc.timeline || []), ...arrivals],
                };
              })
            : prev.incidents;

        const nextState = {
          ...prev,
          incidents: nextIncidents,
          resources: nextResources,
          activityLogs:
            newLogs.length > 0
              ? [...prev.activityLogs, ...newLogs].slice(-40)
              : prev.activityLogs,
        };

        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
        } catch {
          // Ignore storage write errors
        }
        return nextState;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  // Cross-tab synchronization via storage event
  useEffect(() => {
    const handleStorageChange = (event) => {
      if (event.key === STORAGE_KEY) {
        if (event.newValue === null) {
          setState(getInitialData());
          return;
        }
        try {
          const parsed = JSON.parse(event.newValue);
          if (
            parsed &&
            Array.isArray(parsed.incidents) &&
            Array.isArray(parsed.resources) &&
            Array.isArray(parsed.shelters)
          ) {
            setState({
              ...parsed,
              activityLogs: Array.isArray(parsed.activityLogs)
                ? parsed.activityLogs
                : INITIAL_ACTIVITY_LOGS,
            });
          }
        } catch {
          // Ignore malformed cross-tab payloads
        }
      } else if (event.key === LITE_MODE_KEY) {
        setIsLiteModeState(event.newValue === 'true');
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const addIncident = useCallback(
    (incidentInput) => {
      let createdId = incidentInput?.id;
      commitState((prev) => {
        const numericIds = prev.incidents
          .map((inc) => Number.parseInt(inc.id.replace(/\D/g, ''), 10))
          .filter((n) => !Number.isNaN(n));
        const nextNum = numericIds.length > 0 ? Math.max(...numericIds) + 1 : 101;
        const id = createdId || `INC-${nextNum}`;
        createdId = id;

        const priority = incidentInput.priority || 'High';
        const type = incidentInput.type || 'Medical';
        const location = incidentInput.location || 'Pune City';

        const initialStatus = incidentInput.status || 'Reported';

        const newIncident = {
          id,
          type,
          title: incidentInput.title || 'Reported Emergency Incident',
          description: incidentInput.description || '',
          location,
          lat: typeof incidentInput.lat === 'number' ? incidentInput.lat : 18.5204,
          lng: typeof incidentInput.lng === 'number' ? incidentInput.lng : 73.8567,
          priority,
          status: initialStatus,
          timestamp: incidentInput.timestamp || new Date().toISOString(),
          imageUrl: incidentInput.imageUrl ?? null,
          assignedUnitIds: Array.isArray(incidentInput.assignedUnitIds)
            ? incidentInput.assignedUnitIds
            : [],
          timeline: Array.isArray(incidentInput.timeline)
            ? incidentInput.timeline
            : [createTimelineEntry('SOS Reported by Citizen', 'Citizen', initialStatus)],
        };

        const logEntry = createLogEntry(
          priority === 'Critical' ? 'critical' : 'info',
          `${priority.toUpperCase()} ${type} (${id}) reported at ${location}`,
        );

        return {
          ...prev,
          incidents: [newIncident, ...prev.incidents],
          activityLogs: [...prev.activityLogs, logEntry].slice(-40),
        };
      });

      if ((incidentInput.priority || 'High') === 'Critical') {
        playAlertChime('critical', isMuted);
        triggerAlertFlash();
      }
      return createdId;
    },
    [commitState, isMuted, triggerAlertFlash],
  );

  const updateIncidentStatus = useCallback(
    (incidentId, status) => {
      commitState((prev) => {
        const isResolved = status === 'Resolved';
        const timelineLabel =
          status === 'Verified'
            ? 'Verified by Command Center'
            : status === 'Resolved'
              ? 'Incident Marked Resolved'
              : `Status Updated to ${status}`;
        const nextIncidents = prev.incidents.map((inc) => {
          if (inc.id !== incidentId) return inc;
          return {
            ...inc,
            status,
            assignedUnitIds: isResolved ? [] : inc.assignedUnitIds,
            timeline: [
              ...(inc.timeline || []),
              createTimelineEntry(timelineLabel, 'Command', status),
            ],
          };
        });

        const nextResources = isResolved
          ? prev.resources.map((res) =>
              res.assignedIncidentId === incidentId
                ? { ...res, status: 'Available', assignedIncidentId: null }
                : res,
            )
          : prev.resources;

        const logEntry = createLogEntry(
          isResolved ? 'success' : 'info',
          `${incidentId} marked ${status}${isResolved ? ' — assigned units released' : ''}`,
        );

        return {
          ...prev,
          incidents: nextIncidents,
          resources: nextResources,
          activityLogs: [...prev.activityLogs, logEntry].slice(-40),
        };
      });
    },
    [commitState],
  );

  const updateIncidentPriority = useCallback(
    (incidentId, priority) => {
      commitState((prev) => ({
        ...prev,
        incidents: prev.incidents.map((inc) =>
          inc.id === incidentId
            ? {
                ...inc,
                priority,
                timeline: [
                  ...(inc.timeline || []),
                  createTimelineEntry(
                    `Priority Updated to ${priority}`,
                    'Command',
                    inc.status,
                  ),
                ],
              }
            : inc,
        ),
      }));
    },
    [commitState],
  );

  const assignResourceToIncident = useCallback(
    (resourceId, incidentId) => {
      commitState((prev) => {
        const targetIncident = prev.incidents.find((inc) => inc.id === incidentId);
        const targetResource = prev.resources.find((res) => res.id === resourceId);
        if (!targetIncident || !targetResource) return prev;

        const previousIncidentId = targetResource.assignedIncidentId;

        const nextResources = prev.resources.map((res) =>
          res.id === resourceId
            ? { ...res, status: 'Dispatched', assignedIncidentId: incidentId }
            : res,
        );

        const nextIncidents = prev.incidents.map((inc) => {
          if (inc.id === incidentId) {
            const hasUnit = inc.assignedUnitIds.includes(resourceId);
            const nextStatus =
              inc.status === 'Reported' || inc.status === 'Verified'
                ? 'Dispatched'
                : inc.status;
            return {
              ...inc,
              status: nextStatus,
              assignedUnitIds: hasUnit
                ? inc.assignedUnitIds
                : [...inc.assignedUnitIds, resourceId],
              timeline: [
                ...(inc.timeline || []),
                createTimelineEntry(
                  `${targetResource.unitCode} (${targetResource.type}) Dispatched`,
                  'Command',
                  'Dispatched',
                ),
              ],
            };
          }
          if (previousIncidentId && inc.id === previousIncidentId) {
            return {
              ...inc,
              assignedUnitIds: inc.assignedUnitIds.filter((id) => id !== resourceId),
            };
          }
          return inc;
        });

        const logEntry = createLogEntry(
          'dispatch',
          `${targetResource.unitCode} dispatched to ${incidentId} (${targetIncident.location})`,
        );

        return {
          ...prev,
          incidents: nextIncidents,
          resources: nextResources,
          activityLogs: [...prev.activityLogs, logEntry].slice(-40),
        };
      });
      playAlertChime('dispatch', isMuted);
    },
    [commitState, isMuted],
  );

  const updateResourceStatus = useCallback(
    (resourceId, status) => {
      commitState((prev) => {
        const isAvailable = status === 'Available';
        const nextResources = prev.resources.map((res) =>
          res.id === resourceId
            ? {
                ...res,
                status,
                assignedIncidentId: isAvailable ? null : res.assignedIncidentId,
              }
            : res,
        );

        const targetUnit = prev.resources.find((r) => r.id === resourceId);
        const nextIncidents = prev.incidents.map((inc) => {
          const isAssigned = inc.assignedUnitIds.includes(resourceId);
          if (!isAssigned) return inc;
          const updatedUnits = isAvailable
            ? inc.assignedUnitIds.filter((id) => id !== resourceId)
            : inc.assignedUnitIds;
          const unitLabel = targetUnit ? `${targetUnit.unitCode} (${targetUnit.type})` : resourceId;
          const timelineEvent =
            status === 'On Scene'
              ? `${unitLabel} Arrived On Scene`
              : `${unitLabel} Released to Available`;
          return {
            ...inc,
            assignedUnitIds: updatedUnits,
            timeline: [
              ...(inc.timeline || []),
              createTimelineEntry(timelineEvent, targetUnit?.unitCode || 'Unit', status),
            ],
          };
        });

        const logEntry = targetUnit
          ? createLogEntry(
              status === 'On Scene' ? 'success' : 'info',
              `${targetUnit.unitCode} status updated to ${status}`,
            )
          : null;

        return {
          ...prev,
          incidents: nextIncidents,
          resources: nextResources,
          activityLogs: logEntry
            ? [...prev.activityLogs, logEntry].slice(-40)
            : prev.activityLogs,
        };
      });
    },
    [commitState],
  );

  const updateShelterOccupancy = useCallback(
    (shelterId, occupancy) => {
      commitState((prev) => ({
        ...prev,
        shelters: prev.shelters.map((shelter) => {
          if (shelter.id !== shelterId) return shelter;
          const clamped = Math.max(0, Math.min(shelter.totalCapacity, Number(occupancy) || 0));
          return {
            ...shelter,
            currentOccupancy: clamped,
          };
        }),
      }));
    },
    [commitState],
  );

  const simulateNewCrisis = useCallback(() => {
    const template =
      SIMULATED_CRISIS_TEMPLATES[
        Math.floor(Math.random() * SIMULATED_CRISIS_TEMPLATES.length)
      ];
    const latOffset = (Math.random() - 0.5) * 0.008;
    const lngOffset = (Math.random() - 0.5) * 0.008;

    return addIncident({
      ...template,
      lat: Number((template.lat + latOffset).toFixed(4)),
      lng: Number((template.lng + lngOffset).toFixed(4)),
      priority: 'Critical',
      status: 'Reported',
      timestamp: new Date().toISOString(),
      imageUrl: null,
    });
  }, [addIncident]);

  const resetDemoData = useCallback(() => {
    const seed = getInitialData();
    commitState(seed);
  }, [commitState]);

  const reallocateUnit = useCallback(
    (unitId, targetIncidentId) => {
      commitState((prev) => {
        const unit = prev.resources.find((r) => r.id === unitId);
        const targetIncident = prev.incidents.find((inc) => inc.id === targetIncidentId);
        if (!unit || !targetIncident) return prev;

        const oldIncidentId = unit.assignedIncidentId;
        if (oldIncidentId === targetIncidentId) return prev;

        const nextResources = prev.resources.map((r) =>
          r.id === unitId
            ? { ...r, status: 'Dispatched', assignedIncidentId: targetIncidentId }
            : r,
        );

        const nextIncidents = prev.incidents.map((inc) => {
          // Remove from previous incident (and any other incident to guarantee zero double-assignment)
          if (inc.id !== targetIncidentId && inc.assignedUnitIds.includes(unitId)) {
            const remaining = inc.assignedUnitIds.filter((id) => id !== unitId);
            const stripped = remaining.length === 0 && inc.status !== 'Resolved';
            return {
              ...inc,
              assignedUnitIds: remaining,
              status: stripped ? 'Verified' : inc.status,
              resourceStripped: stripped ? true : inc.resourceStripped,
              timeline: [
                ...(inc.timeline || []),
                createTimelineEntry(
                  `⚠️ Resource Reallocated — Unit ${unitId} diverted to higher-priority incident ${targetIncidentId}`,
                  'Command',
                  stripped ? 'Verified' : inc.status,
                ),
              ],
            };
          }

          if (inc.id === targetIncidentId) {
            const nextUnits = inc.assignedUnitIds.includes(unitId)
              ? inc.assignedUnitIds
              : [...inc.assignedUnitIds, unitId];
            return {
              ...inc,
              assignedUnitIds: nextUnits,
              status: 'Dispatched',
              resourceStripped: false,
              timeline: [
                ...(inc.timeline || []),
                createTimelineEntry(
                  `🚨 Emergency Reallocation — ${unitId} diverted from ${oldIncidentId || 'Standby'}`,
                  'Command',
                  'Dispatched',
                ),
              ],
            };
          }

          return inc;
        });

        const nextLogs = [
          ...prev.activityLogs,
          createLogEntry(
            'WARN',
            `REALLOCATED: ${unit.name} (${unitId}) diverted from ${oldIncidentId || 'Standby'} to ${targetIncidentId}`,
          ),
        ];

        return {
          ...prev,
          resources: nextResources,
          incidents: nextIncidents,
          activityLogs: nextLogs,
        };
      });
    },
    [commitState],
  );

  const simulateShortageCrisis = useCallback(() => {
    commitState((prev) => {
      const lowerIncidents = prev.incidents.filter(
        (inc) => inc.status !== 'Resolved' && inc.priority !== 'Critical',
      );
      const fallbackIncident = lowerIncidents[0] || prev.incidents.find((inc) => inc.status !== 'Resolved');

      let nextResources = [...prev.resources];
      let nextIncidents = [...prev.incidents];

      if (fallbackIncident) {
        const availableFireTrucks = nextResources.filter(
          (r) => r.type === 'Fire Truck' && r.status === 'Available',
        );
        const truckIds = availableFireTrucks.map((t) => t.id);

        if (truckIds.length > 0) {
          nextResources = nextResources.map((r) =>
            truckIds.includes(r.id)
              ? { ...r, status: 'Dispatched', assignedIncidentId: fallbackIncident.id }
              : r,
          );
          nextIncidents = nextIncidents.map((inc) =>
            inc.id === fallbackIncident.id
              ? {
                  ...inc,
                  status: 'Dispatched',
                  assignedUnitIds: Array.from(new Set([...inc.assignedUnitIds, ...truckIds])),
                }
              : inc,
          );
        }
      }

      const numericIds = nextIncidents
        .map((inc) => Number.parseInt(inc.id.replace(/\D/g, ''), 10))
        .filter((n) => !Number.isNaN(n));
      const nextNum = numericIds.length > 0 ? Math.max(...numericIds) + 1 : 109;
      const newId = `INC-${nextNum}`;

      const criticalFire = {
        id: newId,
        type: 'Fire',
        title: 'Major Industrial Chemical Fire — Koregaon Park',
        description:
          'High-intensity warehouse fire with zero available Fire Trucks. Immediate emergency reallocation from lower-priority incident required.',
        location: 'Koregaon Park, Pune',
        lat: 18.5362,
        lng: 73.894,
        priority: 'Critical',
        status: 'Reported',
        timestamp: new Date().toISOString(),
        assignedUnitIds: [],
        resourceStripped: false,
        imageUrl: null,
        timeline: [
          createTimelineEntry('Critical Fire SOS Logged (Shortage Drill)', 'System', 'Reported'),
        ],
      };

      return {
        ...prev,
        resources: nextResources,
        incidents: [criticalFire, ...nextIncidents],
        activityLogs: [
          ...prev.activityLogs,
          createLogEntry(
            'CRITICAL',
            `SHORTAGE CRISIS: All Fire Trucks deployed; ${newId} (Critical Fire) has 0 units assigned!`,
          ),
        ],
      };
    });
    triggerAlertFlash();
  }, [commitState, triggerAlertFlash]);

  const activeIncidentsCount = state.incidents.filter(
    (inc) => inc.status !== 'Resolved',
  ).length;

  const value = {
    incidents: state.incidents,
    resources: state.resources,
    shelters: state.shelters,
    activityLogs: state.activityLogs,
    activeIncidentsCount,
    isLiteMode,
    isMuted,
    alertFlash,
    setIsLiteMode,
    toggleLiteMode,
    toggleMute,
    addIncident,
    updateIncidentStatus,
    updateIncidentPriority,
    assignResourceToIncident,
    reallocateUnit,
    updateResourceStatus,
    updateShelterOccupancy,
    simulateNewCrisis,
    simulateShortageCrisis,
    resetDemoData,
  };

  return <CrisisContext.Provider value={value}>{children}</CrisisContext.Provider>;
}

export function useCrisis() {
  const context = useContext(CrisisContext);
  if (!context) {
    throw new Error('useCrisis must be used within a CrisisProvider');
  }
  return context;
}

export { CrisisContext };
