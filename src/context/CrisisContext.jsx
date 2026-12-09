import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { apiRequest, subscribeRealtimeStream } from '../lib/apiClient';
import { useAuth } from './AuthContext';

const LITE_MODE_KEY = 'resq_lite_mode_v1';
const CrisisContext = createContext(null);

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
        setError(err.message || 'Unable to load emergency platform data.');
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
      const result = await apiRequest('/api/incidents', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await refreshData({ silent: true });
      return result;
    },
    [refreshData],
  );

  const fetchSuitableShelters = useCallback(async ({ lat, lng, facility }) => {
    const params = new URLSearchParams();
    if (typeof lat === 'number') params.set('lat', String(lat));
    if (typeof lng === 'number') params.set('lng', String(lng));
    if (facility) params.set('facility', facility);
    const res = await apiRequest(`/api/shelters/suitable?${params.toString()}`);
    return res.shelters || [];
  }, []);

  // Admin Actions
  const adminUpdateIncident = useCallback(
    async (incidentId, updates) => {
      const res = await apiRequest(`/api/admin/incidents/${incidentId}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      await refreshData({ silent: true });
      return res.incident;
    },
    [refreshData],
  );

  const adminReassessIncident = useCallback(
    async (incidentId, payload = {}) => {
      const res = await apiRequest(`/api/admin/incidents/${incidentId}/reassess`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await refreshData({ silent: true });
      return res;
    },
    [refreshData],
  );

  const adminDispatch = useCallback(
    async (payload) => {
      const res = await apiRequest('/api/admin/dispatch', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await refreshData({ silent: true });
      return res;
    },
    [refreshData],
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
