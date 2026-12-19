import { normalizePhone, waLink } from "../../shared/format.ts";
import type { DocFile } from "./docs.ts";

/** Opens WhatsApp with the message written; with no number, WhatsApp asks who to send it to. */
export function openWhatsApp(phone: string | undefined, text: string) {
  const d = phone ? normalizePhone(phone) : "";
  const url = d ? waLink(d, text) : `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(url, "_blank", "noopener,noreferrer");
}

export function download(name: string, blob: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** True where the phone can hand a file straight to WhatsApp (Android, iPhone, some desktops). */
export function canShareFiles(): boolean {
  try {
    const f = new File(["x"], "x.pdf", { type: "application/pdf" });
    return !!navigator.canShare?.({ files: [f] });
  } catch {
    return false;
  }
}

/**
 * Sends a document to WhatsApp. On phones the share sheet opens with the PDF attached (pick
 * WhatsApp and the contact). Elsewhere the PDF is downloaded and WhatsApp opens with the
 * message, so it can be attached there.
 */
export async function shareDoc(doc: DocFile, opts: { text: string; phone?: string }): Promise<"partilhado" | "descarregado" | "cancelado"> {
  const file = new File([doc.blob], doc.name, { type: "application/pdf" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: doc.title, text: opts.text });
      return "partilhado";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelado";
      // gesture expired or share refused: fall back to download
    }
  }
  download(doc.name, doc.blob);
  openWhatsApp(opts.phone, `${opts.text}\n\n(segue em anexo: ${doc.name})`);
  return "descarregado";
}
