import { RESOURCE_CODE_PATTERN } from '@/utils/resourceCode'

type ValidationMessage = (
  key: 'fileTemplateList.validationRequired' | 'fileTemplateList.validationCodeFormat',
  label: string,
) => string

export function optionalText(value: string): string | undefined {
  const text = value.trim()
  return text ? text : undefined
}

export function createFileTemplateValidation(message: ValidationMessage) {
  function requireText(value: string, label: string): string {
    const text = value.trim()
    if (!text) throw new Error(message('fileTemplateList.validationRequired', label))
    return text
  }

  function requireCode(value: string, label: string): string {
    const text = requireText(value, label)
    if (!RESOURCE_CODE_PATTERN.test(text)) {
      throw new Error(message('fileTemplateList.validationCodeFormat', label))
    }
    return text
  }

  return { requireText, requireCode }
}
