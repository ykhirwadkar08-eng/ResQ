import { createContext, useCallback, useContext, useEffect, useState } from 'react';

const STORAGE_KEY = 'aegis_response_state_v1';
const LITE_MODE_KEY = 'aegis_response_lite_mode_v1';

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

function getInitialData() {
  return {
    incidents: INITIAL_INCIDENTS,
    resources: INITIAL_RESOURCES,
    shelters: INITIAL_SHELTERS,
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
      return parsed;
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

const CrisisContext = createContext(null);

export function CrisisProvider({ children }) {
  const [state, setState] = useState(loadPersistedState);
  const [isLiteMode, setIsLiteModeState] = useState(loadLiteMode);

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
            setState(parsed);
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

        const newIncident = {
          id,
          type: incidentInput.type || 'Medical',
          title: incidentInput.title || 'Reported Emergency Incident',
          description: incidentInput.description || '',
          location: incidentInput.location || 'Pune City',
          lat: typeof incidentInput.lat === 'number' ? incidentInput.lat : 18.5204,
          lng: typeof incidentInput.lng === 'number' ? incidentInput.lng : 73.8567,
          priority: incidentInput.priority || 'High',
          status: incidentInput.status || 'Reported',
          timestamp: incidentInput.timestamp || new Date().toISOString(),
          imageUrl: incidentInput.imageUrl ?? null,
          assignedUnitIds: Array.isArray(incidentInput.assignedUnitIds)
            ? incidentInput.assignedUnitIds
            : [],
        };

        return {
          ...prev,
          incidents: [newIncident, ...prev.incidents],
        };
      });
      return createdId;
    },
    [commitState],
  );

  const updateIncidentStatus = useCallback(
    (incidentId, status) => {
      commitState((prev) => {
        const isResolved = status === 'Resolved';
        const nextIncidents = prev.incidents.map((inc) => {
          if (inc.id !== incidentId) return inc;
          return {
            ...inc,
            status,
            assignedUnitIds: isResolved ? [] : inc.assignedUnitIds,
          };
        });

        const nextResources = isResolved
          ? prev.resources.map((res) =>
              res.assignedIncidentId === incidentId
                ? { ...res, status: 'Available', assignedIncidentId: null }
                : res,
            )
          : prev.resources;

        return {
          ...prev,
          incidents: nextIncidents,
          resources: nextResources,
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
          inc.id === incidentId ? { ...inc, priority } : inc,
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
            return {
              ...inc,
              status:
                inc.status === 'Reported' || inc.status === 'Verified'
                  ? 'Dispatched'
                  : inc.status,
              assignedUnitIds: hasUnit
                ? inc.assignedUnitIds
                : [...inc.assignedUnitIds, resourceId],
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

        return {
          ...prev,
          incidents: nextIncidents,
          resources: nextResources,
        };
      });
    },
    [commitState],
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

        const nextIncidents = isAvailable
          ? prev.incidents.map((inc) =>
              inc.assignedUnitIds.includes(resourceId)
                ? {
                    ...inc,
                    assignedUnitIds: inc.assignedUnitIds.filter((id) => id !== resourceId),
                  }
                : inc,
            )
          : prev.incidents;

        return {
          ...prev,
          incidents: nextIncidents,
          resources: nextResources,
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

  const activeIncidentsCount = state.incidents.filter(
    (inc) => inc.status !== 'Resolved',
  ).length;

  const value = {
    incidents: state.incidents,
    resources: state.resources,
    shelters: state.shelters,
    activeIncidentsCount,
    isLiteMode,
    setIsLiteMode,
    toggleLiteMode,
    addIncident,
    updateIncidentStatus,
    updateIncidentPriority,
    assignResourceToIncident,
    updateResourceStatus,
    updateShelterOccupancy,
    simulateNewCrisis,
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
