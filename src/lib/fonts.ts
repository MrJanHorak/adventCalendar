/** Fonts shipped with the site. Existing system-font choices are retained. */
export function entryFontStack(font: string | null | undefined): string {
  switch (font) {
    case 'Inter': return '"Inter Variable", Arial, sans-serif';
    case 'Lora': return '"Lora Variable", Georgia, serif';
    case 'JetBrains Mono': return '"JetBrains Mono Variable", monospace';
    default: return font || '"Inter Variable", Arial, sans-serif';
  }
}
