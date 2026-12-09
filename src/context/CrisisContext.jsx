import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { apiRequest, isOfflineFallbackError, subscribeRealtimeStream } from '../lib/apiClient';
import { useAuth } from './AuthContext';

const LITE_MODE_KEY = 'resq_lite_mode_v1';
const OFFLINE_STATE_KEY = 'resq_offline_state_v1';
const CrisisContext = createContext(null);

const DEFAULT_OFFLINE_DATA = {
  incidents: [
    {
      id: 'INC-101',
      category: 'Fire',
      title: 'MSEDCL Transformer Fire & Smoke Near Karve Road',
      description: 'High-voltage transformer sparked and ignited adjacent cables.',
      status: 'DISPATCHED',
      priority: 'Critical',
      finalPriority: 'Critical',
      citizenSeverity: 'Critical',
      location: 'Kothrud, Pune',
      lat: 18.5074,
      lng: 73.8077,
      injuriesCount: 2,
      affectedCount: 15,
      trappedCount: 0,
      createdAt: new Date(Date.now() - 18 * 60000).toISOString(),
    },
    {
      id: 'INC-102',
      category: 'Flood',
      title: 'Stormwater Underpass Flooding at Swargate',
      description: 'Heavy waterlogging blocking arterial transit lanes.',
      status: 'VERIFIED',
      priority: 'High',
      finalPriority: 'High',
      citizenSeverity: 'High',
      location: 'Swargate, Pune',
      lat: 18.5018,
      lng: 73.8636,
      injuriesCount: 0,
      affectedCount: 24,
      trappedCount: 2,
      createdAt: new Date(Date.now() - 11 * 60000).toISOString(),
    },
    {
      id: 'INC-103',
      category: 'Medical',
      title: 'Acute Cardiac Emergency Near Koregaon Park',
      description: 'Unresponsive commuter near transit stop; ALS ambulance requested.',
      status: 'PENDING_VERIFICATION',
      priority: 'Critical',
      finalPriority: 'Critical',
      citizenSeverity: 'Critical',
      location: 'Koregaon Park, Pune',
      lat: 18.5362,
      lng: 73.894,
      injuriesCount: 1,
      affectedCount: 1,
      trappedCount: 0,
      createdAt: new Date(Date.now() - 4 * 60000).toISOString(),
    },
  ],
  resources: [
    { id: 'RES-1', name: 'FT-01 Fire Tender', category: 'Fire and Rescue', type: 'Fire engines', status: 'DISPATCHED', assignedIncidentId: 'INC-101', location: 'Kothrud', lat: 18.511, lng: 73.812 },
    { id: 'RES-2', name: 'AMB-01 ALS Ambulance', category: 'Medical Resources', type: 'Advanced life support ambulances', status: 'AVAILABLE', assignedIncidentId: null, location: 'Shivajinagar', lat: 18.5308, lng: 73.8475 },
    { id: 'RES-3', name: 'RESQ-04 Flood Unit', category: 'Disaster Response', type: 'Flood rescue boats', status: 'AVAILABLE', assignedIncidentId: null, location: 'Swargate', lat: 18.503, lng: 73.861 },
    { id: 'RES-4', name: 'AMB-02 Trauma Unit', category: 'Medical Resources', type: 'Ambulances', status: 'AVAILABLE', assignedIncidentId: null, location: 'Bund Garden', lat: 18.535, lng: 73.882 },
  ],
  resourceMetrics: { total: 4, available: 3, dispatched: 1 },
  resourceRequirements: [],
  shortageWarnings: [],
  globalThreat: { level: 'ELEVATED', score: 68 },
  reallocationHistory: [],
  responseTeams: [
    { id: 'TEAM-1', name: 'Alpha Fire & Rescue', status: 'ACTIVE', membersCount: 8, baseLocation: 'Kothrud' },
    { id: 'TEAM-2', name: 'Bravo Medical ALS', status: 'STANDBY', membersCount: 6, baseLocation: 'Shivajinagar' },
  ],
  volunteers: [
    { id: 'VOL-1', name: 'Aarav Kulkarni', skill: 'First Aid', status: 'AVAILABLE', location: 'Kothrud' },
  ],
  shelters: [
    { id: 'SH-1', name: 'MIT WPU Emergency Shelter', location: 'Kothrud, Pune', lat: 18.5177, lng: 73.8151, totalCapacity: 350, currentOccupancy: 140, status: 'OPEN', facilities: ['Medical Aid', 'Drinking Water', 'Power Backup'], contact: '+91 20 2543 1795' },
    { id: 'SH-2', name: 'COEP Technological Relief Hall', location: 'Shivajinagar, Pune', lat: 18.5293, lng: 73.8565, totalCapacity: 400, currentOccupancy: 185, status: 'OPEN', facilities: ['Food', 'Medical Aid', 'Wi-Fi'], contact: '+91 20 2550 7000' },
    { id: 'SH-3', name: 'Magarpatta Cybercity Transit Shelter', location: 'Hadapsar, Pune', lat: 18.5158, lng: 73.9272, totalCapacity: 500, currentOccupancy: 210, status: 'OPEN', facilities: ['Food', 'Drinking Water', 'Charging'], contact: '+91 20 2689 1000' },
  ],
  alerts: [
    { id: 'ALT-1', level: 'CRITICAL', title: 'Kothrud Electrical Fire Advisory', message: 'Avoid Karve Road transformer corridor; emergency units on site.', createdAt: new Date().toISOString() },
  ],
  hazardZones: [],
  metrics: { totalIncidents: 3, activeIncidents: 3, awaitingVerification: 1, dispatchedUnits: 1 },
  activityLogs: [],
  myReports: [],
};

function loadOfflineState() {
  try {
    const raw = localStorage.getItem(OFFLINE_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_OFFLINE_DATA, ...parsed };
    }
  } catch {
    // ignore parse errors
  }
  return DEFAULT_OFFLINE_DATA;
}

function saveOfflineState(nextState) {
  try {
    localStorage.setItem(OFFLINE_STATE_KEY, JSON.stringify(nextState));
  } catch {
    // ignore storage quota errors
  }
}

function loadLiteMode() {
  try {
    return localStorage.getItem(LITE_MODE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function CrisisProvider({ children }) {
  const { isAdmin, user } = useAuth();
  const [data, setData] = useState({
    incidents: [],
    resources: [],
    resourceMetrics: null,
    resourceRequirements: [],
    shortageWarnings: [],
    globalThreat: null,
    reallocationHistory: [],
    responseTeams: [],
    volunteers: [],
    shelters: [],
    alerts: [],
    hazardZones: [],
    metrics: null,
    activityLogs: [],
    simulationState: {
      paused: false,
      demoModeLabel: 'SIMULATED MOVEMENT — DEMO MODE',
      dispatches: [],
    },
  });
  const [myReports, setMyReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isLiteMode, setIsLiteMode] = useState(loadLiteMode);

  const toggleLiteMode = useCallback(() => {
    setIsLiteMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(LITE_MODE_KEY, String(next));
      } catch {
        // ignore storage write errors
      }
      return next;
    });
  }, []);

  const refreshData = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const endpoint = isAdmin ? '/api/admin/bootstrap' : '/api/bootstrap';
        const [boot, mine] = await Promise.all([
          apiRequest(endpoint),
          apiRequest('/api/my-reports').catch(() => ({ incidents: [] })),
        ]);
        setData({
          incidents: boot.incidents || [],
          resources: boot.resources || [],
          resourceMetrics: boot.resourceMetrics || null,
          resourceRequirements: boot.resourceRequirements || [],
          shortageWarnings: boot.shortageWarnings || [],
          globalThreat: boot.globalThreat || null,
          reallocationHistory: boot.reallocationHistory || [],
          responseTeams: boot.responseTeams || [],
          volunteers: boot.volunteers || [],
          shelters: boot.shelters || [],
          alerts: boot.alerts || [],
          hazardZones: boot.hazardZones || [],
          metrics: boot.metrics || null,
          activityLogs: boot.activityLogs || [],
          simulationState: boot.simulationState || {
            paused: false,
            demoModeLabel: 'SIMULATED MOVEMENT — DEMO MODE',
            dispatches: [],
          },
        });
        setMyReports(mine.incidents || []);
        setError('');
      } catch (err) {
        if (isOfflineFallbackError(err)) {
          const offline = loadOfflineState();
          setData({
            incidents: offline.incidents || [],
            resources: offline.resources || [],
            resourceMetrics: offline.resourceMetrics || null,
            resourceRequirements: offline.resourceRequirements || [],
            shortageWarnings: offline.shortageWarnings || [],
            globalThreat: offline.globalThreat || null,
            reallocationHistory: offline.reallocationHistory || [],
            responseTeams: offline.responseTeams || [],
            volunteers: offline.volunteers || [],
            shelters: offline.shelters || [],
            alerts: offline.alerts || [],
            hazardZones: offline.hazardZones || [],
            metrics: offline.metrics || null,
            activityLogs: offline.activityLogs || [],
          });
          setMyReports(offline.myReports || []);
          setError('');
        } else {
          setError(err.message || 'Unable to load emergency platform data.');
        }
      } finally {
        setLoading(false);
      }
    },
    [isAdmin],
  );

  useEffect(() => {
    refreshData();
  }, [refreshData, user?.id]);

  // Real-time SSE sync across both Citizen Portal and Admin Command Centre
  useEffect(() => {
    const unsubscribe = subscribeRealtimeStream(async (evtName, eventMsg) => {
      if (evtName === 'simulation:tick') {
        const simPayload = eventMsg?.payload;
        if (isAdmin && simPayload && Array.isArray(simPayload.dispatches)) {
          setData((prev) => ({
            ...prev,
            simulationState: simPayload,
          }));
        } else {
          try {
            const mineSim = await apiRequest('/api/my-dispatches');
            setData((prev) => ({
              ...prev,
              simulationState: mineSim,
            }));
          } catch {
            // ignore transient poll errors
          }
        }
        return;
      }
      refreshData({ silent: true });
    });
    return unsubscribe;
  }, [refreshData, isAdmin]);

  // Citizen Actions
  const submitIncident = useCallback(
    async (payload) => {
      try {
        const result = await apiRequest('/api/incidents', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        await refreshData({ silent: true });
        return result;
      } catch (err) {
        if (!isOfflineFallbackError(err)) throw err;
        const newIncident = {
          id: `INC-${Math.floor(200 + Math.random() * 799)}`,
          category: payload.category || 'Other',
          title: payload.title || 'Emergency SOS Report',
          description: payload.description || '',
          status: 'PENDING_VERIFICATION',
          priority: payload.citizenSeverity || 'High',
          finalPriority: payload.citizenSeverity || 'High',
          citizenSeverity: payload.citizenSeverity || 'High',
          injuriesCount: Number(payload.injuriesCount) || 0,
          affectedCount: Number(payload.affectedCount) || 0,
          trappedCount: Number(payload.trappedCount) || 0,
          nearbyInfrastructure: payload.nearbyInfrastructure || '',
          location: payload.location || 'Pune, India',
          lat: Number(payload.lat) || 18.5204,
          lng: Number(payload.lng) || 73.8567,
          photoUrl: payload.photoUrl || null,
          createdAt: new Date().toISOString(),
        };
        setData((prev) => {
          const nextIncidents = [newIncident, ...(prev.incidents || [])];
          const nextData = { ...prev, incidents: nextIncidents };
          saveOfflineState({ ...nextData, myReports: [newIncident, ...myReports] });
          return nextData;
        });
        setMyReports((prev) => [newIncident, ...prev]);
        setError('');
        return { incident: newIncident, offline: true };
      }
    },
    [refreshData, myReports],
  );

  const fetchSuitableShelters = useCallback(
    async ({ lat, lng, facility }) => {
      try {
        const params = new URLSearchParams();
        if (typeof lat === 'number') params.set('lat', String(lat));
        if (typeof lng === 'number') params.set('lng', String(lng));
        if (facility) params.set('facility', facility);
        const res = await apiRequest(`/api/shelters/suitable?${params.toString()}`);
        return res.shelters || [];
      } catch (err) {
        if (!isOfflineFallbackError(err)) throw err;
        const list = data.shelters || [];
        return facility
          ? list.filter((s) => (s.facilities || []).some((f) => f.toLowerCase().includes(facility.toLowerCase())))
          : list;
      }
    },
    [data.shelters],
  );

  // Admin Actions
  const adminUpdateIncident = useCallback(
    async (incidentId, updates) => {
      try {
        const res = await apiRequest(`/api/admin/incidents/${incidentId}`, {
          method: 'PATCH',
          body: JSON.stringify(updates),
        });
        await refreshData({ silent: true });
        return res.incident;
      } catch (err) {
        if (!isOfflineFallbackError(err)) throw err;
        let updated = null;
        setData((prev) => {
          const nextIncidents = (prev.incidents || []).map((inc) => {
            if (inc.id !== incidentId) return inc;
            updated = { ...inc, ...updates };
            return updated;
          });
          const nextData = { ...prev, incidents: nextIncidents };
          saveOfflineState({ ...nextData, myReports });
          return nextData;
        });
        setMyReports((prev) => prev.map((inc) => (inc.id === incidentId ? { ...inc, ...updates } : inc)));
        return updated;
      }
    },
    [refreshData, myReports],
  );

  const adminReassessIncident = useCallback(
    async (incidentId, payload = {}) => {
      try {
        const res = await apiRequest(`/api/admin/incidents/${incidentId}/reassess`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        await refreshData({ silent: true });
        return res;
      } catch (err) {
        if (!isOfflineFallbackError(err)) throw err;
        return { ok: true, offline: true };
      }
    },
    [refreshData],
  );

  const adminDispatch = useCallback(
    async (payload) => {
      try {
        const res = await apiRequest('/api/admin/dispatch', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        await refreshData({ silent: true });
        return res;
      } catch (err) {
        if (!isOfflineFallbackError(err)) throw err;
        setData((prev) => {
          const nextResources = (prev.resources || []).map((r) =>
            r.id === payload.resourceId
              ? { ...r, status: 'DISPATCHED', assignedIncidentId: payload.incidentId }
              : r,
          );
          const nextIncidents = (prev.incidents || []).map((inc) =>
            inc.id === payload.incidentId ? { ...inc, status: 'DISPATCHED' } : inc,
          );
          const nextData = { ...prev, resources: nextResources, incidents: nextIncidents };
          saveOfflineState({ ...nextData, myReports });
          return nextData;
        });
        return { ok: true, offline: true };
      }
    },
    [refreshData, myReports],
  );

  const adminUpdateAssignment = useCallback(
    async (assignmentId, status) => {
      await apiRequest(`/api/admin/assignments/${assignmentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await refreshData({ silent: true });
    },
    [refreshData],
  );

  const adminCreateResource = useCallback(
    async (payload) => {
      const res = await apiRequest('/api/admin/resources', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await refreshData({ silent: true });
      return res;
    },
    [refreshData],
  );

  const adminUpdateResource = useCallback(
    async (resourceId, payload) => {
      const res = await apiRequest(`/api/admin/resources/${resourceId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      await refreshData({ silent: true });
      return res;
    },
    [refreshData],
  );

  const adminDeleteResource = useCallback(
    async (resourceId) => {
      await apiRequest(`/api/admin/resources/${resourceId}`, {
        method: 'DELETE',
      });
      await refreshData({ silent: true });
    },
    [refreshData],
  );

  const adminGetResourceHistory = useCallback(async (resourceId) => {
    return apiRequest(`/api/admin/resources/${resourceId}/history`);
  }, []);

  const adminReserveResource = useCallback(
    async (resourceId, payload) => {
      const res = await apiRequest(`/api/admin/resources/${resourceId}/reserve`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await refreshData({ silent: true });
      return res;
    },
    [refreshData],
  );

  const adminSetResourceRequirement = useCallback(
    async (incidentId, payload) => {
      const res = await apiRequest(`/api/admin/resource-requirements/${incidentId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      await refreshData({ silent: true });
      return res;
    },
    [refreshData],
  );

  const adminGetReallocationCandidates = useCallback(async (targetIncidentId, category) => {
    const params = new URLSearchParams({ targetIncidentId, category });
    return apiRequest(`/api/admin/resources/reallocation-candidates?${params.toString()}`);
  }, []);

  const adminReallocateResource = useCallback(
    async (payload) => {
      const res = await apiRequest('/api/admin/resources/reallocate', {
        method: 'POST',
        body: JSON.stringify({ ...payload, confirmed: true }),
      });
      await refreshData({ silent: true });
      return res;
    },
    [refreshData],
  );

  const adminInitSimulation = useCallback(async () => {
    const res = await apiRequest('/api/admin/simulation/init', { method: 'POST' });
    await refreshData({ silent: true });
    return res;
  }, [refreshData]);

  const adminSimulateCriticalIncident = useCallback(async () => {
    const res = await apiRequest('/api/admin/simulation/critical-incident', { method: 'POST' });
    await refreshData({ silent: true });
    return res;
  }, [refreshData]);

  const adminResetSimulation = useCallback(async () => {
    const res = await apiRequest('/api/admin/simulation/reset', { method: 'POST' });
    await refreshData({ silent: true });
    return res;
  }, [refreshData]);

  const adminCreateShelter = useCallback(
    async (payload) => {
      await apiRequest('/api/admin/shelters', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await refreshData({ silent: true });
    },
    [refreshData],
  );

  const adminUpdateShelter = useCallback(
    async (shelterId, payload) => {
      await apiRequest(`/api/admin/shelters/${shelterId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      await refreshData({ silent: true });
    },
    [refreshData],
  );

  const adminCreateTeam = useCallback(
    async (payload) => {
      await apiRequest('/api/admin/teams', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await refreshData({ silent: true });
    },
    [refreshData],
  );

  const adminUpdateTeam = useCallback(
    async (teamId, payload) => {
      await apiRequest(`/api/admin/teams/${teamId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      await refreshData({ silent: true });
    },
    [refreshData],
  );

  const adminCreateVolunteer = useCallback(
    async (payload) => {
      await apiRequest('/api/admin/volunteers', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await refreshData({ silent: true });
    },
    [refreshData],
  );

  const adminUpdateVolunteer = useCallback(
    async (volunteerId, payload) => {
      await apiRequest(`/api/admin/volunteers/${volunteerId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      await refreshData({ silent: true });
    },
    [refreshData],
  );

  const adminSendBroadcast = useCallback(
    async (payload) => {
      const res = await apiRequest('/api/admin/alerts', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await refreshData({ silent: true });
      return res;
    },
    [refreshData],
  );

  const adminTriggerDemoIncident = useCallback(
    async (category) => {
      const res = await apiRequest('/api/admin/simulation/demo-incident', {
        method: 'POST',
        body: JSON.stringify({ category }),
      });
      await refreshData({ silent: true });
      return res;
    },
    [refreshData],
  );

  const adminPauseSimulation = useCallback(async () => {
    const res = await apiRequest('/api/admin/simulation/pause', { method: 'POST' });
    setData((prev) => ({ ...prev, simulationState: res.simulationState }));
    return res;
  }, []);

  const adminResumeSimulation = useCallback(async () => {
    const res = await apiRequest('/api/admin/simulation/resume', { method: 'POST' });
    setData((prev) => ({ ...prev, simulationState: res.simulationState }));
    return res;
  }, []);

  const adminCompleteActiveDispatches = useCallback(async () => {
    const res = await apiRequest('/api/admin/simulation/complete', { method: 'POST' });
    await refreshData({ silent: true });
    return res;
  }, [refreshData]);

  const adminAdvanceDispatchStatus = useCallback(
    async (dispatchId, targetStatus) => {
      const res = await apiRequest('/api/admin/simulation/dispatch-status', {
        method: 'POST',
        body: JSON.stringify({ dispatchId, targetStatus }),
      });
      await refreshData({ silent: true });
      return res;
    },
    [refreshData],
  );

  const activeIncidentsCount = useMemo(
    () =>
      data.incidents.filter(
        (inc) => inc.status !== 'RESOLVED' && inc.status !== 'REJECTED',
      ).length,
    [data.incidents],
  );

  return (
    <CrisisContext.Provider
      value={{
        ...data,
        myReports,
        activeIncidentsCount,
        loading,
        error,
        isLiteMode,
        toggleLiteMode,
        refreshData,
        submitIncident,
        fetchSuitableShelters,
        adminUpdateIncident,
        adminReassessIncident,
        adminDispatch,
        adminUpdateAssignment,
        adminCreateResource,
        adminUpdateResource,
        adminDeleteResource,
        adminGetResourceHistory,
        adminReserveResource,
        adminSetResourceRequirement,
        adminGetReallocationCandidates,
        adminReallocateResource,
        adminInitSimulation,
        adminSimulateCriticalIncident,
        adminResetSimulation,
        adminTriggerDemoIncident,
        adminPauseSimulation,
        adminResumeSimulation,
        adminCompleteActiveDispatches,
        adminAdvanceDispatchStatus,
        adminCreateShelter,
        adminUpdateShelter,
        adminCreateTeam,
        adminUpdateTeam,
        adminCreateVolunteer,
        adminUpdateVolunteer,
        adminSendBroadcast,
      }}
    >
      {children}
    </CrisisContext.Provider>
  );
}

export function useCrisis() {
  const context = useContext(CrisisContext);
  if (!context) {
    throw new Error('useCrisis must be used within a CrisisProvider');
  }
  return context;
}
