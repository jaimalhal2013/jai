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

## Stack
Next.js 14, React 18, TypeScript, pdf-lib, JSZip and lucide-react.

## Privacy and limitations
PDF operations are client-side. OCR, PDF-to-Word/Excel conversion, password encryption/decryption, and true image recompression are not included. Basic re-saving does not guarantee a smaller file.

## Verification
Run `npm run lint` and `npm run build` before deployment. The current source package has not yet passed a full production build in this environment.

## Deployment
Deploy to Vercel or another Node.js host. No environment variables are required.
