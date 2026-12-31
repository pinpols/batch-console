export default {
  introTitle: 'Built-in atomic node config center',
  introBody:
    'The platform provides SQL, Shell, stored procedure and HTTP atomic executors. This page shows parameter schemas and safety policies, and lets authorized users save reusable parameters for the selected tenant.',
  loadError: 'Failed to load schema, please retry',
  empty: 'No atomic node schema is available.',
  tagDefaultDisabled: 'Disabled by default',
  warnDefaultDisabledTitle: '{type} executor is disabled by default',
  warnDefaultDisabledBody:
    'Platform operators must explicitly enable it and configure an allowlist before any workflow can reference it; otherwise execution is rejected at runtime.',
  sectionParameters: 'Parameters',
  atomicTermTip:
    'Atomic nodes are built-in execution units that workflows can reference directly. Parameter schemas and safety policies are shown below.',
  parametersEmpty: 'No parameters declared for this type',
  colParamName: 'Field',
  colParamType: 'Type',
  colParamRequired: 'Required',
  colParamDescription: 'Description',
  requiredYes: 'Required',
  requiredNo: 'Optional',
  sectionTryForm: 'Config preview (not submitted)',
  tryFormHintTitle: 'Generate parameters JSON',
  tryFormHintBody:
    'This form only previews parameters JSON. Saving below creates a reusable config; it does not execute or publish a workflow. Do not enter sensitive credentials.',
  btnPreviewJson: 'Preview JSON',
  btnCopyJson: 'Copy JSON',
  boolDefault: 'Default',
  boolTrue: 'True',
  boolFalse: 'False',
  copySuccess: 'Parameters JSON copied',
  copyFailed: 'Copy failed, please select manually',
  sectionSavedConfigs: 'Saved tenant configs',
  savedConfigHint:
    'Saved parameters can be reused for the same tenant and executor type. The system validates their structure and rejects sensitive fields.',
  savedConfigTenantRequired:
    'Select a tenant in the top bar before reading or saving tenant configs.',
  savedConfigLoadError: 'Failed to load saved configs',
  savedConfigSelectPlaceholder: 'Select a saved config',
  savedConfigApply: 'Apply to preview',
  savedConfigName: 'Config name',
  savedConfigNamePlaceholder: 'Enter a unique name within this tenant',
  savedConfigSave: 'Save current parameters',
  savedConfigApplied: 'Saved parameters loaded into the current preview',
  savedConfigCreated: 'Config saved',
  savedConfigCreateError: 'Save failed. Check for a duplicate name or schema validation errors.',
  savedConfigInvalidParameterTypes:
    'Fields {fields} have invalid values. Check their types and requirements.',
  savedConfigInvalid: 'The saved config has invalid parameters and cannot be applied',
  savedConfigContainsSensitiveFields:
    'The config contains sensitive fields. Remove credentials and try again.',
  sectionSecurity: 'Safety gates',
  securityEmpty: 'No additional safety gates declared',
  colSecurityField: 'Config field',
  colSecurityMeaning: 'Meaning',
  typeLabel: {
    sql: 'SQL execution',
    stored_proc: 'Stored procedure call',
    shell: 'Shell command',
    http: 'HTTP call',
  },
  paramDesc: {
    sql: {
      sql: 'SQL to execute (non-empty)',
      dataSourceBean: 'Target data source bean name (restricted by allowlist)',
      statementTimeoutSeconds: 'Statement timeout in seconds, as a positive integer',
      autoCommit: 'Whether to auto-commit',
    },
    stored_proc: {
      procedureName: 'Stored procedure name (restricted by allowedSchemas)',
      inParams: 'Input parameters, ordered list',
      outParams: 'Output parameter SQL type list',
      statementTimeoutSeconds: 'Statement timeout in seconds, as a positive integer',
      dataSourceBean: 'Target data source bean name (restricted by allowlist)',
      autoCommit: 'Whether to auto-commit',
    },
    shell: {
      command: 'Command (must be within commandWhitelist)',
      args: 'Arguments, list of strings',
      timeoutSeconds: 'Timeout in seconds, as a positive integer',
      env: 'Environment variables, only keys within allowedEnvKeys are passed through',
    },
    http: {
      url: 'Target URL (subject to host allow/deny list + SSRF check)',
      method: 'HTTP method (default GET, restricted by allowedMethods)',
      headers: 'Request headers',
      body: 'Request body',
      timeoutSeconds: 'Timeout in seconds, as a positive integer',
      expectStatus: 'Expected response status code',
      auth: 'Authentication config (restricted by allowedAuthTypes)',
    },
  },
  gateMeaning: {
    sql: {
      allowedDataSourceBeans: 'Data source allowlist; empty = allow all in dev only',
      forbidOsCapableRole: 'Forbid using DB roles with OS capabilities',
      maxResultRows: 'Upper limit on result set rows; truncated when exceeded',
    },
    stored_proc: {
      allowedSchemas: 'Schema allowlist (default schema = batch)',
      allowedDataSourceBeans: 'Data source allowlist',
      forbidOsCapableRole: 'Forbid using DB roles with OS capabilities',
      allowSecurityDefiner:
        'Whether to allow SECURITY DEFINER procedures (denied by default, to prevent owner-based privilege escalation)',
    },
    shell: {
      commandWhitelist:
        'Command allowlist (empty by default = all denied, requires platform config)',
      workdirBase: 'Isolation root for temporary working directories',
      allowedEnvKeys: 'Allowlist of environment variable names that may be passed through',
      argRegexAllowlist: 'Argument regex allowlist',
      rejectParentDirRefs: 'Reject arguments containing parent directory references (../)',
    },
    http: {
      allowedHostPatterns: 'Egress host allowlist (empty = allow all in dev only)',
      blockedHostPatterns:
        'Egress host denylist (takes precedence over allowlist; denies metadata/localhost by default)',
      blockPrivateIps: 'Block private / loopback / link-local IPs (SSRF defense)',
      allowedMethods: 'HTTP method allowlist',
      allowedAuthTypes: 'Authentication type allowlist',
    },
  },
}
