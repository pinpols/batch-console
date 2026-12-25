#!/usr/bin/env bash
# 用途：幂等灌入或清理专用 UI 双页满载验收租户 `ui_audit_2p`（每张核心业务表 20 行 = 2 页满载）
# 用法：
#   bash scripts/local/seed-ui-2page-fixture.sh          # 灌入 20 行/表
#   bash scripts/local/seed-ui-2page-fixture.sh --clean  # 测完彻底清理 ui_audit_2p
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CONTAINER="${PG_CONTAINER:-batch-postgres-primary}"
PG_USER="${PG_USER:-batch_user}"
PG_DB="${PG_DB:-batch_platform}"

if [[ "${1:-}" == "--clean" ]]; then
  echo "[seed-ui-2page] 正在清理测试租户 ui_audit_2p 及其全部业务数据..."
  docker exec -i "$CONTAINER" psql -v ON_ERROR_STOP=1 -U "$PG_USER" -d "$PG_DB" <<'SQL' >/dev/null
BEGIN;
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
DELETE FROM batch.batch_day_catchup_control WHERE tenant_id = 'ui_audit_2p';
DELETE FROM batch.resource_queue WHERE tenant_id = 'ui_audit_2p';
DELETE FROM batch.batch_window WHERE tenant_id = 'ui_audit_2p';
DELETE FROM batch.business_calendar WHERE tenant_id = 'ui_audit_2p';
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT table_name
    FROM information_schema.columns
    WHERE table_schema = 'batch'
      AND column_name = 'tenant_id'
      AND table_name <> 'tenant'
    ORDER BY table_name
  LOOP
    EXECUTE format('DELETE FROM batch.%I WHERE tenant_id = %L', r.table_name, 'ui_audit_2p');
  END LOOP;
END $$;
DELETE FROM batch.tenant WHERE tenant_id = 'ui_audit_2p';
COMMIT;
SQL
  echo "[seed-ui-2page] 清理完成：ui_audit_2p 已从 ${PG_DB} 彻底移除。"
  exit 0
fi

echo "[seed-ui-2page] 正在向 ${CONTAINER}/${PG_DB} 灌入租户 ui_audit_2p（每表 20 行）..."
docker exec -i "$CONTAINER" psql -v ON_ERROR_STOP=1 -U "$PG_USER" -d "$PG_DB" < "${SCRIPT_DIR}/seed-ui-2page-fixture.sql" >/dev/null

echo "[seed-ui-2page] 核对各核心表行数："
docker exec "$CONTAINER" psql -U "$PG_USER" -d "$PG_DB" -c "
SELECT 'resource_queue' AS tbl, count(*) FROM batch.resource_queue WHERE tenant_id='ui_audit_2p'
UNION ALL SELECT 'batch_window', count(*) FROM batch.batch_window WHERE tenant_id='ui_audit_2p'
UNION ALL SELECT 'business_calendar', count(*) FROM batch.business_calendar WHERE tenant_id='ui_audit_2p'
UNION ALL SELECT 'job_definition', count(*) FROM batch.job_definition WHERE tenant_id='ui_audit_2p'
UNION ALL SELECT 'job_instance', count(*) FROM batch.job_instance WHERE tenant_id='ui_audit_2p'
UNION ALL SELECT 'job_step_instance', count(*) FROM batch.job_step_instance WHERE tenant_id='ui_audit_2p'
UNION ALL SELECT 'workflow_definition', count(*) FROM batch.workflow_definition WHERE tenant_id='ui_audit_2p'
UNION ALL SELECT 'workflow_run', count(*) FROM batch.workflow_run WHERE tenant_id='ui_audit_2p'
UNION ALL SELECT 'file_template_config', count(*) FROM batch.file_template_config WHERE tenant_id='ui_audit_2p'
UNION ALL SELECT 'file_channel_config', count(*) FROM batch.file_channel_config WHERE tenant_id='ui_audit_2p'
UNION ALL SELECT 'file_record', count(*) FROM batch.file_record WHERE tenant_id='ui_audit_2p'
UNION ALL SELECT 'alert_event', count(*) FROM batch.alert_event WHERE tenant_id='ui_audit_2p'
UNION ALL SELECT 'dead_letter_task', count(*) FROM batch.dead_letter_task WHERE tenant_id='ui_audit_2p'
UNION ALL SELECT 'config_change_log', count(*) FROM batch.config_change_log WHERE tenant_id='ui_audit_2p'
UNION ALL SELECT 'console_operation_audit', count(*) FROM batch.console_operation_audit WHERE tenant_id='ui_audit_2p'
UNION ALL SELECT 'notification_channel', count(*) FROM batch.notification_channel WHERE tenant_id='ui_audit_2p';
"
echo "[seed-ui-2page] 完成。"
