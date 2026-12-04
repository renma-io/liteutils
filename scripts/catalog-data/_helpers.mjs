/** Small constructors so each drawer config reads like a form, not a schema. */

export const numberField = (id, label, defaultValue, extra = {}) => ({
  id,
  type: "number",
  label,
  defaultValue: String(defaultValue),
  ...extra,
})

export const textField = (id, label, defaultValue = "", extra = {}) => ({
  id,
  type: "text",
  label,
  defaultValue,
  ...extra,
})

export const textareaField = (id, label, defaultValue = "", extra = {}) => ({
  id,
  type: "textarea",
  label,
  defaultValue,
  ...extra,
})

export const selectField = (id, label, defaultValue, options, extra = {}) => ({
  id,
  type: "select",
  label,
  defaultValue,
  options,
  ...extra,
})

export const checkboxField = (id, label, defaultValue = false, extra = {}) => ({
  id,
  type: "checkbox",
  label,
  defaultValue: String(defaultValue),
  ...extra,
})

export const colorField = (id, label, defaultValue, extra = {}) => ({
  id,
  type: "color",
  label,
  defaultValue,
  ...extra,
})

export const rangeField = (id, label, defaultValue, min, max, step = 1, extra = {}) => ({
  id,
  type: "range",
  label,
  defaultValue: String(defaultValue),
  min,
  max,
  step,
  ...extra,
})

export const options = (...pairs) =>
  pairs.map(([value, label]) => ({ value, label }))
