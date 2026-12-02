/**
 * Strips a leading UTF-8 BOM and optional Markdown ```json ... ``` fences
 * before JSON parsing so minor formatting wrappers never throw "Unexpected token".
 */
export function sanitizeJsonText(raw: string): string {
  const withoutBom = raw.replace(/^\uFEFF/, '').trim();
  const fenced = withoutBom.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : withoutBom;
}

export type SafeJsonParseResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; isHtml: boolean };

/**
 * Safely parses JSON text without throwing raw SyntaxError ("Unexpected token ...").
 */
export function safeParseJson<T = unknown>(raw: string): SafeJsonParseResult<T> {
  const cleaned = sanitizeJsonText(raw);
  if (!cleaned) {
    return { ok: false, error: 'Empty response received when JSON was expected.', isHtml: false };
  }

  const looksLikeHtml = /^<!doctype\s+html|^<html\b|^<\?xml\b|^</i.test(cleaned);
  try {
    return { ok: true, data: JSON.parse(cleaned) as T };
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Invalid JSON payload.';
    return {
      ok: false,
      error: looksLikeHtml
        ? 'Received an HTML page instead of JSON from the API endpoint.'
        : `Invalid JSON response: ${detail}`,
      isHtml: looksLikeHtml,
    };
  }
}
