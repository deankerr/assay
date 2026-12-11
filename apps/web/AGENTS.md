# UI quality

Things that have gone wrong in this interface before. Each is easy to miss in code, so check them in the rendered page, in both themes.

## Text

- **One font and one size per line.** Across a horizontal line, do not mix font sizes or families. Monospace beside sans reads as a larger size. Different text is fine only inside something with a visible edge, such as a badge or a button.
- **One font per cell.** Tell two kinds of text apart with a subtle colour, not a second family.
- **Hierarchy is not a font size.** Mark a heading row with weight, colour, indent or a rule. Items of the same kind are the same size.
- **Kinds get colours.** When one column holds several kinds of thing, colour them apart, or they blend together.
- **Paths keep their extension.**
- **No `title` attributes**, anywhere.
- **A label says what the thing is.** If a name needs explaining, it is the wrong name.

## Basic controls

- **Check the insides of every control once it is styled.** The browser's own spacing goes when a border or background is set. A select's caret needs the same gap from the edge as its text has.
- **Small marks sit on the middle of the text**: dots, swatches, icons.
- **A control never changes the height of what holds it**, and never looks as if it might.

## Tables

- **Sticky header:** it covers the rows that scroll under it, sits flush against what is above it with nothing showing through, keeps its border while stuck, and has exactly one rule beneath it. Scroll the table to check.
- **Rows are one height.** The reader should never wonder whether a row grew.
- **Columns do not move** when a filter or a toggle changes the rows shown. Fix their widths.
- **Every row keeps to the columns.** A heading row's content does not spill into the space of a neighbouring column, and a column means the same thing in every row.
- **Filters and toggles go outside the table**, once, not repeated in its rows.
- **Tables share one scaffold.** Do not restyle a table per page.

## Pages and navigation

- **A pattern has to hold for many items.** A handful of links in a corner does not. Things to open are rows of a list, and each row is the link.
- **What looks like breadcrumbs is breadcrumbs:** every level is a link to its own page.
- **Say a thing once.** The page does not repeat what the bar above it already shows.
- **The page itself does not scroll or overscroll.** Only the content inside it does.

## Hover and selection

- **Selected looks different from hovered**, and stays visible wherever the pointer goes.
- **While something is selected, hovering does not take its place.** Clicking another item moves the selection, and clicking the selected one clears it.
- **No dead gaps between neighbours.** A sliver of nothing between two targets makes the highlight flicker as the pointer crosses it.
- **Lines that run side by side need room** to be told apart.
