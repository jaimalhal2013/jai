# PDFly manual browser QA checklist

Use this checklist before marking the editor selection and native-text changes release-ready. These checks require real browser rendering and cannot be replaced by unit tests.

## Test files

Prepare local PDFs containing:
- A normal portrait page with selectable Helvetica/WinAnsi text, a second duplicate text line, an image, a signature, and at least two shapes.
- A page with page rotation set to 90 degrees and another with 270 degrees.
- A page whose CropBox has a non-zero lower-left origin and is smaller than its MediaBox.
- A mixed-size document containing portrait and landscape pages.
- An asymmetric page containing text, a photograph, a visible hyperlink, and AcroForm text/checkbox fields; use an unsigned copy for structural optimization checks.
- A Type 1 font with an explicit WinAnsiEncoding declaration and a separate Type 1 font whose Encoding entry is absent or uses a different encoding.
- A damaged PDF with an intentionally incorrect `startxref` offset, plus a more severely damaged fixture that PDF.js may still partially render.

Keep untouched copies of all fixtures for comparison.

## Merge and navigation

- [ ] Add files in mixed order, use **Sort files A–Z**, and confirm numeric filename ordering is natural (for example, `file 2` before `file 10`); confirm per-file page-range selections stay attached to the correct files.
- [ ] In the page organizer, drag pages to reorder, rotate, duplicate and delete pages; use Undo and Redo repeatedly and confirm each operation restores the expected page order and rotation before exporting.
- [ ] Merge multiple PDFs and images with per-file page ranges, then enable the optional cover page, source-file footers, source bookmarks, and linked table of contents.
- [ ] Merge a PDF containing filled text, multiline, checkbox, dropdown, and radio fields with **Flatten interactive form fields before merging** enabled; verify values and widget appearances remain visible, fields are no longer interactive, and the output opens in two independent PDF viewers.
- [ ] Include ordinary hyperlink annotations on the same pages as form widgets; after flattening and merging, verify the form widgets are gone but the original hyperlinks still open their intended web destinations.
- [ ] Include a link whose destination is another page in the same source PDF; after flattening and merging, verify it opens the corresponding copied page in the merged output (not a detached/original source-page reference).
- [ ] Repeat internal-link checks with source page ranges and a cover/contents insertion; verify links still target the intended source page after the final output page order is established.
- [ ] Alternate two PDFs with equal page counts, starting with each source in turn; verify the output begins with the selected source and alternates thereafter.
- [ ] Repeat alternate/mix with the first source shorter and then the second source shorter; verify every remaining page from the longer source is appended in its original order.
- [ ] Alternate PDFs containing filled AcroForm fields; verify field values remain visibly rendered after flattening and are no longer interactive.
- [ ] Repeat with form flattening disabled; confirm the merge stops with an actionable message and does not create a misleading output file.
- [ ] Open the merged PDF in at least two independent PDF viewers; verify each contents entry jumps to the first included page of the corresponding source file and displayed page numbers account for the cover and contents pages.
- [ ] Merge enough source files to create more than 30 contents entries; verify the contents continues on a second page and every link remains correct.
- [ ] Combine the contents option with bookmarks and verify both navigation mechanisms target the same source pages.
- [ ] Confirm source pages, page dimensions, rotations, and selectable text remain intact after adding the contents section.

## Split by bookmarks

- [ ] Split a PDF whose first bookmark starts after page 1; verify the leading pages are exported as an **Introduction** section.
- [ ] Split a PDF with bookmarks at the first page and at later chapter starts; verify every output contains the expected contiguous page range.
- [ ] Include nested bookmarks and multiple bookmarks targeting the same page; verify duplicate destinations do not create empty or duplicate output sections and the first outline entry for that page supplies the filename.
- [ ] Include a bookmark on the final page; verify the final output contains that page.
- [ ] Try a PDF with no usable outline destinations; verify an actionable error appears and no empty ZIP is downloaded.
- [ ] Open each exported PDF and confirm its page count, visible content, and filename correspond to the bookmark section.

## Split by size

- [ ] Choose a target size and split a multi-page PDF; verify all pages appear exactly once, in original order, across the ZIP outputs.
- [ ] Reopen each output and measure its actual byte size; confirm every output is at or below the selected limit.
- [ ] Use a target smaller than one page's serialized output; verify the operation stops with the offending page number and does not download an oversized ZIP.
- [ ] Test a PDF with a very large image page and a smaller text page; verify a single page that exceeds the target is never silently emitted as an oversized part.
- [ ] Confirm progress advances while pages are measured and that a failed size check does not leave a partial download.

## PDF comparison

- [ ] Compare identical PDFs; verify every page shows no changed pixels and the output report renders all three panels (Version A, Version B, Difference).
- [ ] Change one word, one image region and one annotation; verify each changed area appears red in the difference panel and unchanged Version A content appears grayscale.
- [ ] Test a difference exactly at the configured RGB threshold and a difference just above it; confirm the threshold is strict and stable.
- [ ] Compare PDFs with different page counts; verify missing pages are explicitly labelled and show as differences rather than silently disappearing.
- [ ] Compare pages with different dimensions, rotation, CropBox origins and scanned images; verify rendering stays aligned and no page is skipped.
- [ ] Compare large PDFs; verify page progress advances, raster dimensions remain bounded, temporary canvases are released, and source loading tasks are destroyed even if one input fails.
- [ ] Open the comparison report in two independent PDF viewers and verify it contains selectable report labels and the embedded image panels.

## Selective annotation removal

- [ ] Remove text markup only; verify comments, links, form widgets, drawings and stamps remain.
- [ ] Remove comments/sticky notes only; verify markup annotations and links remain.
- [ ] Remove links only from the category selector; verify comments and form fields remain, matching the dedicated Remove Hyperlinks tool.
- [ ] Remove form fields only; verify non-widget annotations remain and filled widget appearances remain visible as static page content.
- [ ] Remove drawings or stamps only; verify other categories remain.
- [ ] Choose All annotations and verify the page annotation dictionaries are fully removed.
- [ ] Test on a PDF with multiple annotation types on one page and with annotations spread across several pages.

## Secure redaction

- [ ] Select a redaction rectangle fully within the visible page; verify the export succeeds and the covered region is permanently black in the rasterized output.
- [ ] Try zero/negative width or height, a rectangle crossing each page edge, and an invalid page number; confirm export is blocked before a file is downloaded.
- [ ] Repeat on rotated pages, pages with non-zero/negative CropBox origins, and pages whose CropBox is smaller than the MediaBox; verify the black region covers the exact selected visible area.
- [ ] After export, copy text from the redacted region, search for the original words, select/copy objects, and inspect annotations/forms/links; confirm the source text and interactive objects are no longer present in the flattened output.
- [ ] Open the result in at least two independent PDF viewers and verify the redaction remains visible after zooming, printing and re-saving.
- [ ] Confirm the UI warns that every page is rasterized and selectable text, links, forms and vector elements are removed throughout the output.

## Freehand drawing

- [ ] In the visual editor choose **Freehand draw**; draw multiple strokes with a mouse and verify the live vector preview follows the pointer without lag or offset.
- [ ] Repeat with a touch screen and active stylus/pen; verify pointer capture keeps strokes continuous and does not scroll the page while drawing.
- [ ] Change stroke color and width; confirm each new stroke reflects the selected settings and earlier strokes remain unchanged.
- [ ] Clear strokes, draw again, export, and verify each stroke is a native `/Ink` annotation with the expected `InkList`, rectangle and border width in an independent viewer.
- [ ] Repeat on rotated pages and non-zero MediaBox/CropBox origins; verify strokes align with the visible page and never export on the wrong page after page navigation.
- [ ] Cancel a stroke mid-gesture; confirm the incomplete stroke is discarded and the finished strokes remain.

## Text and area highlighting

- [ ] Use Highlight text to select an existing PDF text run; verify native text-markup annotation and viewer rendering.
- [ ] Use Highlight area to draw a rectangle across text and/or an image; verify the vector area highlight covers only the selected bounds and does not require text selection.
- [ ] Verify both modes remain independently selectable from the toolbar and export the intended result.

## Existing hyperlink editing

- [ ] Select an existing web link and retarget it; confirm the URL changes while rectangle, border, annotation flags and unrelated action keys remain unchanged.
- [ ] Select an existing mailto link and retarget its email address; confirm the output stores a mailto URI.
- [ ] Select an existing tel link and retarget its phone number; confirm the output stores a normalized tel URI.
- [ ] Select a direct-destination internal link and a /GoTo action link; retarget each to another page and confirm navigation in an independent viewer.
- [ ] Change an internal link to a website link and a website link to an internal page link; confirm incompatible action/destination keys are replaced without changing the clickable area.
- [ ] Confirm unsupported action types remain visible but cannot be selected for editing.

## Editor hyperlinks

- [ ] Add a website link and verify it opens the exact HTTPS destination in at least two independent PDF viewers.
- [ ] Add an email link and verify the PDF annotation stores a mailto destination.
- [ ] Add a phone link and verify the PDF annotation stores a normalized tel destination.
- [ ] Add an internal page link and verify it navigates to the selected page in the same PDF.
- [ ] Try invalid URLs, email addresses, phone numbers and out-of-range pages; confirm PDFly blocks export with an actionable message.
- [ ] Verify link rectangles remain aligned after export on rotated and non-default CropBox pages, and test touch activation in Android Chrome.

## Text markup annotations

- [ ] In the visual editor, choose Highlight text, select a visible PDF text run, and apply changes; confirm the output has a native /Highlight annotation with the expected QuadPoints and selected-text bounds.
- [ ] Repeat with Underline text and Strikeout text; confirm /Underline and /StrikeOut annotations are written rather than decorative page rectangles/lines.
- [ ] Change markup color and verify the color is visible in at least two independent PDF viewers; confirm highlight is translucent and underline/strikeout remain legible.
- [ ] Select a text run near the page edges, on a rotated page and on a non-default CropBox page; verify markup stays over the intended text.
- [ ] Click blank page space while a text-markup tool is active; confirm PDFly asks for a text selection rather than placing a stray mark.
- [ ] Test a scanned page with no selectable text; confirm the user is directed to OCR first.

## Desktop Chrome

- [ ] Load the app and open each fixture in the visual editor.
- [ ] On a wide desktop window, confirm the PDF page is horizontally centered in the viewer, uses the available workspace width without stretching beyond its page aspect ratio, and does not remain pinned to the left with a large unused blank area.
- [ ] Use Zoom out and Zoom in at several levels; confirm the visible page size changes, the page remains centered when it fits, and horizontal/vertical scrolling remains available when zoomed beyond the viewer.
- [ ] Use the **100%** control after changing zoom; confirm it returns the page and every overlay to the same baseline scale without changing the selected object's PDF coordinates.
- [ ] Resize the browser from desktop to tablet and narrow mobile widths; confirm the page stays centered at fit width without clipping, and the editing/text-selection overlays remain aligned with the page.
- [ ] Select text, image, signature, and shape objects directly from the rendered page; confirm the highlighted hit target matches the visible object.
- [ ] Ctrl/Cmd-click and Shift-click objects on one page to build a mixed text/graphic selection.
- [ ] Select an object on another page and confirm the previous page's selection is cleared.
- [ ] Move a mixed group with arrow keys and Shift+Arrow; confirm relative spacing is unchanged.
- [ ] Move a group against the left and bottom page edges; confirm all selected objects stop together and relative spacing is preserved.
- [ ] Align a mixed selection left, center, right, top, middle, and bottom; confirm the positions against the visible page bounds.
- [ ] Change pages and confirm selection does not leak between pages.
- [ ] Delete a mixed selection, undo, and redo; confirm both object collections update together.
- [ ] Change layer order for text and graphic objects; confirm ordering is page-scoped and undoable.
- [ ] Export the edited PDF, reopen it in a separate viewer, and confirm text and graphic objects are present at the expected positions.
- [ ] On the explicit WinAnsi fixture, replace a selected text line and confirm the replacement is searchable while duplicate and neighboring lines remain unchanged.
- [ ] On unsupported or implicit-encoding fixtures, confirm direct replacement is refused and the original text remains unchanged.

## Android Chrome

- [ ] Open the same PDFs on an Android device in Chrome.
- [ ] In the visual editor, tap a PDF text run with Highlight text, Underline text and Strikeout text; confirm the selected run is clear, the hit targets are usable with touch, and the downloaded annotations align with the source text.
- [ ] At portrait and landscape device orientations, confirm the page is centered within the viewer and fits the available width without clipping or being pinned to one side.
- [ ] Tap Zoom out, Zoom in, and **100%**; confirm the page and editing overlays scale together and the reset returns to baseline.
- [ ] Tap text, images, signatures, and shapes; confirm hit targets are large enough to select without activating nearby objects.
- [ ] Scroll and zoom the page; confirm object hit targets stay aligned with their objects.
- [ ] Use available touch gestures to select and reposition objects; confirm controls remain usable and no accidental page scroll blocks interaction.
- [ ] Switch pages, undo/redo edits, change layer order, and export the result.
- [ ] Reopen the exported PDF and visually compare rotated, cropped, and mixed-size pages.

## Privacy and output checks

- [ ] In browser developer tools, confirm selected PDF bytes are not sent to an application-server endpoint during editing, QPDF optimization, or export.
- [ ] Test QPDF optimization near the 100 MB input limit and confirm larger inputs receive the explicit size-limit error without freezing the tab.
- [ ] Confirm Optimize for Web accepts QPDF's real linearized output and rejects ordinary PDFs, incomplete linearization dictionaries, and marker-like text in comments or later objects.
- [ ] Confirm the downloaded PDF opens and has the expected page count, page sizes, rotations, and visible content.
- [ ] Record browser/device version, fixture names, pass/fail results, and any reproducible defects.

Do not mark rotated/cropped alignment or Android touch interaction as verified until these checks have been completed on real files and devices.
