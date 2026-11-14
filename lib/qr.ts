/** Server-side QR rendering. The QR encodes the public patient link /p/{code}. */
import 'server-only';
import QRCode from 'qrcode';
import { env } from './env';

export function patientLink(code: string) {
  return `${env.appUrl}/p/${code}`;
}

/** Returns an inline SVG string (crisp at any size, prints well). */
export async function qrSvg(text: string): Promise<string> {
  return QRCode.toString(text, { type: 'svg', errorCorrectionLevel: 'M', margin: 1, color: { dark: '#0f172a', light: '#ffffff' } });
}
