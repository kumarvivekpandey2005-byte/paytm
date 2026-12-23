import { NextResponse } from 'next/server';
import { authorizeCustomer, isCustomerAuthorizedForClaim } from '@/lib/authz-server';
import { submitPersistentClaim } from '@/lib/persistence';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  // Authoritative Customer Check
  // Rejects unauthenticated requests with 401, officer role with 403
  const authz = await authorizeCustomer(request);
  if (!authz.authorized) {
    return authz.response;
  }

  const body = await request.json().catch(() => ({}));
  const { claimId, memberId } = body;

  // Client-supplied memberId tampering guard:
  if (memberId && memberId !== authz.customer.memberId) {
    return NextResponse.json(
      { ok: false, error: 'Forbidden: Member identity mismatch' },
      { status: 403 }
    );
  }

  // Claim ownership verification:
  // A customer must not be able to submit another customer's claim by tampering with the claimId
  if (claimId && !(await isCustomerAuthorizedForClaim(authz.customer.memberId, claimId))) {
    return NextResponse.json(
      { ok: false, error: 'Forbidden: Claim ownership verification failed' },
      { status: 403 }
    );
  }

  try {
    // Persist claim to PostgreSQL and auto-route to Officer Review Queue
    const submission = await submitPersistentClaim({
      claimId: claimId || undefined,
      memberId: authz.customer.memberId,
      customerName: authz.customer.name,
      policyId: body.policyId || 'POL-HEALTH-001',
      hospitalName: body.hospitalName || body.claimDetails?.hospitalName,
      admissionDate: body.admissionDate || body.claimDetails?.admissionDate,
      dischargeDate: body.dischargeDate || body.claimDetails?.dischargeDate,
      totalBill: body.totalBill || body.claimDetails?.totalBill,
      patientName: body.patientName || body.claimDetails?.patientName || authz.customer.name,
      patientRelation: body.patientRelation || body.claimDetails?.relation || 'Self',
      documents: body.documents || [],
      activeMismatchScenario: body.activeMismatchScenario,
    });

    const result = {
      ok: true,
      id: submission.claim.id,
      memberId: submission.claim.memberId,
      status: submission.claim.status,
      caseId: submission.humanReview.caseId,
      assignedOfficer: 'Priya Verma (PAYTM-ESC-9042)',
      agentRunId: submission.agentRun.runId,
      readinessScore: submission.readiness?.overallScore,
      contradictionsCount: submission.contradictions?.length || 0,
      message: 'Your claim has been persistently recorded in PostgreSQL and dispatched to Officer Priya Verma for verification.',
      estimatedReviewTime: '3-5 business days',
      submittedAt: submission.claim.createdAt.toISOString(),
      syntheticData: true,
    };

    return NextResponse.json(result);
  } catch (err) {
    console.error('[claim/submit] PostgreSQL persistence error:', err);
    return NextResponse.json(
      { ok: false, error: 'Database persistence error: Failed to record claim in PostgreSQL.' },
      { status: 500 }
    );
  }
}
