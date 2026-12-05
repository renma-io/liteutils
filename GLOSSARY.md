# Liteutils

A local-first collection of browser tools. Every tool runs in the visitor's tab
and nothing is uploaded.

## Catalog

**Tool page**:
One public page at `/tools/<slug>` that does one recognisable job ("Merge PDF").
It is what search, the sidebar and the sitemap list.
_Avoid_: Tool (when you mean the page), entry, listing

**Implementation**:
The code, fields and layout that one or more tool pages share.
_Avoid_: Engine, module, tool (when you mean the code)

**Preset**:
The catalog record behind a tool page: its slug, name, copy, category, and the
field values it starts with or locks for its implementation.
_Avoid_: Variant, alias, mode

**Locked value**:
A field value a preset fixes and hides, so a narrow page does not show a wider
implementation's switch.
_Avoid_: Hidden field, constant

**Category**:
A plain-language group of tool pages, of any size, shown in the sidebar. A tool
page has one primary category and may also appear in others.
_Avoid_: Drawer (legacy term), section, folder

**Legacy tool**:
A tool page still served by the pre-2027 single-workbench contract until its
implementation is ported.

## Kinds

**Kind**:
The runtime shape of an implementation: compute, job or workspace.
_Avoid_: Archetype, family, template

**Compute tool**:
An implementation whose answer depends only on its field values and appears
the moment they change.
_Avoid_: Calculator (too narrow), generator, text transform

**Job tool**:
An implementation that turns staged files into new files, with progress and a
way to cancel.
_Avoid_: Pipeline tool, file tool, converter

**Workspace tool**:
An implementation that is an interactive editor the visitor works inside, such
as a photo editor or page organizer.
_Avoid_: Studio (unless it is the product name), app

## Results

**Field**:
One labelled input of an implementation, with a type, a default and limits.
_Avoid_: Option, param, control

**Result**:
What a tool produces for the current field values or files: an ordered set of
blocks and an optional primary text.
_Avoid_: Receipt, output (when you mean the whole thing)

**Block**:
One typed piece of a result (a metric, table, chart, code sample, file and so
on), shown in the form that fits it.
_Avoid_: Widget, card, section

**Primary text**:
The single text value a result offers for Copy and for the next step of a
recipe.

**Action**:
An on-demand operation offered next to a result, such as Download PDF.

## Workspace features

**Desk**:
The visitor's persistent local shelf of files that every tool can pick from.

**Stack**:
One tool page or one recipe applied to many inputs, tracked per input, run in
the background by the stack queue and kept on the device until cleared.
_Avoid_: Batch (as a noun), queue (when you mean one stack)

**Stack tray**:
The pill in the status line that shows running stacks on every page.

**Recipe**:
A saved, ordered chain of tool pages with their values. Each step's output
items feed the next. A recipe runs like a tool of its own.
_Avoid_: Workflow, pipeline, macro

**Built-in recipe**:
A recipe that ships from `packages/recipes`, with its own public page.

**Recipe option**:
A step field a recipe asks for on every run ("ask on run").

**Chain session**:
The steps a visitor has chained with **Then →** in one tab, before they are
saved as a recipe.

**Port**:
What an implementation takes or gives in a chain: nothing, text of some
formats, or files of some kinds (one or many).
_Avoid_: Type, signature

**Item**:
One value flowing between steps: a text or a file, with a path and the stack
input it came from.

**Plan**:
The planner's check of a chain: per step, the mode and any adapter, or the
issues that stop it running.

**Each / all**:
A step's mode. _Each_ runs once per item. _All_ runs once on every item
together (merge).
_Avoid_: Map/reduce, fan-out (in UI copy)

**Sample**:
A file the browser synthesises so a job tool can be tried without one's own
file.

**Universal drop**:
The home-page drop target that identifies a dropped file and suggests the tool
pages that accept it.
_Avoid_: Magic drop, smart upload

## Shell

**Shell**:
The persistent frame around every page: sidebar, tool header, status line.
_Avoid_: Chrome, layout, frame

**Status line**:
The one-line strip at the bottom of a tool page that reports what the tool is
doing and carries the single privacy statement.
_Avoid_: Footer, status bar (in copy)
