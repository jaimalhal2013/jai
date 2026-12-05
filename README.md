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
- Merge PDF files
- Split a PDF into page-range files (ZIP)
- Extract and delete pages
- Rotate and reorder pages
- Add text watermarks and page numbers
- Edit PDF title, author and subject metadata
- Flatten interactive forms
- Convert JPG/PNG images to PDF
- Basic PDF re-save / object-stream optimization
- Export PDF information report
- Visual page organizer with thumbnails, drag-to-reorder, rotate, delete and undo
- PDF-to-JPG export with adjustable render resolution (ZIP download)
- Visual PDF editor for click-to-place text and images, rectangles, circles, whiteout, replacement overlays and web links
- Fill existing interactive PDF form text, checkbox, dropdown and radio fields
- Add new text to a PDF page or all pages
- Add a typed signature and date to a PDF page (not a certificate-based digital signature)
- Highlight a custom rectangular area on a PDF page
- Crop page viewports by trimming margins

## Web deployment
PDF page previews and PDF-to-JPG conversion use Mozilla PDF.js in the browser. Its matching worker file is copied into the static public assets before development and production builds.

The project uses Next.js static export (`out/`). Deploy the generated `out/` directory to a static hosting provider such as GitHub Pages, Cloudflare Pages, Netlify, or another static host. No environment variables or application backend are required.

## Privacy and limitations
PDF operations are client-side. Files are processed in the browser and are not sent to an application server. The service worker caches the app shell and static assets so the interface can reopen offline after an initial online visit; user-selected PDFs and generated downloads are not stored for offline use. Avoid using shared or public devices for sensitive documents, and keep your own backups.

OCR, PDF-to-Word/Excel conversion, password encryption/decryption, true image recompression, and direct rewriting of existing PDF text are not included. The visual editor can cover text and add a replacement overlay, but this is not secure redaction because the original underlying text may remain in the PDF. It supports existing interactive AcroForm text, checkbox, dropdown and radio fields; scanned or flattened forms need manual overlays. The text tool adds new text overlays; the signature tool creates a typed visual signature, not a certificate-based digital signature. Basic re-saving does not guarantee a smaller file. Some encrypted, malformed, or unusually complex PDFs may not be supported by pdf-lib.

## Verification
GitHub Actions verifies the project with `npm install`, `npm run lint`, and `npm run build`.
