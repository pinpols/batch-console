import type { ConsoleFileChannelResponse, ConsoleFileTemplateResponse } from '@/types/console-api'
import { trimmedText } from '@/utils/trimmedText'

export const DEFAULT_FILE_CHARSET = 'UTF-8'

export function createFileTemplateForm() {
  return {
    templateCode: '',
    templateName: '',
    templateType: 'IMPORT',
    bizType: '',
    fileFormatType: 'DELIMITED',
    charset: DEFAULT_FILE_CHARSET,
    targetCharset: DEFAULT_FILE_CHARSET,
    withBom: false,
    delimiter: ',',
    lineSeparator: '\\n',
    fieldMappingsJson: '',
    queryParamSchemaJson: '',
    defaultQuerySql: '',
    enabled: true,
    version: 1,
    description: '',
  }
}

export function createFileChannelForm() {
  return {
    channelCode: '',
    channelName: '',
    channelType: 'SFTP',
    targetEndpoint: '',
    authType: 'NONE',
    configJson: '',
    receiptPolicy: '',
    timeoutSeconds: 30,
    enabled: true,
  }
}

export function filterFileTemplates(
  rows: ConsoleFileTemplateResponse[],
  filters: {
    keyword: string
    templateType: string | undefined
    bizType: string | undefined
    enabled: boolean | null | undefined
  },
): ConsoleFileTemplateResponse[] {
  const k = filters.keyword.trim().toLowerCase()
  const selectedTemplateType = trimmedText(filters.templateType)
  const selectedBizType = trimmedText(filters.bizType)
  return rows.filter((row) => {
    if (k) {
      const searchable = `${row.templateCode} ${row.templateName} ${row.templateType}`.toLowerCase()
      if (!searchable.includes(k)) return false
    }
    if (selectedTemplateType && !row.templateType?.includes(selectedTemplateType)) return false
    if (selectedBizType && !row.bizType?.includes(selectedBizType)) return false
    if (filters.enabled != null && row.enabled !== filters.enabled) return false
    return true
  })
}

export function filterFileChannels(
  rows: ConsoleFileChannelResponse[],
  filters: {
    keyword: string
    channelType: string | undefined
    enabled: boolean | null | undefined
  },
): ConsoleFileChannelResponse[] {
  const k = filters.keyword.trim().toLowerCase()
  return rows.filter((row) => {
    if (k) {
      const searchable =
        `${row.channelCode ?? ''} ${row.channelName ?? ''} ${row.channelType ?? ''}`.toLowerCase()
      if (!searchable.includes(k)) return false
    }
    if (filters.enabled != null && row.enabled !== filters.enabled) return false
    if (filters.channelType && !String(row.channelType ?? '').includes(filters.channelType)) {
      return false
    }
    return true
  })
}
