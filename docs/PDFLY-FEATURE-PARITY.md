# PDFly feature-parity execution plan

## Product target

Build an original PDFly product whose user-facing PDF workflows cover the same practical jobs as Sejda's web PDF suite. This means comparable task coverage, clear controls, reliable output, and predictable browser/mobile behavior. It does not mean copying Sejda's source code, visual assets, copy, or branding.

## Architecture guardrails

- Keep supported document processing in the browser. Never upload selected documents to an application server.
- Preserve Next.js static export and GitHub Pages compatibility.
- Keep the app usable on Android browsers and desktop browsers; this is a web product, not an iOS app.
- Prefer focused modules under `lib/` over adding more processing logic to the already large `app/page.tsx`.
- Never label a tool complete merely because it appears in the catalogue. A tool is complete only after input validation, real output generation, error handling, representative PDF tests, and mobile interaction checks.
- Explain unavoidable fidelity limits (rasterization, OCR accuracy, unsupported encryption, complex layouts) before processing.

## Current codebase baseline

The current catalogue includes PDF organization, conversion, optimization, editing, signing, OCR, security, bookmarks, annotations, page labels, and workflow automation. Important existing modules include:

- `lib/advanced-pdf.ts`
- `lib/pdf-native-text-edit.ts`
- `lib/pdf-annotation-tools.ts` (classifies and retargets web, email, phone and internal `/GoTo` links while preserving annotation geometry and unrelated flags)
- `lib/pdf-page-labels.ts`
- `lib/pdf-comment-tools.ts`
- `lib/pdf-text-markup.ts`
- `lib/pdf-link-annotation.ts`
- `lib/pdf-area-highlight.ts`
- `lib/pdf-ink-annotation.ts`
- `lib/pdf-redaction.ts`
- `lib/pdf-annotation-cleanup.ts`
- `lib/pdf-compare.ts`
- `lib/pdf-text-layout.ts`
- `lib/pdf-editor-selection.ts`

The app currently has dedicated tests for native text editing, annotations, page labels, comments, and page-scoped mixed editor selection/movement. Existing README limitations are part of the acceptance criteria and must not be silently removed.

## First editor improvements

- [x] Make saved graphic objects (images, signatures, rectangles, ellipses) editable in place instead of always creating a second object.
- [x] Add independent undo/redo history for graphic-object add, edit, duplicate, and delete operations.
- [x] Add direct canvas hit targets for saved text and graphic objects, with active-object highlighting and direct selection.
- [x] Add mixed text-and-graphic multi-select via Ctrl/Cmd-click or Shift-click on the canvas; group arrow-key movement, deletion, and page alignment work across both object collections, with separate undo histories and a single-page selection constraint. Shared selection/movement helpers have regression coverage, and saved text objects are retained when exporting alongside graphic edits. Mixed-group keyboard nudges now update both object collections atomically and keep the active object's placement controls in sync. Boundary clamping applies one shared delta to the full group, preserving spacing when a group reaches the page's left or bottom edge. Page alignment now uses extracted viewport-to-PDF bounds helpers with regression cases for a rotated viewport and a non-zero crop origin; real-file browser verification is still open.
- [x] Add undoable horizontal and vertical page alignment for one or more selected saved text objects or one or more selected graphic objects; selection is scoped to a single page.
- [x] Add per-object front/back layer ordering controls for saved text, image, signature, and shape objects; ordering is scoped to the object's page and changes are undoable.
- [x] Add horizontal and vertical page flipping, with a shared transform helper and regression tests for both directions and invalid page dimensions. Both operations rasterize page content; this fidelity limitation is documented.
- [x] Add keyboard arrow-key movement for the selected saved text or graphic object; Shift+Arrow moves in larger increments, and Delete/Backspace removes the selected object with undo history.
- [ ] Add complete text formatting controls and safer support for more PDF font encodings. Native replacement is now restricted to Type 1 fonts with an explicit WinAnsi encoding declaration; unsupported or implicit encodings are refused without changing the original text.
- [x] Add text-aware highlight, underline and strikeout using native PDF markup annotations with QuadPoints geometry, color, opacity and author metadata; automated serialization/geometry tests cover all three subtypes. Text selection currently targets a PDF.js text item/run rather than arbitrary character-level ranges; verify in independent desktop and Android viewers.
- [x] Keep rectangular area highlighting as a separate vector page-content operation, with bounded geometry/color/opacity validation and independent regression coverage.
- [x] Add editor hyperlink targets for websites, email addresses, phone numbers, and pages within the same PDF, with destination validation and annotation round-trip tests.
- [x] Retarget existing website, email, phone and internal `/GoTo` links from the dedicated link editor. Existing clickable rectangles, border, annotation flags, and unrelated action metadata remain intact where the action type is unchanged.
- [x] Add mouse/pen/touch freehand drawing to the visual editor using native PDF `/Ink` annotations, including color, stroke width, multi-stroke support, live vector preview, and media-box-aware coordinate validation; round-trip regression tests verify paths and appearance metadata.
- [x] Add annotation removal by category (markup, comments, hyperlinks, form fields, drawings, stamps and other) while preserving unrelated annotations; the all-annotations mode remains available. Removing form fields or all annotations first flattens AcroForms so filled values remain visible without leaving an orphaned `/AcroForm` tree.
- [ ] Make undo/redo cover the full document editing session, not only pending placement or selected object collections.
- [ ] Verify object coordinates and appearance on rotated pages and pages with non-default crop boxes.

## Feature parity workstreams

### 1. Edit and sign
- Text selection, replacement, insertion, font family/size/style/color, alignment, line spacing, and text box resizing.
- Image insertion, crop/resize, rotation, transparency, and layer ordering.
- Shapes, highlights, underline/strikeout, freehand drawing, sticky notes, and comments.
- Signature drawing, typed signatures, image signatures, and certificate-based digital signatures.
- AcroForm field creation, editing, filling, flattening, and field appearance handling.
- Secure redaction with strict positive-size and visible-page bounds validation before a flattened raster export. Independent-viewer and content-recovery verification remains a manual release gate.

### 2. Organize
- Merge with per-file page selection, drag ordering, rotate, delete, and bookmarks.
- Split by ranges, every page, odd/even, size, text, and bookmarks.
- Reorder, extract, duplicate, insert, rotate, crop, resize, and delete pages.
- Preserve page boxes, rotations, outlines, links, annotations, and forms where supported.

### 3. Convert
- PDF to and from DOCX, XLSX, PPTX, HTML, TXT, CSV, JPG, PNG, TIFF, and other practical image formats.
- Preserve layout where feasible; clearly distinguish editable conversions from page-image conversions.
- Improve table reconstruction, image extraction, font embedding, and scanned-document OCR.
- Provide page range, resolution, image quality, and output format controls where relevant.

### 4. Compress and optimize
- Lossless optimization where possible, image downsampling, JPEG recompression, metadata cleanup, and object-stream options.
- Estimate output size and report whether the output became smaller.
- Never claim a guaranteed size reduction; offer quality/size presets and preview where practical.

### 5. Security
- Password protection and supported password removal.
- Redaction, permissions, metadata cleanup, and certificate signing.
- Explain the distinction between visual signatures and cryptographic signatures.
- Do not claim a document is secure unless the resulting file has been verified.

### 6. Web experience
- Consistent tool landing pages, drag/drop upload, file queue, page selection, progress, cancel/retry, preview, and download.
- Responsive editor and tool controls for touch, keyboard, and mouse.
- Useful empty, loading, success, and failure states.
- Accessible labels and keyboard navigation.
- Privacy messaging must match actual behavior.

## Definition of done for each tool

1. The user can identify the task and supported inputs before selecting a file.
2. Invalid files, encrypted files, unsupported features, and oversized documents fail with actionable messages.
3. The tool performs the advertised operation and creates a valid downloadable result.
4. Representative fixtures cover ordinary, large, rotated, mixed-size, scanned, and malformed documents as relevant.
5. Tests verify output structure and content, not only that a function returned.
6. UI works on narrow mobile screens, touch, keyboard, and desktop.
7. The README accurately describes behavior and limitations.
8. No file is sent to a server unless a future product decision explicitly changes the privacy architecture.

## Immediate next sequence

1. Verify mixed-group keyboard history, page-scoped layer ordering, group alignment, and exported PDF output on representative rotated/cropped pages.
2. Verify split-by-bookmarks and split-by-size against real PDFs, including oversized image pages; then audit every existing catalogue entry against its advertised behavior and repair incomplete tools.
3. Expand conversion fidelity and form workflows; verify created fields in desktop and Android PDF viewers, then implement reliable flattening and merge preservation.
4. Add missing Sejda-equivalent tool categories in focused modules.
5. Run the complete test suite, lint, production build, and real-file browser QA before calling the product parity-ready.

## Status language

Use three states: **Implemented** (verified end-to-end), **Partial** (available with material limitations), and **Not implemented**. Catalogue presence alone is not evidence of completion.

## Reference scope: Sejda web PDF workflows

The parity benchmark is the PDF product, not Sejda's unrelated image, SEO, design, or developer utilities. The public Sejda tool catalogue and editor guides show these user journeys as part of the PDF scope:

- Core: merge, alternate/mix, compare, organize, split by ranges/pages/size/text/bookmarks, split scans/spreads, extract, delete, rotate, crop, resize, reverse, and insert pages.
- Edit: add and replace text, images, links, shapes, whiteout, highlights, underline/strikeout, annotations, comments, headers/footers, page numbers, watermarks, metadata, and bookmarks.
- Forms and signatures: fill existing forms, create text/multiline/dropdown/checkbox/radio fields, draw/type/upload signatures, and certificate-based signing.
- Optimize and scans: compress, grayscale, deskew, OCR/searchable PDF, flatten, and web-optimized output.
- Convert: PDF to Word, Excel, PowerPoint, text, CSV, JPG, PNG, TIFF; Word/Excel/HTML/images to PDF; image-to-PDF and embedded-image extraction.
- Security: password protection, supported unlock, permissions, redaction, and metadata cleanup.

Reference pages:
- Sejda PDF tools: https://www.sejda.com/
- Sejda online PDF editor workflow: https://www.sejda.com/pdf-editor
- Sejda tools catalogue: https://www.sejda.in/tools/pdf

These pages are a moving benchmark, not a promise that every advertised operation is equally available in every Sejda plan or region. Re-check them during parity reviews.

## Parity verification register

Every item below must be audited against the actual code path and a real output file. The current tool catalogue is only a discovery surface; it must not be used as a completion metric.

| Area | Required parity behavior | PDFly verification |
|---|---|---|
| Merge | Multiple PDFs and supported images, per-input page selection, ordering, optional bookmarks, clickable table of contents and source labels | Per-file page selection, cover page, source footers, top-level bookmarks and linked contents pages implemented; an explicit default-on option flattens source AcroForms before page copying so field appearances remain visible without broken widget references. Ordinary web links are preserved, and direct internal page destinations are remapped to the corresponding copied output pages after flattening/page copying, with regression coverage for destination correctness. Interactive fields become non-editable in the merged output; real-file and independent-viewer QA remain open |
| Alternate/mix | Interleave pages from multiple inputs with configurable front/back order | Partial; two-input page interleaving now supports choosing which file starts, preserves page order when input lengths differ, flattens AcroForms before copying, and has regression tests for both start choices, unequal lengths, empty inputs, and invalid counts. Real-file output and Android/desktop QA remain open |
| Compare | Side-by-side or overlay comparison with useful difference output | Implemented as a three-panel PDF report (Version A, Version B, red-highlighted difference) with missing-page labels, bounded per-page raster work, an RGB threshold and explicit percentage metrics. Pixel-difference logic is isolated in `lib/pdf-compare.ts` with regression coverage for identical files, threshold boundaries, changed pixels, alpha-only differences and invalid buffers. Differences are approximate visual/raster comparisons, not semantic text comparison; rotated/cropped real-file and independent-viewer QA remain open. |
| Repair | Structural cross-reference/object recovery, optional raster fallback for pages still readable | QPDF structural recovery plus explicit PDF.js raster fallback implemented; malformed-file real-fixture QA pending |
| Split | Ranges, each page, odd/even, size, text, bookmarks, and scanned spreads | Partial; range/page/odd-even/size/text/bookmark split paths exist. Bookmark destination grouping handles leading unbookmarked pages, duplicate destinations, and final-page boundaries. Split-by-size now measures serialized page groups and refuses any individual page that exceeds the chosen limit rather than silently emitting an oversized part. Real PDF fixture and Android/desktop QA remain open |
| Page organizer | Drag ordering, rotate, duplicate, delete, insert, crop and resize | Partial; drag ordering, rotation, duplication, deletion, undo/redo history and export are implemented. Insert/crop/resize are separate tools rather than organizer actions; real browser/touch QA remains open |
| Editor | Existing text edit, text insertion, image/shape/link placement, text highlight/underline/strikeout annotations, separate rectangular area highlighting, native freehand drawing, typed web/email/phone/internal-page links, whiteout, annotations, full history | Partial; direct text replacement is limited to explicitly WinAnsi Type 1 fonts; text-aware highlight, underline and strikeout now create native PDF text-markup annotations tied to selected PDF.js text items, with automated QuadPoints/subtype round-trip tests. Editor hyperlinks now support web, email, phone and same-document page destinations with validation and round-trip tests. The dedicated hyperlink editor can also retarget those existing link types, including `/GoTo` actions, while preserving link rectangles and annotation properties. Rectangular area highlighting remains separate from selectable-text markup and is covered by geometry/output tests. Mouse/pen/touch freehand drawing writes native `/Ink` annotations with multi-stroke support, live vector preview and color/width controls; automated tests verify annotation paths, geometry, color, opacity and non-zero media-box origins. Text markup selection is text-item-level rather than arbitrary character ranges. Saved text/graphic selection, mixed group movement/alignment, per-object layer ordering and independent object histories are implemented. Workspace now centers the page, scales the complete canvas/overlays together, avoids re-rendering on zoom, and provides a 100% reset. Full-session undo/redo, broader text formatting, rotated/cropped real-file alignment, and desktop/Android browser QA remain open |
| Forms | Create, fill, edit, and flatten supported AcroForm fields with appearance preservation | Partial; text, multiline, checkbox, dropdown, and radio field creation has serialization/round-trip tests and invalid-input checks. The merge workflow can flatten form widgets while retaining their page appearances; preserving interactive fields across merge, broader existing-field appearance QA, and browser QA remain open |
| Signatures | Draw/type/upload appearance and cryptographic certificate signing | Not yet audited end-to-end |
| Conversion | Office round-trip, table/layout fidelity, image export, selectable text export | Not yet audited end-to-end |
| OCR | Searchable output, language packs, orientation handling, confidence/error reporting | Not yet audited end-to-end |
| Compression | Content-preserving QPDF stream/object/JPEG optimization plus optional rasterized page compression; compare size and fidelity | Both modes implemented; real-file size/fidelity comparison pending |
| Optimize for Web | QPDF linearization/Fast Web View, stream/object recompression, structural output verification | Implemented with browser-worker QPDF WASM; verification checks the complete first-object linearization dictionary (required numeric entries and hint array), with negative tests for comment-only, incomplete, and later-object markers plus a real WASM round-trip CI test. Browser-worker verification on deployed static hosting remains open |
| Security | Password/permissions behavior, safe unlock, irreversible redaction, output verification | Partial; secure redaction rasterizes all pages and now rejects non-finite, zero/negative, or out-of-visible-page selections, including offset/negative CropBox origins. Manual checks that the covered text/objects are not recoverable in independent viewers remain open; password and permission behavior still needs broader audit. |
| Reliability | Large-file handling, cancellation, progress, memory cleanup, malformed/encrypted inputs | Not yet audited end-to-end |

## Release gate

PDFly must not be described as "100% Sejda-equivalent" until all in-scope rows have passed end-to-end tests and manual browser QA on Android Chrome and desktop browsers. Where browser-only processing cannot match a server-side or desktop workflow, the product must either implement a safe equivalent or clearly document the difference. No fake controls, silent fallbacks, or claims based only on a tool name in the catalogue.
