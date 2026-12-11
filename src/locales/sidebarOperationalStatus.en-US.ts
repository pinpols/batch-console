export default {
  operationalStatus: {
    normal: 'Service healthy',
    scheduled: 'Scheduled maintenance',
    readOnly: 'Read-only maintenance',
    maintenance: 'System maintenance',
    adminBypass: 'Maintenance (admin diagnostics)',
    outage: 'Service outage',
    degraded: 'Service degraded',
    unknown: 'Status unknown',
  },
  operationalStatusDescription: {
    normal: 'All core components are operational with no active maintenance or degradation.',
    scheduled: 'A maintenance notice is active, but its scheduled start time has not arrived.',
    readOnly: 'Read-only maintenance is active; write operations are restricted.',
    maintenance: 'Full-freeze maintenance is active; ordinary business requests are restricted.',
    adminBypass:
      'Admins may perform limited diagnostic reads during maintenance; business writes remain protected.',
    outage: 'One or more platform components are unavailable or circuit-broken.',
    degraded:
      'A component degradation or fallback signal was detected; some data or features may be limited.',
    unknown: 'Service status has not synced, is stale, or could not be refreshed.',
  },
}
