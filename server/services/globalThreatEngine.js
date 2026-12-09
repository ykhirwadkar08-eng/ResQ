/**
 * Deterministic, configurable Global Threat Level calculation engine for S.H.I.E.L.D.
 * Produces NORMAL | ELEVATED | CRITICAL strictly from live database state (never manual or random).
 */

export const GLOBAL_THREAT_THRESHOLDS = {
  elevatedMediumIncidentCount: 3,
  criticalIncidentCountForCritical: 1,
  highIncidentCountForElevated: 1,
};

function getIncidentSeverity(db, inc) {
  if (inc.admin_verified_severity) return inc.admin_verified_severity;
  const asmt = db
    .prepare('SELECT threat_level FROM incident_assessments WHERE incident_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(inc.id);
  if (asmt?.threat_level) return asmt.threat_level;
  const fallback = String(inc.citizen_severity || 'MEDIUM').toUpperCase();
  return ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(fallback) ? fallback : 'MEDIUM';
}

export function calculateGlobalThreat(db, shortageWarnings = []) {
  const activeIncidents = db
    .prepare("SELECT * FROM incidents WHERE status NOT IN ('RESOLVED', 'REJECTED')")
    .all();

  let criticalCount = 0;
  let highCount = 0;
  let mediumCount = 0;
  let lowCount = 0;

  const criticalIncidentCodes = [];
  for (const inc of activeIncidents) {
    const sev = getIncidentSeverity(db, inc);
    if (sev === 'CRITICAL') {
      criticalCount += 1;
      criticalIncidentCodes.push(inc.incident_code);
    } else if (sev === 'HIGH') {
      highCount += 1;
    } else if (sev === 'MEDIUM') {
      mediumCount += 1;
    } else {
      lowCount += 1;
    }
  }

  const unresolvedShortagesCount = shortageWarnings.length;
  const criticalShortages = shortageWarnings.filter((w) => w.severity === 'CRITICAL');

  const activeConditions = [];
  const resolutionConditions = [];

  if (criticalCount >= GLOBAL_THREAT_THRESHOLDS.criticalIncidentCountForCritical) {
    activeConditions.push(
      `${criticalCount} active CRITICAL incident(s): ${criticalIncidentCodes.join(', ')}`,
    );
    resolutionConditions.push('Resolve or de-escalate all active CRITICAL incidents');
  }
  if (criticalShortages.length > 0) {
    activeConditions.push(
      `${criticalShortages.length} CRITICAL incident(s) have unresolved essential-resource shortages`,
    );
    resolutionConditions.push('Fulfill or reallocate essential resources for critical shortages');
  }
  if (highCount >= GLOBAL_THREAT_THRESHOLDS.highIncidentCountForElevated) {
    activeConditions.push(`${highCount} active HIGH-priority incident(s)`);
    if (criticalCount === 0) {
      resolutionConditions.push('Resolve or downgrade active HIGH-priority incidents');
    }
  }
  if (unresolvedShortagesCount > 0 && criticalShortages.length === 0) {
    activeConditions.push(
      `${unresolvedShortagesCount} active incident(s) have unresolved resource shortages`,
    );
    resolutionConditions.push('Assign or reallocate resources to clear active shortages');
  }
  if (mediumCount >= GLOBAL_THREAT_THRESHOLDS.elevatedMediumIncidentCount) {
    activeConditions.push(
      `${mediumCount} active MEDIUM-priority incidents exceed threshold (${GLOBAL_THREAT_THRESHOLDS.elevatedMediumIncidentCount})`,
    );
    if (criticalCount === 0) {
      resolutionConditions.push('Reduce active MEDIUM-priority incidents below threshold');
    }
  }

  let level = 'NORMAL';
  let reason = 'No active critical incidents, high-priority escalations, or unresolved resource shortages.';

  if (criticalCount >= GLOBAL_THREAT_THRESHOLDS.criticalIncidentCountForCritical || criticalShortages.length > 0) {
    level = 'CRITICAL';
    if (criticalCount > 0 && criticalShortages.length > 0) {
      reason = 'At least one critical incident is active and has an unresolved essential-resource shortage.';
    } else if (criticalCount > 0) {
      reason = `${criticalCount} active critical incident(s) require immediate command oversight.`;
    } else {
      reason = 'Critical incident has an unresolved essential-resource shortage.';
    }
  } else if (
    highCount >= GLOBAL_THREAT_THRESHOLDS.highIncidentCountForElevated ||
    unresolvedShortagesCount > 0 ||
    mediumCount >= GLOBAL_THREAT_THRESHOLDS.elevatedMediumIncidentCount
  ) {
    level = 'ELEVATED';
    if (unresolvedShortagesCount > 0 && highCount > 0) {
      reason = `${highCount} high-priority incident(s) and ${unresolvedShortagesCount} active resource shortage(s) detected.`;
    } else if (unresolvedShortagesCount > 0) {
      reason = `${unresolvedShortagesCount} active incident(s) are currently under-resourced.`;
    } else if (highCount > 0) {
      reason = `${highCount} active high-priority incident(s) under monitoring.`;
    } else {
      reason = `${mediumCount} concurrent medium-priority incidents exceed normal operating threshold.`;
    }
  }

  return {
    level,
    reason,
    activeConditions,
    resolutionConditions,
    counts: {
      totalActive: activeIncidents.length,
      critical: criticalCount,
      high: highCount,
      medium: mediumCount,
      low: lowCount,
      unresolvedShortages: unresolvedShortagesCount,
    },
    updatedAt: new Date().toISOString(),
  };
}
