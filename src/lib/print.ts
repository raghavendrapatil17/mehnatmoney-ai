/** Opens the browser's print dialog for a generated page, where the worker can choose "Save as PDF". */
export function printHtml(html: string): boolean {
  if (!html) return false;
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
  document.body.appendChild(frame);
  const page = frame.contentWindow;
  if (!page) {
    frame.remove();
    return false;
  }
  page.document.open();
  page.document.write(html);
  page.document.close();
  page.focus();
  page.print();
  setTimeout(() => frame.remove(), 60_000);
  return true;
}
