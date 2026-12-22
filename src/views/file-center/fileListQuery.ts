export interface FileListQuery {
  tenantId: string
  fileStatus: string
  bizType: string
  fileName: string
  traceId: string
  fileId: string
  startDate: string
  endDate: string
  arrivalToday: boolean
}

export function createFileListQuery(): FileListQuery {
  return {
    tenantId: '',
    fileStatus: '',
    bizType: '',
    fileName: '',
    traceId: '',
    fileId: '',
    startDate: '',
    endDate: '',
    arrivalToday: false,
  }
}
