# UI quality

Things that have gone wrong in this interface before. Each is easy to miss in code, so check them in the rendered page, in both themes.

## Text

- Do not mix font size or family across a horizontal line, unless the text is visually contained in a component like a button or badge.
- Distinguish kinds with color, not font style, size, or family.
- Do not use `title` attributes as tooltips.
- UI copy should be direct, uncomplicated, and use familiar terminology.
- Do not write instructions for standard interactions (e.g. "click to select"). The cursor and hover styles already say what is interactive.
- Marks (icons, dots) should be aligned with neighbouring text.
- Text that can change should never move or resize the elements beside it on the same line.
- Long, "unbreakable" strings (e.g. URLs, IDs) should never overflow their container and/or cause an unexpected horizontal scrollbar.

## Basic controls

- Styling a native control (border, background, `appearance`) removes the browser's own inner spacing. Check the spacing inside every styled control, e.g. a select's caret needs a gap from the edge of the element.
- Anything that does something when clicked should use the pointer cursor. Anything else should not.
- Placing a control in a row, header, or toolbar should not make that container taller.

## Tables

- Rows should never be visible above or through a sticky header as they scroll under it.
- A sticky header should keep its bottom border while stuck, and show only one border there.
- Within a table body, do not use font size to set heading or group rows apart from the rows under them.
- Rows in a table should share one height. Cell content (controls, badges, wrapped text) should not make some rows taller than others.
- Column widths should not change when the set of visible rows changes, e.g. on filter, sort, or expand.
- Content in a group heading row should stay within the table's columns, with each value under the column it belongs to.
- Controls that act on the whole table (filters, toggles) should sit outside the table, not be repeated in its rows.
- Tables on different pages should share the same structure and styles.

## Pages and navigation

- Navigation and lists should be designed for many items, not only for the few that exist now.
- Every segment of a breadcrumb should link to its own page.
- Do not repeat information that is already visible elsewhere on the page, e.g. a title already shown in the navigation bar.
- The page as a whole should not scroll or overscroll. Only the content regions inside it scroll.

## Hover and selection

- Selection and hover styles must be visually distinct.
- Content that appears on hover or selection should not move or realign what was already shown.
- Hovering another item should not hide or replace the styling of the selected item.
- Where selecting is optional (e.g. highlighting a graph node), clicking the selected item should clear the selection.
- A hover highlight should not flicker off and on as the pointer moves between closely packed targets, e.g. across the small gaps between graph nodes.

## Project specific

- File paths include extensions.
- In a graph, it must be easy to see where each edge runs and which nodes it joins. Edges need room from node boxes and from each other, and should not look like node borders.

## StyleX

- A `:hover` condition outranks an attribute condition such as `:is([data-disabled])` on the same property. Where the attribute should win, nest it inside the `:hover` condition, as `Button` does.
- A style cannot select a descendant. Style each element directly, by passing it its own style.
- Property names and values are not type checked. Only style keys and token names are.
- `defineConsts` and `defineVars` only work as named exports of a `*.stylex.ts` file.
