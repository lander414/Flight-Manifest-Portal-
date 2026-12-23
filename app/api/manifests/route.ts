import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentSessionUser } from '@/lib/auth/session';
import {
  canLockManifestStage2,
  canSubmitManifestStage1,
  canUploadOnBehalf,
} from '@/lib/domain/rbac';
import { DomainError, fmpRepository } from '@/lib/repositories/fmp-repository';

const ManifestActionSchema = z.object({
  mode: z.enum(['STAGE1', 'STAGE2_LOCK', 'UPLOAD_ON_BEHALF']),
  flightId: z.string().min(1),
  adultPax: z.number().int().min(0),
  infantPax: z.number().int().min(0).default(0),
  exemptPax: z.number().int().min(0).default(0),
  offloadedPax: z.number().int().min(0).default(0),
  offloadReason: z.string().optional(),
  reportedStatus: z
    .enum(['DEPARTED', 'DIVERTED', 'CANCELLED'])
    .default('DEPARTED'),
  submissionChannel: z
    .enum(['PORTAL_WEB', 'PORTAL_CSV', 'UPLOAD_ON_BEHALF'])
    .optional(),
  attachmentId: z.string().optional(),
  attachmentName: z.string().optional(),
  emailReference: z.string().optional(),
});

export async function POST(request: Request) {
  const user = await getCurrentSessionUser();

  try {
    const parsed = ManifestActionSchema.parse(await request.json());

    if (parsed.mode === 'UPLOAD_ON_BEHALF') {
      if (!canUploadOnBehalf(user.role)) {
        return NextResponse.json(
          {
            error:
              'Forbidden: Only Ops Planning, PSC, or System Admin may Upload on Behalf.',
          },
          { status: 403 }
        );
      }
      const flight = fmpRepository.submitStage1Manifest(user, {
        flightId: parsed.flightId,
        adultPax: parsed.adultPax,
        infantPax: parsed.infantPax,
        exemptPax: parsed.exemptPax,
        reportedStatus: parsed.reportedStatus,
        submissionChannel: 'UPLOAD_ON_BEHALF',
        attachmentId: parsed.attachmentId,
        attachmentName: parsed.attachmentName,
        emailReference: parsed.emailReference,
      });
      return NextResponse.json({ flight });
    }

    if (parsed.mode === 'STAGE1') {
      if (!canSubmitManifestStage1(user.role)) {
        return NextResponse.json(
          {
            error:
              'Forbidden: Only Airline Station/HQ or System Admin may upload Stage 1 manifests.',
          },
          { status: 403 }
        );
      }
      const flight = fmpRepository.submitStage1Manifest(user, {
        flightId: parsed.flightId,
        adultPax: parsed.adultPax,
        infantPax: parsed.infantPax,
        exemptPax: parsed.exemptPax,
        reportedStatus: parsed.reportedStatus,
        submissionChannel: parsed.submissionChannel ?? 'PORTAL_WEB',
        attachmentId: parsed.attachmentId,
        attachmentName: parsed.attachmentName,
      });
      return NextResponse.json({ flight });
    }

    // STAGE2_LOCK
    if (!canLockManifestStage2(user.role) && !canUploadOnBehalf(user.role)) {
      return NextResponse.json(
        {
          error:
            'Forbidden: Main Airline HQ account is required to lock Stage 2 manifests.',
        },
        { status: 403 }
      );
    }

    const flight = fmpRepository.lockStage2Manifest(user, {
      flightId: parsed.flightId,
      adultPax: parsed.adultPax,
      infantPax: parsed.infantPax,
      exemptPax: parsed.exemptPax,
      offloadedPax: parsed.offloadedPax,
      offloadReason: parsed.offloadReason,
      reportedStatus: parsed.reportedStatus,
      attachmentId: parsed.attachmentId,
      attachmentName: parsed.attachmentName,
    });

    return NextResponse.json({ flight });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'Invalid manifest payload',
      },
      { status: 400 }
    );
  }
}
