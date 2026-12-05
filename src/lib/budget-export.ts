// Budget export, on the phone: a CSV for a spreadsheet, or a PDF statement. Nothing is sent
// to a server; the file is handed to the browser to save or share.

import { formatMoney, isLoanMovement, type Account, type Currency, type Movement } from "@/lib/budget";

const MARGIN = 40;
const PAGE_W = 595;
const ACCENT: [number, number, number] = [99, 102, 241];

/** jsPDF's built-in fonts only cover Latin-1: drop what it cannot draw (Arabic notes, emoji). */
function clean(text: string) {
  return text
    .replace(/[   ]/g, " ")
    .replace(/−/g, "-")
    .replace(/[^ -~ -ÿ–—‘’“”…€]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Hands a file to the phone: the share sheet when it can take files (iPhone), a download otherwise. */
export async function saveFile(blob: Blob, name: string) {
  const file = typeof File === "function" ? new File([blob], name, { type: blob.type }) : null;
  if (file && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (error) { if ((error as Error)?.name === "AbortError") return; }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** About how many pages the statement takes: a short first page (the summary), then full ones. */
export function pdfPages(rows: number) {
  return 1 + Math.ceil(Math.max(0, rows - 22) / 34);
}

export type StatementWords = {
  title: string; period: string; received: string; spent: string; saved: string; columns: string[];
  page: (page: number, pages: number) => string; category: (category: string) => string; transfer: (to: string) => string;
};

/** A statement: the totals at the top, then every movement, newest first. */
export async function statementPdf(movements: Movement[], accounts: Account[], currency: Currency, language: string, totals: { received: number; spent: number; saved: number }, words: StatementWords): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const money = (value: number, code: Currency, sign = false) => clean(formatMoney(value, code, language === "ar" ? "fr" : language, { sign }));

  doc.setFillColor(...ACCENT);
  doc.rect(0, 0, PAGE_W, 86, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.text("track.perso", MARGIN, 42);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(clean(`${words.title} · ${words.period}`), MARGIN, 64);

  const boxes: [string, number, [number, number, number]][] = [[words.received, totals.received, [5, 150, 105]], [words.spent, totals.spent, [225, 29, 72]], [words.saved, totals.saved, [99, 102, 241]]];
  const gap = 10;
  const boxW = (PAGE_W - MARGIN * 2 - gap * 2) / 3;
  boxes.forEach(([label, value, color], i) => {
    const x = MARGIN + i * (boxW + gap);
    doc.setDrawColor(...color);
    doc.setLineWidth(1.2);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x, 106, boxW, 54, 8, 8, "FD");
    doc.setTextColor(110, 110, 125);
    doc.setFontSize(8);
    doc.text(clean(label), x + 10, 124);
    doc.setTextColor(...color);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text(money(value, currency), x + 10, 148);
    doc.setFont("helvetica", "normal");
  });

  const body = movements.map((movement) => {
    const account = byId.get(movement.account_id);
    const code = account?.currency ?? currency;
    const signed = movement.kind === "income" ? movement.amount : -(movement.amount + (movement.kind === "transfer" ? movement.fee : 0));
    const label = movement.kind === "transfer" ? words.transfer(byId.get(movement.to_account_id ?? "")?.name ?? "") : movement.note || words.category(movement.category ?? "other");
    return [movement.occurred_on.split("-").reverse().join("/"), clean(label) || "-", clean(account?.name ?? ""), money(signed, code, true)];
  });
  autoTable(doc, {
    startY: 180,
    head: [words.columns.map(clean)],
    body,
    margin: { left: MARGIN, right: MARGIN, bottom: 44 },
    styles: { font: "helvetica", fontSize: 9, cellPadding: 5, textColor: [55, 65, 81] },
    headStyles: { fillColor: [243, 244, 246], textColor: [75, 85, 99], fontStyle: "bold" },
    alternateRowStyles: { fillColor: [250, 250, 252] },
    columnStyles: { 0: { cellWidth: 70 }, 3: { halign: "right", cellWidth: 110 } },
    didParseCell: (cell) => {
      if (cell.section !== "body" || cell.column.index !== 3) return;
      const movement = movements[cell.row.index];
      if (!movement || isLoanMovement(movement)) return;
      cell.cell.styles.textColor = movement.kind === "income" ? [5, 150, 105] : movement.kind === "expense" ? [190, 18, 60] : [55, 65, 81];
    },
  });
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 160);
    doc.text(clean(words.page(page, pages)), PAGE_W / 2, 820, { align: "center" });
  }
  return doc.output("blob");
}
