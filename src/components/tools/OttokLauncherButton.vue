<template>
  <el-tooltip
    v-if="!hideTrigger"
    :content="t('ottok.launcherTooltip')"
    :trigger-keys="[]"
    placement="bottom"
  >
    <button
      type="button"
      class="ottok-launcher__btn"
      :aria-label="t('ottok.launcherTooltip')"
      @click="open = true"
    >
      <HardDriveDownload :size="15" class="ottok-launcher__icon" aria-hidden="true" />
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
          <el-button
            type="primary"
            class="ottok-dialog__action-btn"
            :loading="launching"
            @click="handleLaunch"
          >
            <ExternalLink
              v-if="!launching"
              :size="14"
              class="ottok-dialog__btn-icon"
              aria-hidden="true"
            />
            {{ launching ? t('ottok.launchingBtn') : t('ottok.launchBtn') }}
          </el-button>
          <span
            class="ottok-dialog__hint"
            :class="{ 'ottok-dialog__hint--warn': launchNotDetected }"
          >
            {{ launchNotDetected ? t('ottok.launchNotDetected') : t('ottok.launchFallbackHint') }}
          </span>
        </div>
      </div>

      <div class="ottok-dialog__card">
        <div class="ottok-dialog__card-title">
          {{ t('ottok.downloadTitle') }}
          <el-tag size="small" effect="plain">{{ recommendedOsLabel }}</el-tag>
        </div>
        <p class="ottok-dialog__card-desc">{{ t('ottok.downloadDesc') }}</p>
        <div class="ottok-dialog__actions">
          <el-button
            class="ottok-dialog__action-btn"
            :loading="downloading"
            @click="handleDownload"
          >
            <Download
              v-if="!downloading"
              :size="14"
              class="ottok-dialog__btn-icon"
              aria-hidden="true"
            />
            {{ downloading ? t('ottok.downloadingBtn') : t('ottok.downloadBtn') }}
          </el-button>
          <div class="ottok-dialog__secondary-group">
            <el-button
              v-if="clientOs === 'macos'"
              text
              type="primary"
              class="ottok-dialog__secondary-btn"
              @click="copyMacTip"
            >
              {{ copiedMac ? t('ottok.copied') : t('ottok.copyMacCmd') }}
            </el-button>
            <el-button
              text
              type="info"
              class="ottok-dialog__secondary-btn"
              @click="handleOpenReleases"
            >
              {{ t('ottok.viewAllReleases') }}
            </el-button>
          </div>
        </div>
      </div>
    </div>
  </el-dialog>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, ref, watch } from 'vue'
  import { ElMessage } from 'element-plus'
  import { useI18n } from 'vue-i18n'
  import { Download, ExternalLink, HardDriveDownload } from '@lucide/vue'
  import { copyText } from '@/utils/clipboard'
  import {
    detectClientOs,
    getOttokDownloadUrl,
    launchOttokDeepLink,
    resolveOttokDownload,
    triggerOttokDirectDownload,
  } from '@/utils/ottokLink'

  withDefaults(defineProps<{ hideTrigger?: boolean }>(), { hideTrigger: false })

  const { t } = useI18n({ useScope: 'global' })
  const open = ref(false)
  defineExpose({
    show: () => {
      open.value = true
    },
  })
  const copiedMac = ref(false)
  const launching = ref(false)
  const downloading = ref(false)
  const launchNotDetected = ref(false)
  const clientOs = detectClientOs()

  let launchFallbackTimer: number | null = null
  let copiedMacTimer: number | null = null
  let cleanupLaunchListeners: (() => void) | null = null

  const recommendedOsLabel = computed(() => {
    if (clientOs === 'macos') return 'macOS (Apple Silicon / Intel)'
    if (clientOs === 'windows') return 'Windows x64'
    return 'Linux x64'
  })

  function clearLaunchWatch() {
    if (launchFallbackTimer !== null) {
      window.clearTimeout(launchFallbackTimer)
      launchFallbackTimer = null
    }
    if (cleanupLaunchListeners) {
      cleanupLaunchListeners()
      cleanupLaunchListeners = null
    }
  }

  function handleLaunch() {
    clearLaunchWatch()
    launching.value = true
    launchNotDetected.value = false

    let appOpened = false
    const markOpened = () => {
      appOpened = true
      launching.value = false
      clearLaunchWatch()
    }
    const onVisibilityChange = () => {
      if (document.hidden) markOpened()
    }

    window.addEventListener('blur', markOpened, { once: true })
    document.addEventListener('visibilitychange', onVisibilityChange)
    cleanupLaunchListeners = () => {
      window.removeEventListener('blur', markOpened)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }

    launchOttokDeepLink('open')

    // 若浏览器未注册 ottok:// 协议且 1.5s 内未失焦，给出明确提示避免“点了没反应”
    launchFallbackTimer = window.setTimeout(() => {
      clearLaunchWatch()
      launching.value = false
      if (!appOpened && !document.hidden) {
        launchNotDetected.value = true
        ElMessage.warning(t('ottok.launchNotDetected'))
      }
    }, 1500)
  }

  watch(open, (visible) => {
    if (!visible) {
      clearLaunchWatch()
      launching.value = false
      launchNotDetected.value = false
    }
  })

  onBeforeUnmount(() => {
    clearLaunchWatch()
    if (copiedMacTimer !== null) {
      window.clearTimeout(copiedMacTimer)
      copiedMacTimer = null
    }
  })

  async function handleDownload() {
    if (downloading.value) return
    downloading.value = true
    try {
      const resolved = await resolveOttokDownload(clientOs)
      if (resolved.isDirect && resolved.assetName) {
        triggerOttokDirectDownload(resolved.url)
        ElMessage.success(t('ottok.downloadStarted', { file: resolved.assetName }))
      } else {
        window.open(resolved.url, '_blank', 'noopener,noreferrer')
        ElMessage.info(t('ottok.downloadFallbackReleases'))
      }
    } finally {
      downloading.value = false
    }
  }

  function handleOpenReleases() {
    window.open(getOttokDownloadUrl(), '_blank', 'noopener,noreferrer')
  }

  async function copyMacTip() {
    const ok = await copyText('xattr -cr /Applications/OttoK.app')
    if (!ok) {
      ElMessage.error(t('common.copyFailed'))
      return
    }
    copiedMac.value = true
    if (copiedMacTimer !== null) window.clearTimeout(copiedMacTimer)
    copiedMacTimer = window.setTimeout(() => {
      copiedMac.value = false
      copiedMacTimer = null
    }, 1500)
  }
</script>

<style scoped>
  /* 与顶栏 LayoutHeader.css 的 .icon-button / .header-icon 保持完全一致 */
  .ottok-launcher__btn {
    display: inline-grid;
    place-items: center;
    width: var(--control-height-md);
    height: var(--control-height-md);
    min-width: var(--control-height-md);
    padding: 0;
    border: 1px solid var(--color-border-light);
    border-radius: var(--radius-button);
    background: var(--surface-recessed);
    color: var(--color-text-secondary);
    cursor: pointer;
    transition:
      background-color var(--motion-duration-fast) var(--motion-ease-standard),
      border-color var(--motion-duration-fast) var(--motion-ease-standard),
      color var(--motion-duration-fast) var(--motion-ease-standard);
  }

  .ottok-launcher__btn:hover,
  .ottok-launcher__btn:focus-visible {
    color: var(--color-text-primary);
    border-color: var(--color-border);
    background: var(--color-bg-subtle);
  }

  .ottok-launcher__btn:focus-visible {
    outline: 2px solid var(--button-focus-ring);
    outline-offset: 2px;
  }

  .ottok-launcher__btn:not(:disabled):active {
    transform: scale(0.96);
  }

  .ottok-launcher__icon {
    transition: transform var(--motion-collapse-duration) var(--motion-collapse-ease);
  }

  .ottok-launcher__btn:hover .ottok-launcher__icon {
    transform: scale(1.1);
  }

  @media (max-width: 720px) {
    .ottok-launcher__btn {
      width: 28px;
      min-width: 28px;
      height: 28px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .ottok-launcher__btn,
    .ottok-launcher__icon {
      transition: none;
    }

    .ottok-launcher__btn:hover .ottok-launcher__icon,
    .ottok-launcher__btn:not(:disabled):active {
      transform: none;
    }
  }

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
    display: grid;
    grid-template-columns: 168px minmax(0, 1fr);
    align-items: center;
    column-gap: 14px;
    row-gap: 8px;
    margin-top: 2px;
  }

  .ottok-dialog__action-btn {
    width: 100%;
    justify-content: center;
  }

  .ottok-dialog__secondary-group {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
  }

  .ottok-dialog__secondary-btn {
    justify-self: start;
    margin-left: 0;
    padding-inline: 0;
    font-size: 12px;
  }

  .ottok-dialog__btn-icon {
    margin-right: 5px;
    flex-shrink: 0;
  }

  .ottok-dialog__hint {
    font-size: 12px;
    line-height: 1.45;
    color: var(--color-text-secondary);
  }

  .ottok-dialog__hint--warn {
    color: var(--color-warning-text);
  }

  @media (max-width: 520px) {
    .ottok-dialog__actions {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
