---
name: effect-ui-components
description: How to build UI in this repository. Use before writing any new interactive component or control, so it is built on effect/ui headless components when a suitable one exists, and on ui-sdk.dev only when none does.
---

# Building UI in Liteutils

The app is built with `effect/ui` (`Html.component`, `UiSchema`, `Command`,
`Subscription`) and the headless kit in `effect/ui/kit`. The kit already has
most of what a tool page needs; a hand-rolled control is the last resort.

## Decision order

1. **Use a headless component from `effect/ui/kit`.**
   - Import from `effect/ui/kit`: `import { Button, Field, Input, Slider } from "effect/ui/kit"`.
   - Read the component's doc comment before using it: it lists the anatomy,
     props, events, data attributes and a worked example. The source lives in
     `node_modules/.pnpm/effect@4.2.0/node_modules/effect/src/ui/kit/<Name>.ts`.
   - Draw the markup yourself with the component's parts; the kit owns
     behaviour, ARIA, keyboard support and state.
2. **If no suitable kit component exists, use https://ui-sdk.dev/**.
   - Check the site for the component and its API before writing it.
   - Keep the result in a small module with the same shape as the kit
     components (props in, events out, no hidden global state).
3. **Only then write it by hand**, and keep it a plain view function with no
   hidden state if possible. A native element (a `<textarea>`, a colour
   swatch) is fine when the kit has no component for it; compose it inside a
   kit `Field` rather than inventing a new labelled-control pattern.

## Kit inventory (effect/ui)

Form and input: `Field`, `Fieldset`, `Form`, `Input`, `NumberField`,
`Checkbox`, `CheckboxGroup`, `RadioGroup`, `Select`, `Combobox`, `Autocomplete`,
`Slider`, `Switch`, `Toggle`, `ToggleGroup`, `FileDrop`, `DateField`,
`DatePicker`, `TimeField`, `Calendar`, `RangeCalendar`, `OTPField`.

Layout and navigation: `Accordion`, `Collapsible`, `Tabs`, `Toolbar`,
`Separator`, `ScrollArea`, `Drawer`, `Dialog`, `AlertDialog`, `Popover`,
`Tooltip`, `PreviewCard`, `Menu`, `Menubar`, `ContextMenu`, `NavigationMenu`,
`NavigationLinks`, `SortableList`, `VirtualList`, `VirtualGrid`,
`DirectionProvider`.

Feedback and data: `Progress`, `Meter`, `Toast`, `Toaster`, `Avatar`.

Icon and buttons: `Button`.

The `Html` host also ships `HtmlSubscription` for document/window events,
shortcuts, key sequences, media queries, visibility, connectivity and
animation frames. Use it instead of adding global listeners.

## Conventions in this repository

- Components live in `apps/web/src/` and are plain functions or
  `Html.component` values; no React.
- Messages are `UiSchema.TaggedEnum`; state lives in the component `Model`.
- Every interactive control needs a name: a `Field` label, `aria-label`, or a
  visible `<label>`.
- Prefer a kit part's event (`onUpdate`, `onEmit`, `onToggle`) over a raw
  element listener.
- Keep focus styles: the app relies on the global `:focus-visible` ring.

## Example

A labelled slider with the kit:

```ts
import { Field, Slider } from "effect/ui/kit"

Field(h, {
  view: (field) =>
    field.root(h.div).children(
      field.label(h.label).children("Quality"),
      Slider(h, {
        props: { value: quality, min: 1, max: 100 },
        onEmit: {
          Moved: ({ value }) => Message.QualityChanged({ value }),
          Committed: () => undefined,
        },
        view: (slider) =>
          slider.root(field.group(h.div)).children(
            slider.control(h.div).children(
              slider.track(h.div).children(slider.indicator(h.div)),
              slider.thumb({
                element: h.div,
                input: field.member(h.input),
              }),
            ),
          ),
      }),
    ),
})
```
