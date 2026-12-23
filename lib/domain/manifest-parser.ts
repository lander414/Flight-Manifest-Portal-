/**
 * Smart Manifest Auto-Reader for real airline manifest formats received by
 * Clark International Airport (CRK) Operations & Resource teams:
 *  - Sunlight Air DCS PDF (M / F / C / I with seat / I on lap / PASSENGER TOTAL)
 *  - Jin Air / Korean Air Detail Report PDF (TOTAL ACCEPTED / TTL PAX / INF / REGN)
 *  - Emirates DCS .txt exports (PAX BY REFERENCES w/ cabin totals & CKIN-EX, and ICAO PAX MANIFEST)
 *  - ICAO Annex 9 Appendix 1 General Declaration PDF (auto-warns if Crew/Arrival GD uploaded)
 *  - LIPAD Sample Manifest PDF
 */

export type DetectedManifestKind =
  'PASSENGER_MANIFEST' | 'GENERAL_DECLARATION' | 'UNKNOWN';

export interface ParsedManifestSummary {
  detected: boolean;
  formatLabel: string;
  documentKind: DetectedManifestKind;
  flightNumber: string | null;
  route: string | null;
  tailNumber: string | null;
  adultPax: number | null;
  infantPax: number | null;
  exemptPax: number | null;
  offloadedPax: number | null;
  totalPax: number | null;
  warnings: string[];
  summaryText: string;
}

function normalizeFlightCode(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '');
  // Normalize leading zero in carrier codes like EK0338 -> EK338 or LJ046 -> LJ46
  const m = cleaned.match(/^([A-Z0-9]{2})0+(\d+)$/);
  if (m) return `${m[1]}${m[2]}`;
  return cleaned;
}

export function flightNumbersMatch(a: string, b: string): boolean {
  return normalizeFlightCode(a) === normalizeFlightCode(b);
}

export function parseManifestText(
  rawText: string,
  expectedFlightNumber?: string
): ParsedManifestSummary {
  const text = rawText.replace(/\r\n/g, '\n');
  const warnings: string[] = [];

  const finalize = (
    partial: Omit<ParsedManifestSummary, 'warnings' | 'summaryText'>
  ): ParsedManifestSummary => {
    if (
      expectedFlightNumber &&
      partial.flightNumber &&
      !flightNumbersMatch(partial.flightNumber, expectedFlightNumber)
    ) {
      warnings.push(
        `Check flight number: this file mentions ${partial.flightNumber}, while you selected ${expectedFlightNumber}.`
      );
    }

    const parts: string[] = [];
    if (partial.adultPax !== null) {
      parts.push(
        `${partial.adultPax} ${partial.adultPax === 1 ? 'Adult' : 'Adults'}`
      );
    }
    if (partial.infantPax !== null) {
      parts.push(
        `${partial.infantPax} ${partial.infantPax === 1 ? 'Infant' : 'Infants'}`
      );
    }
    if (partial.exemptPax !== null && partial.exemptPax > 0) {
      parts.push(`${partial.exemptPax} Exempted`);
    }
    if (partial.totalPax !== null) {
      parts.push(`Total: ${partial.totalPax}`);
    }

    const summaryText =
      parts.length > 0
        ? `Auto-read from ${partial.formatLabel}: ${parts.join(' · ')}`
        : `Attached ${partial.formatLabel}. Please review and confirm the passenger counts below.`;

    return {
      ...partial,
      warnings,
      summaryText,
    };
  };

  // 1. ICAO General Declaration (e.g. VietJet GD PDF)
  if (
    /GENERAL\s+DECLARATION/i.test(text) ||
    /ICAO\s+ANNEX\s+9\s+APPENDIX\s+1/i.test(text)
  ) {
    const flt = text.match(/Flight\s+([A-Z0-9]{2}\d{2,4})/i)?.[1] ?? null;
    const reg = text.match(/Registration\s+([A-Z0-9-]{4,10})/i)?.[1] ?? null;
    const dep = text.match(/Departure\s+from\s+([A-Z]{3})/i)?.[1];
    const arr = text.match(/Arrival\s+at\s+([A-Z]{3})/i)?.[1];
    const route = dep && arr ? `${dep} → ${arr}` : null;
    const embarkingMatch = text.match(/Embarking:[ \t]+(\d{1,3})\b/i);
    const embarkingCount = embarkingMatch ? Number(embarkingMatch[1]) : null;

    if (arr === 'CRK' && dep !== 'CRK') {
      warnings.push(
        `This file appears to be an Arrival General Declaration (${dep} → CRK), not a CRK Departure Passenger Manifest.`
      );
    } else {
      warnings.push(
        'This looks like a General Declaration (crew / routing form). Please confirm passenger counts or upload the full Departure Passenger Manifest.'
      );
    }

    return finalize({
      detected: true,
      formatLabel: 'General Declaration (GD)',
      documentKind: 'GENERAL_DECLARATION',
      flightNumber: flt ? flt.toUpperCase() : null,
      route,
      tailNumber: reg ? reg.toUpperCase() : null,
      adultPax: embarkingCount,
      infantPax: embarkingCount !== null ? 0 : null,
      exemptPax: 0,
      offloadedPax: 0,
      totalPax: embarkingCount,
    });
  }

  // 2. LIPAD Generated Sample Manifest PDF
  if (/FINAL\s+FLIGHT\s+PASSENGER\s+MANIFEST/i.test(text)) {
    const flt = text.match(/Flight\s+([A-Z0-9]{2,3}-?\d{2,4})/i)?.[1] ?? null;
    const adult = text.match(/Adult\s+Passengers\s+(\d+)/i)?.[1];
    const infant = text.match(/Infant\s+Passengers[^0-9]*?(\d+)/i)?.[1];
    const exempt = text.match(/Exempted\s+Passengers[^0-9]*?(\d+)/i)?.[1];
    const offloaded = text.match(/Self-Offloaded\s+Passengers\s+(\d+)/i)?.[1];

    const adultPax = adult !== undefined ? Number(adult) : null;
    const infantPax = infant !== undefined ? Number(infant) : 0;
    const exemptPax = exempt !== undefined ? Number(exempt) : 0;
    const offloadedPax = offloaded !== undefined ? Number(offloaded) : 0;

    return finalize({
      detected: adultPax !== null,
      formatLabel: 'LIPAD Manifest PDF',
      documentKind: 'PASSENGER_MANIFEST',
      flightNumber: flt ? flt.toUpperCase() : null,
      route: null,
      tailNumber: null,
      adultPax,
      infantPax,
      exemptPax,
      offloadedPax,
      totalPax: adultPax !== null ? adultPax + infantPax : null,
    });
  }

  // 3. Sunlight Air DCS PDF (FLIGHT # 2R989 ... PASSENGER M / F / C / I with seat / I on lap / PASSENGER TOTAL)
  if (/PASSENGER\s+TOTAL/i.test(text) && /I\s+on\s+lap/i.test(text)) {
    const flt = text.match(/FLIGHT\s*#\s*([A-Z0-9]{2}\d{2,4})/i)?.[1] ?? null;
    const dep = text.match(/Departure:\s*([A-Z]{3})/i)?.[1];
    const arr = text.match(/Arrival:\s*([A-Z]{3})/i)?.[1];
    const male = Number(text.match(/PASSENGER\s+M\s+(\d+)/i)?.[1] ?? '0');
    const female = Number(text.match(/\bF\s+(\d+)/)?.[1] ?? '0');
    const child = Number(text.match(/\bC\s+(\d+)/)?.[1] ?? '0');
    const infSeat = Number(text.match(/I\s+with\s+seat\s+(\d+)/i)?.[1] ?? '0');
    const infLap = Number(text.match(/I\s+on\s+lap\s+(\d+)/i)?.[1] ?? '0');
    const totalMatch = text.match(/PASSENGER\s+TOTAL\s+(\d+)/i)?.[1];

    const infantPax = infSeat + infLap;
    const totalPax =
      totalMatch !== undefined
        ? Number(totalMatch)
        : male + female + child + infantPax;
    const adultPax = Math.max(0, totalPax - infantPax);

    return finalize({
      detected: true,
      formatLabel: 'Airline Manifest PDF (Sunlight / DCS)',
      documentKind: 'PASSENGER_MANIFEST',
      flightNumber: flt ? flt.toUpperCase() : null,
      route: dep && arr ? `${dep} → ${arr}` : null,
      tailNumber: null,
      adultPax,
      infantPax,
      exemptPax: 0,
      offloadedPax: 0,
      totalPax,
    });
  }

  // 4. Jin Air / Korean Air Passenger Manifest Detail Report PDF
  if (
    /Passenger\s+Manifest\s+Detail\s+Report/i.test(text) ||
    /TOTAL\s+ACCEPTED[\s\S]{0,80}TTL\s+PAX:\s*\d+/i.test(text)
  ) {
    const flt =
      text.match(
        /\b([A-Z]{2}\d{2,4})\s*(?:\/[A-Z0-9*]+)?\s+\d{1,2}-[A-Za-z]{3}-\d{4}/i
      )?.[1] ?? null;
    const reg = text.match(/REGN\s+([A-Z0-9-]{4,10})/i)?.[1] ?? null;
    const stn = text.match(/\b([A-Z]{3})\s*-\s*([A-Z]{3})\b/);
    const ttlMatch = text.match(/TTL\s+PAX:\s*(\d+)/i)?.[1];
    const infMatch = text.match(/\bINF:\s*(\d+)/i)?.[1];

    const adultPax = ttlMatch !== undefined ? Number(ttlMatch) : null;
    const infantPax = infMatch !== undefined ? Number(infMatch) : 0;

    return finalize({
      detected: adultPax !== null,
      formatLabel: 'Passenger Manifest Detail Report (PDF)',
      documentKind: 'PASSENGER_MANIFEST',
      flightNumber: flt ? flt.toUpperCase() : null,
      route: stn ? `${stn[1]} → ${stn[2]}` : null,
      tailNumber: reg ? reg.toUpperCase() : null,
      adultPax,
      infantPax,
      exemptPax: 0,
      offloadedPax: 0,
      totalPax: adultPax !== null ? adultPax + infantPax : null,
    });
  }

  // 5. Emirates DCS Text Export — PAX BY REFERENCES (.txt)
  if (/LIST\s+OF\s*-\s*PAX\s+ACCEPTED\s+BY\s+REF\s+NR/i.test(text)) {
    const headerLine = text.match(
      /^\s*([A-Z]{2}\d{3,4})\s+\d{2}[A-Z]{3}\s+([A-Z]{3})\s+([A-Z]{3})/m
    );
    const flt = headerLine?.[1] ?? null;
    const route = headerLine ? `${headerLine[2]} → ${headerLine[3]}` : null;

    // Cabin summary line like "14J      182Y" or "2F 14J 182Y"
    const cabinLine = text.match(
      /LIST\s+OF\s*-\s*PAX\s+ACCEPTED\s+BY\s+REF\s+NR\s+([^\n]+)/i
    )?.[1];
    let cabinTotal = 0;
    if (cabinLine) {
      for (const m of cabinLine.matchAll(/(\d+)[FJWY]/g)) {
        cabinTotal += Number(m[1]);
      }
    }

    const lines = text.split('\n');
    let numberedRows = 0;
    let infantRows = 0;
    let exemptMarkers = 0;

    for (const line of lines) {
      if (/^\s*\d+\./.test(line)) {
        numberedRows += 1;
        // Seat + gender/pax-type column e.g. "28J F", "46K C", "12A I"
        if (/\b\d{2}[A-K]\s+I\b/.test(line)) {
          infantRows += 1;
        }
        // Exemption remarks such as CKIN-EX/ or CKIN-X
        if (/CKIN-EX|CKIN-X/i.test(line)) {
          exemptMarkers += 1;
        }
      }
    }

    const totalPax = cabinTotal > 0 ? cabinTotal : numberedRows;
    const adultPax = Math.max(0, totalPax - infantRows);

    if (exemptMarkers > 0) {
      warnings.push(
        `Detected ${exemptMarkers} passenger line(s) marked with CKIN-EX / CKIN-X (possible exemptions—please verify supporting proofs).`
      );
    }

    return finalize({
      detected: totalPax > 0,
      formatLabel: 'Airline DCS Text Manifest (PAX BY REFERENCES)',
      documentKind: 'PASSENGER_MANIFEST',
      flightNumber: flt ? normalizeFlightCode(flt) : null,
      route,
      tailNumber: null,
      adultPax,
      infantPax: infantRows,
      exemptPax: exemptMarkers,
      offloadedPax: 0,
      totalPax,
    });
  }

  // 6. Emirates / ICAO Annex 9 Appendix 2 Text Manifest (PAX MANIFEST .txt — name list only)
  if (/ICAO\s+ANNEX\s+9\s+APPENDIX\s+2/i.test(text)) {
    const fltLine = text.match(
      /^\s*([A-Z0-9-]{4,8})\s+([A-Z]{2}\d{2,4})\s+\d{2}[A-Z]{3}/m
    );
    const tail = fltLine?.[1] ?? null;
    const flt = fltLine?.[2] ?? null;

    // Count two-column passenger entries (each non-header uppercase name line can have 1 or 2 names)
    let estimatedNames = 0;
    const lines = text.split('\n');
    let inNames = false;
    for (const rawLine of lines) {
      const line = rawLine.trimEnd();
      if (/SURNAME\s+INITIALS/i.test(line)) {
        inNames = true;
        continue;
      }
      if (/PASSENGER\s+MANIFEST|ICAO\s+ANNEX|FROM\s+CLARK/i.test(line)) {
        inNames = false;
        continue;
      }
      if (!inNames || !line.trim()) continue;
      if (
        /UNITED\s+ARAB\s+EMIRATES|DUBAI\s+/i.test(line) &&
        line.trim().length < 32
      ) {
        continue;
      }
      const left = line.slice(0, 33).trim();
      const right = line.slice(33).trim();
      if (left && /[A-Z]{2,}/.test(left)) estimatedNames += 1;
      if (right && /[A-Z]{2,}/.test(right)) estimatedNames += 1;
    }

    warnings.push(
      'This ICAO name-list manifest does not include a separate Adult vs. Infant summary—please confirm counts or upload the PAX BY REFERENCES file.'
    );

    return finalize({
      detected: estimatedNames > 0,
      formatLabel: 'ICAO Passenger Name List (.txt)',
      documentKind: 'PASSENGER_MANIFEST',
      flightNumber: flt ? normalizeFlightCode(flt) : null,
      route: null,
      tailNumber: tail,
      adultPax: estimatedNames > 0 ? estimatedNames : null,
      infantPax: 0,
      exemptPax: 0,
      offloadedPax: 0,
      totalPax: estimatedNames > 0 ? estimatedNames : null,
    });
  }

  // 7. Generic fallback scanner
  const genericTotal = text.match(/(?:TTL|TOTAL)\s+PAX[:\s]+(\d+)/i)?.[1];
  const genericInf = text.match(/\bINF(?:ANT)?S?[:\s]+(\d+)/i)?.[1];
  if (genericTotal !== undefined) {
    const total = Number(genericTotal);
    const inf = genericInf !== undefined ? Number(genericInf) : 0;
    return finalize({
      detected: true,
      formatLabel: 'Uploaded Manifest File',
      documentKind: 'PASSENGER_MANIFEST',
      flightNumber: null,
      route: null,
      tailNumber: null,
      adultPax: Math.max(0, total - inf),
      infantPax: inf,
      exemptPax: 0,
      offloadedPax: 0,
      totalPax: total,
    });
  }

  return {
    detected: false,
    formatLabel: 'Uploaded Manifest File',
    documentKind: 'UNKNOWN',
    flightNumber: null,
    route: null,
    tailNumber: null,
    adultPax: null,
    infantPax: null,
    exemptPax: null,
    offloadedPax: null,
    totalPax: null,
    warnings: [],
    summaryText:
      'File attached! Enter or confirm the passenger counts below before submitting.',
  };
}
