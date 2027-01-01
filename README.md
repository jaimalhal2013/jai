# Jai PDF Tools

A browser-first PDF utility workspace created for Jai Malhar Pratisthan. Supported document operations run locally in the browser; files are not uploaded to an application server.

## Use the website
Open the deployed website in any modern desktop or mobile browser. On Android, use your browser's **Add to Home screen** or **Install app** option for an app-like experience. No APK is required. After the first successful online visit, the app shell and static assets are cached for offline reopening.

## Run locally
```bash
npm install
npm run dev
```
Open http://localhost:3000.

## Included tools
- Compare PDF: creates a page-by-page visual report with Version A, Version B and a red-highlighted difference view side by side, labels missing pages, and reports changed-pixel percentages. Pixel differences are approximate raster comparisons; pages are paired by page number.
- Find text in PDF: case-insensitive search across selectable text, with matching page numbers, match counts and excerpts. Scanned pages need OCR first.
- Merge PDFs and JPG/PNG/WebP images with natural A–Z file sorting, per-file page selection, optional cover page, clickable table of contents, source-file footer labels and top-level bookmarks. Form fields can be flattened before merging; ordinary web links and explicit internal page destinations are preserved and internal destinations are remapped to the corresponding copied output pages.
- Split a PDF into page-range files (ZIP)
- Split scanned two-page spreads into consecutive left/right or top/bottom pages (rasterized output)
- Extract and delete pages
- Rotate all pages or selected page ranges by 90°, 180° or 270°, reverse page order, insert blank pages before selected pages, inspect page dimensions/orientation, and reorder pages
- Add diagonal text or semi-transparent PNG/JPG image watermarks
- Add page numbers with custom format placeholders, starting number, font size and six top/bottom alignment positions
- Edit PDF title, author, subject, creator and comma-separated keyword metadata; inspect creator, producer, keywords and creation/modification dates in the information report
- Flatten interactive forms
- Convert JPG, PNG and WebP images to PDF
- Optimize PDF for Web: use QPDF WebAssembly in a dedicated browser worker (100 MB input limit) to linearize PDFs for Fast Web View and recompress PDF streams/object structures without rasterizing page content; output is checked for the linearization dictionary.
- Compress PDF with two modes: content-preserving QPDF stream/object/JPEG optimization, or more aggressive rasterized page compression.
- Basic PDF re-save / object-stream optimization
- Export PDF information report, per-page dimensions/orientation and selectable-text font inventory
- Visual page organizer with thumbnails, drag-to-reorder, rotate, duplicate, delete and undo
- PDF-to-JPG export with adjustable render resolution (ZIP download)
- PDF-to-PNG export with adjustable render resolution (ZIP download)
- PDF-to-WebP export with adjustable render resolution and lossy image quality (ZIP download)
- Grayscale PDF and horizontal/vertical flip tools (rasterized page output)
- 2-up PDF layout (two pages per landscape sheet)
- PDF-to-Text export for selectable text layers
- Split PDF into two equal page-count files
- Alternate & Mix pages from two PDFs in alternating order
- Visual PDF editor for click-to-place text and images, rectangles, circles, whiteout, replacement overlays, web, email, phone and same-document page links and fillable single-line / multiline text, checkbox, dropdown and radio-group fields; includes text-aware native PDF highlight, underline and strikeout annotations, separate rectangular area highlights, native freehand drawing annotations, plus a mouse, touch and stylus signature pad that embeds a transparent PNG signature
- Fill existing interactive PDF form text, checkbox, dropdown and radio fields
- Add new text to a PDF page or all pages
- Add a typed signature and date to a PDF page (not a certificate-based digital signature)
- Highlight a custom rectangular area on a PDF page
- Crop selected PDF pages by page range or all pages, using a custom margin on each edge. Unselected pages retain their crop box; cropping changes the visible viewport and does not erase underlying content.

## Advanced document tools

- Add PDF page labels using decimal, Roman numeral or alphabetic sequences with an optional prefix.
- Split by text: starts a new output PDF when a selected phrase appears in page text. Scanned pages need OCR first.
- Split by bookmarks: separates a document using destinations in its existing PDF outline.
- Create bookmarks: adds a top-level PDF outline from page-number and title entries.
- Visual form builder: places fillable text fields, checkboxes, dropdowns and radio groups on a PDF page.
- Split by size: creates page-preserving PDF parts with a serialized byte-size limit; if a single page exceeds the selected limit, the operation stops with an explicit error rather than emitting an oversized part.
- Bates numbering: stamps sequential identifiers in the bottom-right of each page.
- Remove annotations: remove all annotations or choose a category (text markup, comments, hyperlinks, form fields, drawings, stamps or other) while preserving unrelated annotation types. Removing form fields flattens their current appearances so values stay visible.
- Remove hyperlinks: removes only clickable link annotations while preserving comments, form widgets, stamps and other annotations.
- Extract PDF hyperlinks to CSV with page numbers, web URLs and internal-link types.
- Edit PDF hyperlinks: inspect existing website, email, phone and internal link annotations, then retarget the selected link while preserving its clickable area, border and unrelated annotation properties.

- PDF to CSV: exports selectable text grouped into page and line rows; complex tables are not reconstructed.
- PDF to Excel: groups positioned text into rows and heuristically separates columns using horizontal gaps. Review complex or irregular tables before relying on the worksheet.
- PDF to PowerPoint: creates one raster slide per PDF page to preserve appearance; slide contents are not individually editable.
- Resize selected PDF pages by page range or all pages: scales page content to A4, A3, A5, Letter, Legal or custom dimensions. Unselected pages retain their original size.
- Header and footer: stamps custom text and `{page}` / `{pages}` placeholders.
- Rename PDF: suggests a filename from metadata or first-page text without changing the source document.

- Deskew PDF: estimates small page skew angles from text-line projections and rotates rendered pages to correct them. Output is rasterized; review pages with large photographs or complex graphics.
- Repair PDF: defaults to QPDF structural recovery and retains selectable content when possible. An explicit raster-recovery mode rebuilds only pages PDF.js can render, flattening text, links, forms and vectors. Neither mode can recover unreadable pages, and any rewrite can invalidate existing digital signatures.
- HTML to PDF: renders sanitized HTML markup and inline CSS to A4 PDF in the browser. Scripts, embedded frames, and external linked resources are removed or not loaded.
- PDF to TIFF: exports each page as an uncompressed RGB TIFF image at 144 DPI inside a ZIP archive.

## New page-layout and image tools

- PDF-to-PNG exports each page as a lossless PNG in a ZIP archive.
- Grayscale and horizontal/vertical flip render pages to images and rebuild the PDF. These operations flatten page content and do not preserve selectable text, links, form fields or vector objects.
- 2-up places two source pages side by side on each landscape sheet. It is intended for print/layout use and may change the page dimensions.

## Web deployment
PDF page previews, PDF-to-JPG/PNG conversion, grayscale export and page flipping use Mozilla PDF.js in the browser. Optimize PDF for Web uses a locally bundled QPDF WebAssembly module inside a dedicated browser worker. Its matching worker file is copied into the static public assets before development and production builds.

The project uses Next.js static export (`out/`) and GitHub Pages. No application backend or server-side file storage is required. The QPDF WebAssembly engine is bundled into the static build; third-party license texts and notices are in [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md).

## Privacy and limitations
PDF operations are client-side. Files are processed in the browser and are not sent to an application server. The service worker caches the app shell and static assets so the interface can reopen offline after an initial online visit; user-selected PDFs and generated downloads are not stored for offline use. Avoid using shared or public devices for sensitive documents, and keep your own backups.

The visual editor can cover text and add a replacement overlay, but this is not secure redaction because the original underlying text may remain in the PDF. Text highlight, underline and strikeout apply native markup annotations to a selected PDF.js text item/run; arbitrary character-level range selection is not yet supported. Editor hyperlinks support website, email, phone and same-document page destinations. It supports existing interactive AcroForm text, checkbox, dropdown and radio fields; scanned or flattened forms need manual overlays. The text tool adds new text overlays; the signature tool supports a drawn transparent PNG signature or typed visual signature, not a certificate-based digital signature. The editor undo/redo controls restore the selected placement point; they do not reverse an already downloaded PDF. Basic re-saving does not guarantee a smaller file. Some encrypted, malformed, or unusually complex PDFs may not be supported by pdf-lib.

## Verification
GitHub Actions verifies the project with `npm install`, `npm run lint`, all configured PDF regression suites, and `npm run build`. Real-file desktop/Android browser checks remain a separate manual release gate.

## New editing, security and conversion tools
- Built-in English and Devanagari font set for English, Hindi and Marathi text, plus custom TTF/OTF font upload.
- AES-256 PDF open-password protection and supported-password removal.
- Image-based PDF compression with resolution and JPEG quality settings.
- OCR for English, Hindi and Marathi with a searchable PDF and text export.
- PDF text extraction to DOCX and XLSX; basic DOCX/XLSX/CSV to PDF conversion.
- Embedded raster-image extraction to PNG files in a ZIP archive, plus undo/redo for the selected editor placement point.
- Raster-burned redaction and PKCS#12 (.p12/.pfx) certificate-based PDF signing.

## Important limitations
- The font library includes 28 curated and bundled choices plus a searchable 1,996-family Google Fonts catalogue. Google font files are downloaded and embedded only when selected. You can also upload compatible TTF/OTF fonts. Not every Google family includes Devanagari glyphs; the included Indian-script fonts are recommended for Hindi and Marathi. Complex conjunct shaping may vary between PDF readers.
- Content-preserving QPDF compression recompresses eligible images/streams and object structures but may not shrink every file; raster compression can reduce scanned PDFs more aggressively but removes selectable text, links, form fields and vector elements. Both QPDF operations rewrite the document and can invalidate existing digital signatures. Optimize for Web additionally linearizes output for Fast Web View, requires an unencrypted supported input, and does not guarantee a smaller file.
- PDF-to-Word extracts text into an editable DOCX and keeps detected table rows as delimited text; original layout, table styling and images are not reproduced. PDF-to-Excel uses positional heuristics to separate columns, so complex or irregular tables need review. Word-to-PDF preserves paragraph text and table-cell order but not original styling. Excel-to-PDF preserves wide columns and wraps long cell text, but may omit charts, images and advanced spreadsheet formatting.
- OCR downloads its runtime and requested language data from public CDNs on first use. Documents stay in the browser. Review recognition accuracy and Hindi/Marathi shaping before relying on the output.
- Secure redaction rasterizes every page and burns the selected area into the page image. This removes underlying page objects but also flattens all pages, removes selectable text, links, forms and vectors.
- Password unlock supports AES-256 and older RC4 files; AES-128 and some compressed-object-stream PDFs are not supported by the selected browser library. Unlock only PDFs you are authorized to access.
- Certificate signing uses a supplied PKCS#12 certificate and its private key in the browser. It creates a cryptographic PDF signature but does not establish a trusted certificate chain or check revocation status. Signing previously signed PDFs may invalidate earlier signatures.

## Font catalogue and embedding

The searchable catalogue is generated from 1,996 families in the Google Fonts Open Font Library. Font metadata is checked on selection to report Latin and Devanagari coverage. The selected TTF/OTF is fetched on demand and embedded in the PDF. For reliable Hindi and Marathi glyph coverage, choose one of the curated Devanagari families. Complex Indic shaping should be reviewed in the target PDF reader.

## Image extraction notes
- Embedded-image extraction exports supported RGB and RGBA raster image objects as PNG files. It does not export vector artwork, image masks, or every color-space variant.

### Visual editor history and image extraction

The visual editor provides undo and redo for the selected placement point before the PDF is generated. This history does not reverse changes to an already downloaded file or yet provide full object-level drag/resize history. Embedded-image extraction exports supported RGB/RGBA raster image objects as PNG files in a ZIP; vector artwork, image masks, and other image encodings may be skipped. All PDF processing remains in the browser.

The visual editor's page preview supports pointer dragging (mouse, touch, or stylus) to reposition the pending edit anchor. Undo/redo records the anchor before each drag; it does not yet select or resize already-created PDF objects.

### Fine-tune editor placement

In the visual editor, drag the page to position the current edit anchor, or focus the page preview and use the arrow keys for 1 pt adjustments. Hold Shift with an arrow key for 10 pt adjustments. Undo/redo and Clear placement affect the pending anchor only; they do not reverse edits in a PDF that has already been exported.

### Secure redaction placement

The secure redaction preview uses the same PDF-coordinate placement state as the visual editor. Clicking the page sets the redaction anchor; undo/redo and keyboard fine-tuning are available through the editor placement controls when shown. Redaction is applied only when you run the redaction action.

## Automated PDF workflows

The PDF Workflow tool chains supported operations into one repeatable, ordered process. Add, remove and reorder steps, then run the entire chain against one PDF in your browser. Current steps include page rotation, text watermarking, page numbering (supports `{page}` and `{pages}`), A4 resizing, flattening interactive forms, setting the document title, cropping equal margins, and removing annotations or selectively removing hyperlinks. Each step is applied to the output of the previous step; the original file remains unchanged. All processing stays on the device. Secure redaction, OCR, signing and other operations with specialized safety or configuration requirements remain separate tools rather than being silently approximated in a workflow.
