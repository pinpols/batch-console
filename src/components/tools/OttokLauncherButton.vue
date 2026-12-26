<template>
  <el-tooltip :content="t('ottok.launcherTooltip')" :trigger-keys="[]" placement="bottom">
    <button
      type="button"
      class="icon-button header-icon"
      :aria-label="t('ottok.launcherTooltip')"
      @click="open = true"
    >
      <HardDriveDownload :size="16" aria-hidden="true" />
    </button>
  </el-tooltip>

  <el-dialog
    v-model="open"
    :title="t('ottok.dialogTitle')"
    width="520px"
    append-to-body
    destroy-on-close
  >
    <div class="ottok-dialog">
      <p class="ottok-dialog__desc">{{ t('ottok.dialogDesc') }}</p>

      <div class="ottok-dialog__card">
        <div class="ottok-dialog__card-title">{{ t('ottok.launchTitle') }}</div>
        <p class="ottok-dialog__card-desc">{{ t('ottok.launchDesc') }}</p>
        <div class="ottok-dialog__actions">
          <el-button type="primary" @click="handleLaunch">
            <ExternalLink :size="14" class="ottok-dialog__btn-icon" aria-hidden="true" />
            {{ t('ottok.launchBtn') }}
          </el-button>
          <span class="ottok-dialog__hint">{{ t('ottok.launchFallbackHint') }}</span>
        </div>
      </div>

      <div class="ottok-dialog__card">
        <div class="ottok-dialog__card-title">
          {{ t('ottok.downloadTitle') }}
          <el-tag size="small" effect="plain">{{ recommendedOsLabel }}</el-tag>
        </div>
        <p class="ottok-dialog__card-desc">{{ t('ottok.downloadDesc') }}</p>
        <div class="ottok-dialog__actions">
          <el-button @click="handleOpenReleases">
            <Download :size="14" class="ottok-dialog__btn-icon" aria-hidden="true" />
            {{ t('ottok.downloadBtn') }}
          </el-button>
          <el-button v-if="clientOs === 'macos'" text type="primary" @click="copyMacTip">
            {{ copiedMac ? t('ottok.copied') : t('ottok.copyMacCmd') }}
          </el-button>
        </div>
      </div>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue'
  import { useI18n } from 'vue-i18n'
  import { Download, ExternalLink, HardDriveDownload } from '@lucide/vue'
  import { detectClientOs, getOttokDownloadUrl, launchOttokDeepLink } from '@/utils/ottokLink'

  const { t } = useI18n({ useScope: 'global' })
  const open = ref(false)
  const copiedMac = ref(false)
  const clientOs = detectClientOs()

  const recommendedOsLabel = computed(() => {
    if (clientOs === 'macos') return 'macOS (Apple Silicon / Intel)'
    if (clientOs === 'windows') return 'Windows x64'
    return 'Linux x64'
  })

  function handleLaunch() {
    launchOttokDeepLink('open')
  }

  function handleOpenReleases() {
    window.open(getOttokDownloadUrl(), '_blank', 'noopener,noreferrer')
  }

  async function copyMacTip() {
    try {
      await navigator.clipboard.writeText('xattr -cr /Applications/OttoK.app')
      copiedMac.value = true
      window.setTimeout(() => {
        copiedMac.value = false
      }, 1500)
    } catch {
      // 忽略受限剪贴板异常
    }
  }
</script>

<style scoped>
  .ottok-dialog {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .ottok-dialog__desc {
    margin: 0;
    font-size: 13px;
    line-height: 1.6;
    color: var(--color-text-secondary);
  }

  .ottok-dialog__card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 14px;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-sm, 8px);
    background: var(--color-bg-subtle);
  }

  .ottok-dialog__card-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    font-weight: 600;
    color: var(--color-text-primary);
  }

  .ottok-dialog__card-desc {
    margin: 0;
    font-size: 12px;
    line-height: 1.5;
    color: var(--color-text-secondary);
  }

  .ottok-dialog__actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 2px;
  }

  .ottok-dialog__btn-icon {
    margin-right: 5px;
  }

  .ottok-dialog__hint {
    font-size: 12px;
    color: var(--color-text-secondary);
  }
</style>
