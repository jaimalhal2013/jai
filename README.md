# Jai PDF Tools

A browser-first PDF utility workspace created for Jai Malhar Pratisthan. Supported document operations run locally in the browser; files are not uploaded to an application server.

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

## Web and Android

- The website is exported as a static site in `out/` and can be deployed to any static host.
- The Android app uses Capacitor and packages the same locally running PDF workspace in an Android WebView.
- Android file exports use the native share sheet so users can save or share processed files; web exports use the browser download flow.
- Every push to `main` builds a debug APK in GitHub Actions. Download it from the workflow run under **Artifacts** (`jai-pdf-tools-android-debug`). The APK is a debug build, not a Play Store-signed release.

## Stack
Next.js 14, React 18, TypeScript, pdf-lib, JSZip and lucide-react.

## Privacy and limitations
PDF operations are client-side. Files are processed in the browser and are not sent to an application server. Avoid using shared or public devices for sensitive documents, and keep your own backups.

OCR, PDF-to-Word/Excel conversion, password encryption/decryption, and true image recompression are not included. Basic re-saving does not guarantee a smaller file. Some encrypted, malformed, or unusually complex PDFs may not be supported by pdf-lib.

## Verification
GitHub Actions currently verifies the project with `npm install`, `npm run lint`, and `npm run build`. The latest run on the `main` branch completed successfully.

## Deployment
Deploy to Vercel or another Node.js host. No environment variables are required.
