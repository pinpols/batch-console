-- 幂等生成专用 UI 双页满载验收租户 `ui_audit_2p`（每张核心业务表 20 条记录 = 2 页满载，默认每页 15 条）
-- 覆盖长编码、多状态、空上限、&quot; 实体转义报错、Cron/固定间隔触发器等边界场景，杜绝空壳假绿。
BEGIN;

-- 1. 租户（幂等 upsert）
INSERT INTO batch.tenant (tenant_id, tenant_name, status, description, created_by, allow_shared_worker_fallback)
VALUES ('ui_audit_2p', 'UI 双页满载验收租户', 'ACTIVE', '自动化多视口 UI 验收专用满载租户（每表 20 行）', 'admin', true)
ON CONFLICT (tenant_id) DO UPDATE
SET tenant_name = EXCLUDED.tenant_name,
    status = 'ACTIVE',
    description = EXCLUDED.description;

-- 清理旧 ui_audit_2p 数据确保幂等可重跑（按外键/依赖逆序）
DELETE FROM batch.job_step_instance WHERE tenant_id = 'ui_audit_2p';
DELETE FROM batch.job_task WHERE tenant_id = 'ui_audit_2p';
DELETE FROM batch.workflow_run WHERE tenant_id = 'ui_audit_2p';
DELETE FROM batch.job_instance WHERE tenant_id = 'ui_audit_2p';
DELETE FROM batch.workflow_definition WHERE tenant_id = 'ui_audit_2p';
DELETE FROM batch.job_definition WHERE tenant_id = 'ui_audit_2p';
DELETE FROM batch.file_record WHERE tenant_id = 'ui_audit_2p';
DELETE FROM batch.file_template_config WHERE tenant_id = 'ui_audit_2p';
DELETE FROM batch.file_channel_config WHERE tenant_id = 'ui_audit_2p';
DELETE FROM batch.alert_event WHERE tenant_id = 'ui_audit_2p';
DELETE FROM batch.dead_letter_task WHERE tenant_id = 'ui_audit_2p';
DELETE FROM batch.config_change_log WHERE tenant_id = 'ui_audit_2p';
DELETE FROM batch.console_operation_audit WHERE tenant_id = 'ui_audit_2p';
DELETE FROM batch.notification_channel WHERE tenant_id = 'ui_audit_2p';
DELETE FROM batch.resource_queue WHERE tenant_id = 'ui_audit_2p';
DELETE FROM batch.batch_window WHERE tenant_id = 'ui_audit_2p';
DELETE FROM batch.business_calendar WHERE tenant_id = 'ui_audit_2p';

-- 2. 资源队列（20 条，含未设置分区上限的边界行）
INSERT INTO batch.resource_queue (
  tenant_id, queue_code, queue_name, queue_type, max_running_jobs, max_running_partitions,
  worker_group, fair_share_weight, enabled, fair_share_group, burst_limit, group_shared_max_running_jobs
)
SELECT
  'ui_audit_2p',
  'ui2p_queue_settlement_' || lpad(i::text, 2, '0'),
  'UI验收队列 ' || lpad(i::text, 2, '0'),
  CASE WHEN i % 3 = 0 THEN 'IMPORT' WHEN i % 3 = 1 THEN 'EXPORT' ELSE 'MIXED' END,
  10 + (i % 5) * 2,
  CASE WHEN i % 4 = 0 THEN 0 ELSE 20 + i END,
  'wg_core_' || ((i % 3) + 1),
  1 + (i % 4),
  (i % 7 <> 0),
  'fg_group_' || ((i % 3) + 1),
  (i % 4) * 2,
  CASE WHEN i % 2 = 0 THEN 16 ELSE 0 END
FROM generate_series(1, 20) AS g(i);

-- 3. 批次窗口（20 条）
INSERT INTO batch.batch_window (
  tenant_id, window_code, window_name, timezone, start_time, end_time,
  end_strategy, out_of_window_action, allow_cross_day, enabled, description
)
SELECT
  'ui_audit_2p',
  'ui2p_window_' || lpad(i::text, 2, '0'),
  '清算执行窗口 ' || lpad(i::text, 2, '0'),
  'Asia/Shanghai',
  make_time((i % 12) + 1, 0, 0),
  make_time(((i % 12) + 5) % 24, 30, 0),
  CASE WHEN i % 2 = 0 THEN 'FINISH_RUNNING' ELSE 'STOP' END,
  CASE WHEN i % 2 = 0 THEN 'WAIT' ELSE 'FAIL' END,
  (i % 3 = 0),
  (i % 6 <> 0),
  'UI 双页验收窗口 #' || i
FROM generate_series(1, 20) AS g(i);

-- 4. 业务日历（20 条）
INSERT INTO batch.business_calendar (
  tenant_id, calendar_code, calendar_name, timezone, holiday_roll_rule, catch_up_policy, enabled, description
)
SELECT
  'ui_audit_2p',
  'ui2p_cal_' || lpad(i::text, 2, '0'),
  '对账业务日历 ' || lpad(i::text, 2, '0'),
  'Asia/Shanghai',
  CASE WHEN i % 2 = 0 THEN 'NEXT_WORKDAY' ELSE 'SKIP' END,
  CASE WHEN i % 2 = 0 THEN 'AUTO' ELSE 'MANUAL_APPROVAL' END,
  true,
  'UI 双页验收日历 #' || i
FROM generate_series(1, 20) AS g(i);

-- 5. 作业定义（20 条，含多种调度类型与长编码）
INSERT INTO batch.job_definition (
  tenant_id, job_code, job_name, job_type, schedule_type, schedule_expr, timezone,
  priority, queue_code, worker_group, calendar_code, window_code, enabled, description, created_by
)
SELECT
  'ui_audit_2p',
  'UI2P_JOB_SETTLEMENT_' || lpad(i::text, 2, '0'),
  '清算对账作业示例 ' || lpad(i::text, 2, '0'),
  CASE WHEN i % 4 = 0 THEN 'BUNDLE_DISPATCH' WHEN i % 4 = 1 THEN 'IMPORT' WHEN i % 4 = 2 THEN 'EXPORT' ELSE 'GENERAL' END,
  CASE WHEN i % 3 = 0 THEN 'CRON' WHEN i % 3 = 1 THEN 'FIXED_RATE' ELSE 'MANUAL' END,
  CASE WHEN i % 3 = 0 THEN '0 0 ' || (i % 24) || ' * * ?' WHEN i % 3 = 1 THEN '300' ELSE NULL END,
  'Asia/Shanghai',
  5 + (i % 5),
  'ui2p_queue_settlement_' || lpad(i::text, 2, '0'),
  'wg_core_' || ((i % 3) + 1),
  'ui2p_cal_' || lpad(i::text, 2, '0'),
  'ui2p_window_' || lpad(i::text, 2, '0'),
  (i % 8 <> 0),
  'UI 双页验收作业定义 #' || i,
  'admin'
FROM generate_series(1, 20) AS g(i);

-- 6. 作业实例（20 条，覆盖多状态）
WITH defs AS (
  SELECT id, job_code, queue_code, worker_group, row_number() OVER (ORDER BY id) AS rn
  FROM batch.job_definition
  WHERE tenant_id = 'ui_audit_2p'
)
INSERT INTO batch.job_instance (
  tenant_id, job_definition_id, job_code, instance_no, biz_date, trigger_type,
  instance_status, queue_code, worker_group, priority, dedup_key, trace_id,
  started_at, finished_at, expected_partition_count, success_partition_count, failed_partition_count
)
SELECT
  'ui_audit_2p',
  d.id,
  d.job_code,
  'UI2P-INST-' || to_char(CURRENT_DATE, 'YYYYMMDD') || '-' || lpad(d.rn::text, 3, '0'),
  CURRENT_DATE,
  'MANUAL',
  CASE WHEN d.rn % 4 = 0 THEN 'FAILED' WHEN d.rn % 4 = 1 THEN 'SUCCESS' WHEN d.rn % 4 = 2 THEN 'RUNNING' ELSE 'WAITING' END,
  d.queue_code,
  d.worker_group,
  5,
  'ui2p-dedup-' || to_char(CURRENT_DATE, 'YYYYMMDD') || '-' || d.rn,
  md5('ui2p-trace-' || d.rn),
  now() - ((25 - d.rn) || ' minutes')::interval,
  CASE WHEN d.rn % 4 IN (0, 1) THEN now() - ((20 - d.rn) || ' minutes')::interval ELSE NULL END,
  4,
  CASE WHEN d.rn % 4 = 1 THEN 4 ELSE 2 END,
  CASE WHEN d.rn % 4 = 0 THEN 2 ELSE 0 END
FROM defs d;

-- 7. 作业任务与步骤实例（20 条，包含 &quot; 转义实体报错以校验解码）
WITH insts AS (
  SELECT id, biz_date, row_number() OVER (ORDER BY id) AS rn
  FROM batch.job_instance
  WHERE tenant_id = 'ui_audit_2p'
),
inserted_tasks AS (
  INSERT INTO batch.job_task (
    tenant_id, job_instance_id, job_instance_biz_date, task_seq, task_status
  )
  SELECT
    'ui_audit_2p',
    i.id,
    i.biz_date,
    1,
    CASE WHEN i.rn % 4 = 0 THEN 'FAILED' WHEN i.rn % 4 = 1 THEN 'SUCCESS' ELSE 'RUNNING' END
  FROM insts i
  RETURNING id, job_instance_id
)
INSERT INTO batch.job_step_instance (
  tenant_id, job_instance_id, job_task_id, step_code, step_type, step_status,
  retry_count, error_code, error_message, started_at, finished_at
)
SELECT
  'ui_audit_2p',
  t.job_instance_id,
  t.id,
  'STEP_VALIDATE_' || lpad(i.rn::text, 2, '0'),
  CASE WHEN i.rn % 2 = 0 THEN 'SQL_ATOMIC' ELSE 'FILE_EXPORT' END,
  CASE WHEN i.rn % 4 = 0 THEN 'FAILED' WHEN i.rn % 4 = 1 THEN 'SUCCESS' ELSE 'RUNNING' END,
  i.rn % 3,
  CASE WHEN i.rn % 4 = 0 THEN 'EXPORT_GENERATE_FAILED' ELSE NULL END,
  CASE WHEN i.rn % 4 = 0 THEN 'bad SQL grammar [SELECT 1 FROM biz.customer WHERE base.&quot;id&quot; IS NULL LIMIT 1]' ELSE NULL END,
  now() - ((25 - i.rn) || ' minutes')::interval,
  CASE WHEN i.rn % 4 IN (0, 1) THEN now() - ((22 - i.rn) || ' minutes')::interval ELSE NULL END
FROM inserted_tasks t
JOIN insts i ON i.id = t.job_instance_id;

-- 8. 工作流定义（20 条，供工作流定义页与触发器页满载 2 页）
INSERT INTO batch.workflow_definition (
  tenant_id, workflow_code, workflow_name, workflow_type, version, enabled,
  schedule_type, schedule_expr, timezone, schedule_enabled, description, created_by
)
SELECT
  'ui_audit_2p',
  'UI2P_WF_PIPELINE_' || lpad(i::text, 2, '0'),
  '日终清算工作流 ' || lpad(i::text, 2, '0'),
  'DAG',
  1,
  true,
  CASE WHEN i % 2 = 0 THEN 'CRON' ELSE 'FIXED_RATE' END,
  CASE WHEN i % 2 = 0 THEN '0 0 ' || (i % 24) || ' * * ?' ELSE '300' END,
  'Asia/Shanghai',
  (i % 3 = 0),
  'UI 双页验收工作流 #' || i,
  'admin'
FROM generate_series(1, 20) AS g(i);

-- 9. 工作流运行（20 条）
WITH wfs AS (
  SELECT id, row_number() OVER (ORDER BY id) AS rn
  FROM batch.workflow_definition
  WHERE tenant_id = 'ui_audit_2p'
)
INSERT INTO batch.workflow_run (
  tenant_id, workflow_definition_id, biz_date, run_status, current_node_code, trace_id, started_at, finished_at
)
SELECT
  'ui_audit_2p',
  w.id,
  CURRENT_DATE,
  CASE WHEN w.rn % 4 = 0 THEN 'FAILED' WHEN w.rn % 4 = 1 THEN 'SUCCESS' WHEN w.rn % 4 = 2 THEN 'RUNNING' ELSE 'PAUSED' END,
  'NODE_STEP_' || lpad(w.rn::text, 2, '0'),
  md5('ui2p-wf-trace-' || w.rn),
  now() - ((30 - w.rn) || ' minutes')::interval,
  CASE WHEN w.rn % 4 IN (0, 1) THEN now() - ((24 - w.rn) || ' minutes')::interval ELSE NULL END
FROM wfs w;

-- 10. 文件模板（20 条）
INSERT INTO batch.file_template_config (
  tenant_id, template_code, template_name, template_type, biz_type, file_format_type, enabled, created_by
)
SELECT
  'ui_audit_2p',
  'UI2P_TPL_CUSTOMER_' || lpad(i::text, 2, '0'),
  '客户对账文件模板 ' || lpad(i::text, 2, '0'),
  CASE WHEN i % 2 = 0 THEN 'IMPORT' ELSE 'EXPORT' END,
  'CUSTOMER_SETTLEMENT',
  CASE WHEN i % 3 = 0 THEN 'DELIMITED' WHEN i % 3 = 1 THEN 'FIXED_WIDTH' ELSE 'JSON' END,
  true,
  'admin'
FROM generate_series(1, 20) AS g(i);

-- 11. 文件通道（20 条）
INSERT INTO batch.file_channel_config (
  tenant_id, channel_code, channel_name, channel_type, target_endpoint, auth_type, config_json, enabled
)
SELECT
  'ui_audit_2p',
  'UI2P_CH_SFTP_' || lpad(i::text, 2, '0'),
  '清分外发通道 ' || lpad(i::text, 2, '0'),
  CASE WHEN i % 2 = 0 THEN 'LOCAL' ELSE 'SFTP' END,
  '/data/archive/ui2p_' || lpad(i::text, 2, '0'),
  'NONE',
  jsonb_build_object('baseDir', '/data/archive/ui2p_' || i),
  true
FROM generate_series(1, 20) AS g(i);

-- 12. 文件记录（20 条）
INSERT INTO batch.file_record (
  tenant_id, file_code, biz_type, file_category, file_name, original_file_name, file_ext,
  file_format_type, file_size_bytes, storage_type, storage_path, source_type, file_status, biz_date, trace_id
)
SELECT
  'ui_audit_2p',
  'UI2P_FILE_' || lpad(i::text, 2, '0'),
  'CUSTOMER_SETTLEMENT',
  CASE WHEN i % 2 = 0 THEN 'INPUT' ELSE 'OUTPUT' END,
  'ui2p_settlement_' || to_char(CURRENT_DATE, 'YYYYMMDD') || '_' || lpad(i::text, 2, '0') || '.csv',
  'ui2p_settlement_' || lpad(i::text, 2, '0') || '.csv',
  'csv',
  'DELIMITED',
  10240 * i,
  'LOCAL',
  '/data/ui2p/file_' || i || '.csv',
  'SFTP',
  CASE WHEN i % 4 = 0 THEN 'FAILED' WHEN i % 4 = 1 THEN 'DISPATCHED' ELSE 'VALIDATED' END,
  CURRENT_DATE,
  md5('ui2p-file-trace-' || i)
FROM generate_series(1, 20) AS g(i);

-- 13. 告警事件（20 条）
INSERT INTO batch.alert_event (
  tenant_id, service_name, alert_type, severity, title, detail_json, dedup_fingerprint,
  occurrence_count, first_seen_at, last_seen_at, trace_id, status
)
SELECT
  'ui_audit_2p',
  'batch-scheduler',
  CASE WHEN i % 3 = 0 THEN 'JOB_EXECUTION_FAILED' WHEN i % 3 = 1 THEN 'SLA_BREACHED' ELSE 'DEAD_LETTER_CREATED' END,
  CASE WHEN i % 3 = 0 THEN 'CRITICAL' WHEN i % 3 = 1 THEN 'WARN' ELSE 'INFO' END,
  'UI验收告警：清算作业分区执行失败 #' || lpad(i::text, 2, '0'),
  jsonb_build_object('jobCode', 'UI2P_JOB_SETTLEMENT_' || lpad(i::text, 2, '0'), 'partition', i),
  'ui2p-alert-fp-' || i,
  i,
  now() - ((30 - i) || ' minutes')::interval,
  now() - ((20 - i) || ' minutes')::interval,
  md5('ui2p-alert-trace-' || i),
  CASE WHEN i % 3 = 0 THEN 'OPEN' WHEN i % 3 = 1 THEN 'ACKED' ELSE 'CLOSED' END
FROM generate_series(1, 20) AS g(i);

-- 14. 死信任务（20 条，含长报错与 &quot; 实体转义）
INSERT INTO batch.dead_letter_task (
  tenant_id, source_type, source_id, dead_letter_reason, replay_status, replay_count, trace_id
)
SELECT
  'ui_audit_2p',
  CASE WHEN i % 2 = 0 THEN 'JOB_PARTITION' ELSE 'FILE_DISPATCH' END,
  700000 + i,
  'EXPORT_GENERATE_FAILED: PreparedStatementCallback; bad SQL grammar [SELECT 1 FROM biz.customer_account WHERE tenant_id = ? AND base.&quot;id&quot; IS NULL LIMIT 1] #' || i,
  CASE WHEN i % 3 = 0 THEN 'NEW' WHEN i % 3 = 1 THEN 'SUCCESS' ELSE 'GIVE_UP' END,
  i % 3,
  md5('ui2p-dlq-trace-' || i)
FROM generate_series(1, 20) AS g(i);

-- 15. 配置变更日志（20 条，含长配置键 + JSON 变更摘要）
INSERT INTO batch.config_change_log (
  tenant_id, config_type, config_key, version_no, change_action, change_result,
  operator_type, operator_id, trace_id, change_summary
)
SELECT
  'ui_audit_2p',
  CASE WHEN i % 3 = 0 THEN 'RESOURCE_QUEUE' WHEN i % 3 = 1 THEN 'JOB_DEFINITION' ELSE 'BATCH_WINDOW' END,
  'ui2p_release_long_config_key_settlement_' || lpad(i::text, 2, '0'),
  i,
  CASE WHEN i % 3 = 0 THEN 'CREATE' WHEN i % 3 = 1 THEN 'PUBLISH' ELSE 'APPROVE' END,
  CASE WHEN i % 5 = 0 THEN 'FAILED' ELSE 'SUCCESS' END,
  'API',
  'admin',
  md5('ui2p-cfg-trace-' || i),
  jsonb_build_object('maxRunningJobs', 10 + i, 'enabled', true)
FROM generate_series(1, 20) AS g(i);

-- 16. 操作审计（20 条）
INSERT INTO batch.console_operation_audit (
  tenant_id, aggregate_type, aggregate_id, action, operator_id, operator_role, result, trace_id, params
)
SELECT
  'ui_audit_2p',
  CASE WHEN i % 2 = 0 THEN 'JOB_DEFINITION' ELSE 'RESOURCE_QUEUE' END,
  'UI2P_RES_' || lpad(i::text, 2, '0'),
  CASE WHEN i % 3 = 0 THEN 'UPDATE' WHEN i % 3 = 1 THEN 'TRIGGER' ELSE 'ENABLE' END,
  'admin',
  'ROLE_ADMIN',
  CASE WHEN i % 6 = 0 THEN 'FAILED' ELSE 'SUCCESS' END,
  md5('ui2p-audit-trace-' || i),
  jsonb_build_object('reason', 'ui-2page-audit-' || i)
FROM generate_series(1, 20) AS g(i);

-- 17. 通知渠道（20 条）
INSERT INTO batch.notification_channel (
  tenant_id, channel_code, channel_name, channel_type, config_json, enabled, created_by
)
SELECT
  'ui_audit_2p',
  'ui2p_notify_' || lpad(i::text, 2, '0'),
  '值班告警渠道 ' || lpad(i::text, 2, '0'),
  CASE WHEN i % 3 = 0 THEN 'WEBHOOK' WHEN i % 3 = 1 THEN 'EMAIL' ELSE 'DINGTALK' END,
  jsonb_build_object('endpoint', 'https://hooks.example.internal/ui2p/' || i),
  true,
  'admin'
FROM generate_series(1, 20) AS g(i);

COMMIT;
