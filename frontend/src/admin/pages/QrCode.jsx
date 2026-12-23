import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Download } from 'lucide-react';
import { apiError } from '../../services/api';
import { adminApi, saveBlob } from '../adminApi';
import { Btn, Card, ErrorNote, PageHeader, useAsync, useToast } from '../ui';

export default function QrCode() {
  const toast = useToast();
  const info = useAsync(adminApi.qrInfo, []);
  const [src, setSrc] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    if (!info.data) return undefined;
    let url; let live = true;
    adminApi.qrBlob('png').then((b) => { if (live) { url = URL.createObjectURL(b); setSrc(url); } }).catch(() => {});
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [info.data]);

  const download = async (format) => {
    setBusy(format);
    try { saveBlob(await adminApi.qrBlob(format, true), `saint-pets-qr.${format}`); toast(`${format.toUpperCase()} downloaded`); }
    catch (e) { toast(apiError(e).message, 'error'); } finally { setBusy(''); }
  };

  return (
    <>
      <PageHeader title="QR code" subtitle="Customers scan this with their phone camera and land on the membership registration page." />
      <ErrorNote message={info.error} onRetry={info.reload} />
      {info.data?.warning && (
        <p role="alert" className="mb-6 flex items-start gap-3 rounded-2xl bg-champagne/40 px-5 py-4 font-medium text-forest">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{info.data.warning} <Link to="/admin/settings" className="underline">Open Settings</Link></span>
        </p>
      )}
      {info.data && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="grid place-items-center">
            {src ? <img src={src} alt={`QR code that opens ${info.data.url}`} className="h-auto w-full max-w-sm rounded-2xl ring-1 ring-forest/10" /> : <p role="status" className="py-20 text-charcoal/70">Preparing your QR code…</p>}
          </Card>
          <Card>
            <h2 className="text-xl font-semibold">This code opens</h2>
            <p className="mt-2 break-all rounded-xl bg-cream px-4 py-3 font-mono text-sm" data-testid="qr-url">{info.data.url}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Btn onClick={() => download('png')} disabled={Boolean(busy)}><Download className="h-4 w-4" aria-hidden="true" />{busy === 'png' ? 'Downloading…' : 'Download PNG'}</Btn>
              <Btn variant="ghost" onClick={() => download('svg')} disabled={Boolean(busy)}><Download className="h-4 w-4" aria-hidden="true" />{busy === 'svg' ? 'Downloading…' : 'Download SVG'}</Btn>
            </div>
            <ul className="mt-6 list-disc space-y-1.5 pl-5 text-sm text-charcoal/75">
              <li>PNG is best for screens and social posts. SVG stays sharp at any size, so use it for print.</li>
              <li>Print it at least 1 inch (2.5 cm) wide, on a plain light background.</li>
              <li>Scan it with a phone yourself before you print a batch.</li>
            </ul>
          </Card>
        </div>
      )}
    </>
  );
}
