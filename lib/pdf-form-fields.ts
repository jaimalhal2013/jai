import { PDFDocument, PDFPage, StandardFonts, rgb } from "pdf-lib";

export type PdfFormFieldKind = "text" | "multiline" | "checkbox" | "dropdown" | "radio";

export interface PdfFormFieldPlacement {
  kind: PdfFormFieldKind;
  x: number;
  y: number;
  width: number;
  height: number;
  options?: string[];
}

function nextFieldName(document: PDFDocument): string {
  const form = document.getForm();
  const existing = new Set(form.getFields().map((field) => field.getName()));
  let index = 1;
  while (existing.has("jai_field_" + index)) index++;
  return "jai_field_" + index;
}

export async function createPdfFormField(
  document: PDFDocument,
  page: PDFPage,
  placement: PdfFormFieldPlacement,
): Promise<string> {
  const { x, y, width, height, kind } = placement;
  const values = [x, y, width, height];
  if (!values.every(Number.isFinite) || x < 0 || y < 0 || width <= 0 || height <= 0) {
    throw new Error("Form field position and dimensions must be positive and finite.");
  }
  const pageSize = page.getSize();
  if (x + width > pageSize.width || y + height > pageSize.height) {
    throw new Error("The form field must fit inside the selected PDF page.");
  }

  const form = document.getForm();
  const name = nextFieldName(document);
  const font = await document.embedFont(StandardFonts.Helvetica);

  if (kind === "checkbox") {
    const field = form.createCheckBox(name);
    field.addToPage(page, { x, y, width: Math.min(width, 24), height: Math.min(height, 24), borderWidth: 1 });
  } else if (kind === "dropdown") {
    const options = (placement.options || []).map((value) => value.trim()).filter(Boolean);
    if (!options.length) throw new Error("Enter at least one dropdown option.");
    if (new Set(options).size !== options.length) throw new Error("Dropdown options must be unique.");
    const field = form.createDropdown(name);
    field.addOptions(options);
    field.addToPage(page, { x, y, width, height, font, borderWidth: 1 });
  } else if (kind === "radio") {
    const options = (placement.options || []).map((value) => value.trim()).filter(Boolean);
    if (options.length < 2) throw new Error("Enter at least two radio choices.");
    if (new Set(options).size !== options.length) throw new Error("Radio choices must be unique.");
    const rowHeight = height / options.length;
    if (rowHeight < 18) throw new Error("Increase the field height or reduce the number of radio choices.");
    const field = form.createRadioGroup(name);
    options.forEach((option, index) => {
      const optionY = y + height - (index + 1) * rowHeight;
      const controlSize = Math.min(18, rowHeight - 2);
      field.addOptionToPage(option, page, {
        x, y: optionY, width: controlSize, height: controlSize, borderWidth: 1,
      });
      page.drawText(option, {
        x: x + 24, y: optionY + Math.max(2, (rowHeight - 9) / 2),
        size: 9, font, color: rgb(.12, .12, .15), maxWidth: Math.max(20, width - 26),
      });
    });
  } else {
    const field = form.createTextField(name);
    if (kind === "multiline") field.enableMultiline();
    field.addToPage(page, { x, y, width, height, font, borderWidth: 1 });
  }

  return name;
}

/**
 * pdf-lib page copying does not retain the catalog-level AcroForm field tree.
 * Flatten fields on the in-memory source before copying pages so their widget
 * appearances become page content and remain visible in the merged output.
 * The returned count lets the UI disclose that those fields are no longer
 * interactive after merging.
 */
export function flattenPdfFormsForMerge(document: PDFDocument, filename: string): number {
  const form = document.getForm();
  const fieldCount = form.getFields().length;
  if (!fieldCount) return 0;

  try {
    // Capture exact widget object references before pdf-lib removes the
    // field tree. Its 1.17 flatten routine can leave those refs in page Annots.
    const widgetRefs = new Set<string>();
    const widgetDictionaries = new Set<unknown>();
    for (const field of form.getFields()) {
      widgetRefs.add(field.ref.toString());
      for (const widget of field.acroField.getWidgets()) {
        widgetDictionaries.add(widget.dict);
        const widgetRef = document.context.getObjectRef(widget.dict);
        if (widgetRef) widgetRefs.add(widgetRef.toString());
      }
    }

    form.flatten();

    // Remove only the source form widgets, preserving links and other annotations.
    for (const page of document.getPages()) {
      const annotations = page.node.Annots();
      if (!annotations) continue;
      for (let index = annotations.size() - 1; index >= 0; index--) {
        const annotationRef = annotations.get(index);
        const annotation = document.context.lookup(annotationRef);
        if (widgetRefs.has(annotationRef.toString()) || widgetDictionaries.has(annotation)) annotations.remove(index);
      }
    }
    const remaining = document.getForm().getFields().length;
    if (remaining !== 0) {
      throw new Error("Some interactive fields could not be flattened.");
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown form error.";
    throw new Error(
      "Could not safely flatten form fields in " + filename + ". " +
      "No merged file was created. Open the file in the Flatten forms tool first. " + detail,
    );
  }
  return fieldCount;
}

/** Refuse form-bearing inputs when the user has not opted into flattening. */
export function assertNoInteractiveFormFieldsForMerge(document: PDFDocument, filename: string): void {
  const fieldCount = document.getForm().getFields().length;
  if (fieldCount > 0) {
    throw new Error(
      filename + " contains " + fieldCount + " interactive form field(s). " +
      "Enable “Flatten interactive form fields before merging” or flatten this file first.",
    );
  }
}
