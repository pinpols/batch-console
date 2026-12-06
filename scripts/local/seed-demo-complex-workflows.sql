-- ============================================================================
-- 本地开发演示数据固化脚本：2 条真实感复杂工作流（完整链路）
--   1. #703326 (TA_WF_DEMO_EOD_COMPLEX)  - 日终多通道清算工作流 (RUNNING, 12 节点, 4 路并发)
--   2. #703327 (TA_WF_DEMO_RECON_FAILED) - 跨行对账与差错调账工作流 (FAILED, 11 节点, 3 路并发 + 失败跳过)
-- 包含关联的 job_instance (#177169-#177182)、job_task、job_step_instance、
-- file_audit_log (供 /m/logs?traceId=... 查询) 与 job_execution_log (供桌面 Trace 快照查询)。
--
-- 用法（幂等，可重复执行）：
--   docker exec -i batch-postgres-primary psql -U batch_user -d batch_platform < scripts/local/seed-demo-complex-workflows.sql
-- ============================================================================

BEGIN;

-- 1. 补齐作业任务 (job_task) 与步骤明细 (job_step_instance)
WITH demo_jobs(job_instance_id, biz_date, step_code, step_type, step_status, retry_count, error_code, error_message, started_offset, finished_offset) AS (
  VALUES
    (177169::bigint, DATE '2026-12-06', 'STEP_CHECK_CALENDAR', 'IMPORT',  'SUCCESS', 0, NULL, NULL, INTERVAL '8 minutes', INTERVAL '7 minutes 45 seconds'),
    (177170::bigint, DATE '2026-12-06', 'STEP_LOAD_CUSTOMER',  'IMPORT',  'SUCCESS', 0, NULL, NULL, INTERVAL '7 minutes 40 seconds', INTERVAL '6 minutes 55 seconds'),
    (177171::bigint, DATE '2026-12-06', 'STEP_LOAD_ACCOUNT',   'EXPORT',  'SUCCESS', 0, NULL, NULL, INTERVAL '7 minutes 38 seconds', INTERVAL '6 minutes 40 seconds'),
    (177172::bigint, DATE '2026-12-06', 'STEP_LOAD_TXN',       'EXPORT',  'SUCCESS', 1, NULL, NULL, INTERVAL '7 minutes 35 seconds', INTERVAL '5 minutes 50 seconds'),
    (177173::bigint, DATE '2026-12-06', 'STEP_LOAD_FX_RATE',   'IMPORT',  'SUCCESS', 0, NULL, NULL, INTERVAL '7 minutes 32 seconds', INTERVAL '7 minutes 02 seconds'),
    (177174::bigint, DATE '2026-12-06', 'STEP_CALC_INTEREST',  'PROCESS', 'SUCCESS', 0, NULL, NULL, INTERVAL '5 minutes 45 seconds', INTERVAL '4 minutes 10 seconds'),
    (177175::bigint, DATE '2026-12-06', 'STEP_SETTLE_CORE',    'IMPORT',  'RUNNING', 0, NULL, NULL, INTERVAL '4 minutes 00 seconds', NULL),
    (177176::bigint, DATE '2026-12-06', 'STEP_FETCH_CUP',      'IMPORT',  'SUCCESS', 0, NULL, NULL, INTERVAL '22 minutes', INTERVAL '20 minutes 30 seconds'),
    (177177::bigint, DATE '2026-12-06', 'STEP_FETCH_WX',       'EXPORT',  'SUCCESS', 0, NULL, NULL, INTERVAL '21 minutes 55 seconds', INTERVAL '20 minutes 15 seconds'),
    (177178::bigint, DATE '2026-12-06', 'STEP_FETCH_ALI',      'IMPORT',  'SUCCESS', 0, NULL, NULL, INTERVAL '21 minutes 50 seconds', INTERVAL '20 minutes 05 seconds'),
    (177179::bigint, DATE '2026-12-06', 'STEP_PARSE_BILL',     'PROCESS', 'SUCCESS', 0, NULL, NULL, INTERVAL '20 minutes 00 seconds', INTERVAL '18 minutes 10 seconds'),
    (177180::bigint, DATE '2026-12-06', 'STEP_MATCH_CORE',     'IMPORT',  'SUCCESS', 0, NULL, NULL, INTERVAL '18 minutes 05 seconds', INTERVAL '15 minutes 30 seconds'),
    (177181::bigint, DATE '2026-12-06', 'STEP_DETECT_DIFF',    'PROCESS', 'SUCCESS', 0, NULL, NULL, INTERVAL '15 minutes 25 seconds', INTERVAL '13 minutes 40 seconds'),
    (177182::bigint, DATE '2026-12-06', 'STEP_AUTO_ADJUST',    'PROCESS', 'FAILED',  2, 'RECON_DIFF_THRESHOLD_EXCEEDED', 'Cross-bank reconciliation variance 18,420.50 CNY exceeds auto-adjust threshold 5,000.00 CNY', INTERVAL '13 minutes 35 seconds', INTERVAL '9 minutes 10 seconds')
)
INSERT INTO batch.job_task (
  tenant_id,
  job_instance_id,
  job_instance_biz_date,
  task_type,
  task_seq,
  task_status,
  started_at,
  finished_at
)
SELECT
  'ta',
  d.job_instance_id,
  d.biz_date,
  'EXECUTION',
  1,
  CASE d.step_status
    WHEN 'FAILED' THEN 'FAILED'
    WHEN 'RUNNING' THEN 'RUNNING'
    ELSE 'SUCCESS'
  END,
  TIMESTAMP '2026-12-06 11:15:00+08' - d.started_offset,
  CASE WHEN d.finished_offset IS NOT NULL THEN TIMESTAMP '2026-12-06 11:15:00+08' - d.finished_offset ELSE NULL END
FROM demo_jobs d
WHERE EXISTS (
  SELECT 1 FROM batch.job_instance ji WHERE ji.tenant_id = 'ta' AND ji.id = d.job_instance_id AND ji.biz_date = d.biz_date
)
AND NOT EXISTS (
  SELECT 1 FROM batch.job_task jt WHERE jt.tenant_id = 'ta' AND jt.job_instance_id = d.job_instance_id
);

WITH demo_steps(job_instance_id, step_code, step_type, step_status, retry_count, error_code, error_message, started_offset, finished_offset) AS (
  VALUES
    (177169::bigint, 'STEP_CHECK_CALENDAR', 'IMPORT',  'SUCCESS', 0, NULL, NULL, INTERVAL '8 minutes', INTERVAL '7 minutes 45 seconds'),
    (177170::bigint, 'STEP_LOAD_CUSTOMER',  'IMPORT',  'SUCCESS', 0, NULL, NULL, INTERVAL '7 minutes 40 seconds', INTERVAL '6 minutes 55 seconds'),
    (177171::bigint, 'STEP_LOAD_ACCOUNT',   'EXPORT',  'SUCCESS', 0, NULL, NULL, INTERVAL '7 minutes 38 seconds', INTERVAL '6 minutes 40 seconds'),
    (177172::bigint, 'STEP_LOAD_TXN',       'EXPORT',  'SUCCESS', 1, NULL, NULL, INTERVAL '7 minutes 35 seconds', INTERVAL '5 minutes 50 seconds'),
    (177173::bigint, 'STEP_LOAD_FX_RATE',   'IMPORT',  'SUCCESS', 0, NULL, NULL, INTERVAL '7 minutes 32 seconds', INTERVAL '7 minutes 02 seconds'),
    (177174::bigint, 'STEP_CALC_INTEREST',  'PROCESS', 'SUCCESS', 0, NULL, NULL, INTERVAL '5 minutes 45 seconds', INTERVAL '4 minutes 10 seconds'),
    (177175::bigint, 'STEP_SETTLE_CORE',    'IMPORT',  'RUNNING', 0, NULL, NULL, INTERVAL '4 minutes 00 seconds', NULL),
    (177176::bigint, 'STEP_FETCH_CUP',      'IMPORT',  'SUCCESS', 0, NULL, NULL, INTERVAL '22 minutes', INTERVAL '20 minutes 30 seconds'),
    (177177::bigint, 'STEP_FETCH_WX',       'EXPORT',  'SUCCESS', 0, NULL, NULL, INTERVAL '21 minutes 55 seconds', INTERVAL '20 minutes 15 seconds'),
    (177178::bigint, 'STEP_FETCH_ALI',      'IMPORT',  'SUCCESS', 0, NULL, NULL, INTERVAL '21 minutes 50 seconds', INTERVAL '20 minutes 05 seconds'),
    (177179::bigint, 'STEP_PARSE_BILL',     'PROCESS', 'SUCCESS', 0, NULL, NULL, INTERVAL '20 minutes 00 seconds', INTERVAL '18 minutes 10 seconds'),
    (177180::bigint, 'STEP_MATCH_CORE',     'IMPORT',  'SUCCESS', 0, NULL, NULL, INTERVAL '18 minutes 05 seconds', INTERVAL '15 minutes 30 seconds'),
    (177181::bigint, 'STEP_DETECT_DIFF',    'PROCESS', 'SUCCESS', 0, NULL, NULL, INTERVAL '15 minutes 25 seconds', INTERVAL '13 minutes 40 seconds'),
    (177182::bigint, 'STEP_AUTO_ADJUST',    'PROCESS', 'FAILED',  2, 'RECON_DIFF_THRESHOLD_EXCEEDED', 'Cross-bank reconciliation variance 18,420.50 CNY exceeds auto-adjust threshold 5,000.00 CNY', INTERVAL '13 minutes 35 seconds', INTERVAL '9 minutes 10 seconds')
)
INSERT INTO batch.job_step_instance (
  tenant_id,
  job_instance_id,
  job_task_id,
  step_code,
  step_type,
  step_status,
  retry_count,
  error_code,
  error_message,
  started_at,
  finished_at
)
SELECT
  'ta',
  s.job_instance_id,
  jt.id,
  s.step_code,
  s.step_type,
  s.step_status,
  s.retry_count,
  s.error_code,
  s.error_message,
  TIMESTAMP '2026-12-06 11:15:00+08' - s.started_offset,
  CASE WHEN s.finished_offset IS NOT NULL THEN TIMESTAMP '2026-12-06 11:15:00+08' - s.finished_offset ELSE NULL END
FROM demo_steps s
JOIN batch.job_task jt
  ON jt.tenant_id = 'ta'
 AND jt.job_instance_id = s.job_instance_id
WHERE NOT EXISTS (
  SELECT 1
  FROM batch.job_step_instance jsi
  WHERE jsi.tenant_id = 'ta'
    AND jsi.job_task_id = jt.id
);

-- 2. 补齐移动端执行日志 (/m/logs?traceId=...) 与桌面端审计查询所需的 file_audit_log
WITH demo_audits(operation_type, operation_result, operator_type, operator_id, trace_id, evidence_ref, detail_summary, created_at) AS (
  VALUES
    ('WORKFLOW_TRIGGER', 'SUCCESS', 'SYSTEM', 'scheduler-ta', 'd100e0d0202612060001aabbccddeeff', 'wf-run-703326', '{"workflowCode":"TA_WF_DEMO_EOD_COMPLEX","runId":703326,"bizDate":"2026-12-06","parallelBranches":4}'::jsonb, TIMESTAMP '2026-12-06 11:11:52+08'),
    ('IMPORT_FEEDBACK',  'SUCCESS', 'SYSTEM', 'worker-ta-01', 'd100e0d0202612060001aabbccddeeff', 'job-177170',    '{"jobInstanceId":177170,"nodeCode":"NODE_PULL_CUST","loadedCount":48210,"validatedCount":48210}'::jsonb, TIMESTAMP '2026-12-06 11:12:40+08'),
    ('EXPORT_COMPLETE',  'SUCCESS', 'SYSTEM', 'worker-ta-02', 'd100e0d0202612060001aabbccddeeff', 'job-177172',    '{"jobInstanceId":177172,"nodeCode":"NODE_PULL_TXN","recordCount":192840,"retryCount":1}'::jsonb, TIMESTAMP '2026-12-06 11:13:18+08'),
    ('WORKFLOW_TRIGGER', 'SUCCESS', 'SYSTEM', 'scheduler-ta', 'd200fa11202612060002aabbccddeeff', 'wf-run-703327', '{"workflowCode":"TA_WF_DEMO_RECON_FAILED","runId":703327,"bizDate":"2026-12-06","channels":["CUP","WX","ALI"]}'::jsonb, TIMESTAMP '2026-12-06 10:54:52+08'),
    ('IMPORT_FEEDBACK',  'SUCCESS', 'SYSTEM', 'worker-ta-01', 'd200fa11202612060002aabbccddeeff', 'job-177180',    '{"jobInstanceId":177180,"nodeCode":"NODE_MATCH_CORE","matchedCount":315400,"varianceCount":42}'::jsonb, TIMESTAMP '2026-12-06 11:02:10+08'),
    ('RECON_ADJUST',     'FAILED',  'SYSTEM', 'worker-ta-03', 'd200fa11202612060002aabbccddeeff', 'job-177182',    '{"jobInstanceId":177182,"nodeCode":"NODE_AUTO_ADJUST","errorCode":"RECON_DIFF_THRESHOLD_EXCEEDED","varianceAmount":"18420.50 CNY"}'::jsonb, TIMESTAMP '2026-12-06 11:07:52+08')
)
INSERT INTO batch.file_audit_log (
  tenant_id,
  file_id,
  operation_type,
  operation_result,
  operator_type,
  operator_id,
  trace_id,
  evidence_ref,
  detail_summary,
  created_at
)
SELECT
  'ta',
  NULL,
  a.operation_type,
  a.operation_result,
  a.operator_type,
  a.operator_id,
  a.trace_id,
  a.evidence_ref,
  a.detail_summary,
  a.created_at
FROM demo_audits a
WHERE NOT EXISTS (
  SELECT 1
  FROM batch.file_audit_log f
  WHERE f.tenant_id = 'ta'
    AND f.trace_id = a.trace_id
    AND f.operation_type = a.operation_type
    AND COALESCE(f.evidence_ref, '') = COALESCE(a.evidence_ref, '')
);

-- 3. 补齐桌面端全链路 Trace 快照所需的 job_execution_log
WITH demo_exec_logs(job_instance_id, log_level, log_type, trace_id, message, created_at) AS (
  VALUES
    (177170::bigint, 'INFO',  'BUSINESS', 'd100e0d0202612060001aabbccddeeff', '[NODE_PULL_CUST] Customer master delta synced: 48,210 rows', TIMESTAMP '2026-12-06 11:12:40+08'),
    (177175::bigint, 'INFO',  'BUSINESS', 'd100e0d0202612060001aabbccddeeff', '[NODE_SETTLE_CORE] Partition 5/8 general ledger posting in progress', TIMESTAMP '2026-12-06 11:14:55+08'),
    (177180::bigint, 'INFO',  'BUSINESS', 'd200fa11202612060002aabbccddeeff', '[NODE_MATCH_CORE] Multi-channel reconciliation matched 315,400 items, found 42 variances', TIMESTAMP '2026-12-06 11:02:10+08'),
    (177182::bigint, 'ERROR', 'ALARM',    'd200fa11202612060002aabbccddeeff', '[NODE_AUTO_ADJUST] RECON_DIFF_THRESHOLD_EXCEEDED: variance 18,420.50 CNY > limit 5,000.00 CNY', TIMESTAMP '2026-12-06 11:07:52+08')
)
INSERT INTO batch.job_execution_log (
  tenant_id,
  job_instance_id,
  log_level,
  log_type,
  trace_id,
  message,
  created_at
)
SELECT
  'ta',
  l.job_instance_id,
  l.log_level,
  l.log_type,
  l.trace_id,
  l.message,
  l.created_at
FROM demo_exec_logs l
WHERE EXISTS (
  SELECT 1 FROM batch.job_instance ji WHERE ji.tenant_id = 'ta' AND ji.id = l.job_instance_id
)
AND NOT EXISTS (
  SELECT 1
  FROM batch.job_execution_log jel
  WHERE jel.tenant_id = 'ta'
    AND jel.job_instance_id = l.job_instance_id
    AND jel.trace_id = l.trace_id
    AND jel.message = l.message
);

COMMIT;
