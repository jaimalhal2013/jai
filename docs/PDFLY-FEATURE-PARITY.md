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
- `lib/pdf-annotation-tools.ts`
- `lib/pdf-page-labels.ts`
- `lib/pdf-comment-tools.ts`
- `lib/pdf-text-layout.ts`

The app currently has dedicated tests for native text editing, annotations, page labels, and comments. Existing README limitations are part of the acceptance criteria and must not be silently removed.

## First editor improvements

- [x] Make saved graphic objects (images, signatures, rectangles, ellipses) editable in place instead of always creating a second object.
- [x] Add independent undo/redo history for graphic-object add, edit, duplicate, and delete operations.
- [ ] Add direct selection handles for existing text and graphic objects on the page canvas.
- [ ] Add multi-select, keyboard movement, alignment, layering, and delete-key behavior.
- [ ] Add complete text formatting controls and safer support for more PDF font encodings.
- [ ] Make undo/redo cover the full document editing session, not only pending placement or selected object collections.
- [ ] Verify object coordinates and appearance on rotated pages and pages with non-default crop boxes.

## Feature parity workstreams

### 1. Edit and sign
- Text selection, replacement, insertion, font family/size/style/color, alignment, line spacing, and text box resizing.
- Image insertion, crop/resize, rotation, transparency, and layer ordering.
- Shapes, highlights, underline/strikeout, freehand drawing, sticky notes, and comments.
- Signature drawing, typed signatures, image signatures, and certificate-based digital signatures.
- AcroForm field creation, editing, filling, flattening, and field appearance handling.
- Secure redaction with verification that covered content is not recoverable.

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

1. Complete editor object selection and manipulation, then test editor history and PDF output.
2. Audit every existing catalogue entry against its advertised behavior and repair incomplete tools.
3. Expand conversion fidelity and form workflows.
4. Add missing Sejda-equivalent tool categories in focused modules.
5. Run the complete test suite, lint, production build, and real-file browser QA before calling the product parity-ready.

## Status language

Use three states: **Implemented** (verified end-to-end), **Partial** (available with material limitations), and **Not implemented**. Catalogue presence alone is not evidence of completion.
