'use client';

import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import type { ParsedManifestSummary } from '@/lib/domain/manifest-parser';
import { cn } from '@/lib/utils';

export interface UploadedManifestFile {
  documentId: string | null;
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
  viewUrl?: string;
  parsed?: ParsedManifestSummary | null;
}

export type UploadedPdfValue = UploadedManifestFile;

interface PdfDropzoneProps {
  label: string;
  required?: boolean;
  allowTxt?: boolean;
  expectedFlightNumber?: string;
  value: UploadedManifestFile | null;
  onChange: (next: UploadedManifestFile | null) => void;
  onParsed?: (parsed: ParsedManifestSummary) => void;
  sampleFlightNumber?: string;
  sampleAirlineName?: string;
  sampleAirlineCode?: string;
  sampleRoute?: string;
  sampleAdult?: number;
  sampleInfant?: number;
  helperText?: string;
}

const UNIVERSAL_EXTENSIONS = [
  '.pdf',
  '.txt',
  '.xlsx',
  '.csv',
  '.png',
  '.jpg',
  '.jpeg',
];

function formatBytes(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fileTypeLabel(fileName: string, mimeType?: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf') || mimeType === 'application/pdf') {
    return 'PDF Manifest';
  }
  if (lower.endsWith('.txt') || mimeType === 'text/plain') {
    return 'Text Manifest (.txt)';
  }
  if (lower.endsWith('.xlsx')) return 'Excel Manifest (.xlsx)';
  if (lower.endsWith('.csv')) return 'CSV Manifest (.csv)';
  if (
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    mimeType?.startsWith('image/')
  ) {
    return 'Scanned Manifest Image';
  }
  return 'Attached Manifest';
}

export function PdfDropzone({
  label,
  required = false,
  allowTxt = true,
  expectedFlightNumber,
  value,
  onChange,
  onParsed,
  sampleFlightNumber,
  sampleAirlineName,
  sampleAirlineCode,
  sampleRoute,
  sampleAdult,
  sampleInfant,
  helperText,
}: PdfDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const acceptAttr = allowTxt
    ? '.pdf,.txt,.xlsx,.csv,.png,.jpg,.jpeg,application/pdf,text/plain,text/csv,image/png,image/jpeg'
    : 'application/pdf,.pdf';

  const uploadFile = async (file: File) => {
    const lower = file.name.toLowerCase();
    const validExt = allowTxt
      ? UNIVERSAL_EXTENSIONS.some((ext) => lower.endsWith(ext))
      : lower.endsWith('.pdf');

    if (!validExt) {
      toast.error(
        allowTxt
          ? 'Supported formats: PDF (.pdf), Text (.txt), Excel (.xlsx), CSV (.csv), or Image Scan (.jpg/.png).'
          : 'Please upload a PDF file (.pdf).'
      );
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      toast.error('File must be 15 MB or smaller.');
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (expectedFlightNumber) {
        formData.append('expectedFlightNumber', expectedFlightNumber);
      }

      const res = await fetch('/api/documents', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body.error || 'Could not upload manifest file.');
      }

      const parsed = (body.parsed as ParsedManifestSummary | undefined) ?? null;

      onChange({
        documentId: body.documentId,
        fileName: body.fileName,
        mimeType: body.mimeType,
        sizeBytes: body.sizeBytes,
        viewUrl: body.viewUrl,
        parsed,
      });

      if (parsed && onParsed) {
        onParsed(parsed);
      }

      if (parsed?.detected && parsed.adultPax !== null) {
        toast.success(
          `Counts filled automatically from ${body.fileName} — please review below.`
        );
      } else {
        toast.success(`Attached ${body.fileName}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setIsUploading(false);
    }
  };

  const buildSampleUrl = (sampleType: 'pdf' | 'txt') => {
    const sampleParams = new URLSearchParams();
    sampleParams.set('sampleType', sampleType);
    if (sampleFlightNumber)
      sampleParams.set('sampleFlight', sampleFlightNumber);
    if (sampleAirlineName) sampleParams.set('airlineName', sampleAirlineName);
    if (sampleAirlineCode) sampleParams.set('airlineCode', sampleAirlineCode);
    if (sampleRoute) sampleParams.set('route', sampleRoute);
    if (typeof sampleAdult === 'number')
      sampleParams.set('adult', String(sampleAdult));
    if (typeof sampleInfant === 'number')
      sampleParams.set('infant', String(sampleInfant));
    return `/api/documents?${sampleParams.toString()}`;
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-foreground">
          {label}
          {required ? <span className="ml-1 text-orange">*</span> : null}
        </span>
        {sampleFlightNumber ? (
          <div className="flex items-center gap-2.5">
            <a
              href={buildSampleUrl('pdf')}
              download
              className="inline-flex items-center gap-1 text-[11px] font-medium text-navy underline-offset-4 hover:underline dark:text-sky-300"
            >
              <Download className="size-3" />
              Sample PDF
            </a>
            {allowTxt ? (
              <a
                href={buildSampleUrl('txt')}
                download
                className="inline-flex items-center gap-1 text-[11px] font-medium text-navy underline-offset-4 hover:underline dark:text-sky-300"
              >
                <Download className="size-3" />
                Sample .txt
              </a>
            ) : null}
          </div>
        ) : null}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={acceptAttr}
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) void uploadFile(picked);
          e.target.value = '';
        }}
      />

      {value ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50/70 p-3 dark:border-emerald-800 dark:bg-emerald-950/30">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600/15 text-emerald-700 dark:text-emerald-400">
                <FileText className="size-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" />
                  <span className="truncate">{value.fileName}</span>
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {fileTypeLabel(value.fileName, value.mimeType)}
                  {value.sizeBytes ? ` · ${formatBytes(value.sizeBytes)}` : ''}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {value.viewUrl ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  asChild
                  className="h-7 gap-1 px-2 text-xs text-navy dark:text-sky-300"
                >
                  <a href={value.viewUrl} target="_blank" rel="noreferrer">
                    <ExternalLink className="size-3" />
                    Open
                  </a>
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => inputRef.current?.click()}
                className="h-7 px-2 text-xs"
              >
                Replace
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Remove attached manifest"
                onClick={() => onChange(null)}
                className="size-7 text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          </div>

          {value.parsed ? (
            <div className="space-y-1.5">
              {value.parsed.detected && value.parsed.adultPax !== null ? (
                <div className="flex items-start gap-2 rounded-lg border border-navy/20 bg-navy/[0.04] px-3 py-2 text-xs text-navy dark:border-sky-800 dark:bg-sky-950/30 dark:text-sky-200">
                  <Sparkles className="mt-0.5 size-3.5 shrink-0 text-orange" />
                  <div>
                    <div className="font-semibold">
                      {value.parsed.summaryText}
                    </div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      Counts were filled automatically below
                      {value.parsed.flightNumber
                        ? ` · Flight ${value.parsed.flightNumber}`
                        : ''}
                      {value.parsed.tailNumber
                        ? ` · Tail ${value.parsed.tailNumber}`
                        : ''}
                      {value.parsed.route ? ` · ${value.parsed.route}` : ''}.
                      Adjust any number if needed.
                    </div>
                  </div>
                </div>
              ) : null}

              {value.parsed.warnings.length > 0 ? (
                <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
                  <div className="space-y-0.5">
                    {value.parsed.warnings.map((w, i) => (
                      <p key={i}>{w}</p>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) void uploadFile(dropped);
          }}
          className={cn(
            'flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-5 text-center transition-colors',
            isDragging
              ? 'border-orange bg-orange/5'
              : 'border-border bg-muted/20 hover:border-navy/40 hover:bg-navy/[0.02]'
          )}
        >
          <UploadCloud className="size-6 text-navy dark:text-sky-300" />
          <p className="mt-1.5 text-xs font-semibold text-foreground">
            {isUploading
              ? 'Reading your manifest file…'
              : allowTxt
                ? 'Drop any airline manifest file here, or click to browse'
                : 'Drop Final Flight Manifest PDF here, or click to browse'}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {allowTxt
              ? 'Supports PDF, .txt, Excel (.xlsx), CSV, or scanned images (.jpg/.png) · Max 15 MB'
              : 'PDF files only (.pdf) · Max 15 MB'}
          </p>
        </div>
      )}

      {helperText ? (
        <p className="text-[11px] text-muted-foreground">{helperText}</p>
      ) : null}
    </div>
  );
}
