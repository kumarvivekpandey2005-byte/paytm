import { NextResponse } from 'next/server';
import { authorizeCustomer, isCustomerAuthorizedForClaim } from '@/lib/authz-server';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  // Authoritative Customer Check
  // Rejects unauthenticated requests with 401, officer role with 403
  const authz = await authorizeCustomer(request);
  if (!authz.authorized) {
    return authz.response;
  }

  const { id } = await params;

  // Resource ownership verification:
  // Server verifies that this claim belongs to the authenticated customer
  if (!(await isCustomerAuthorizedForClaim(authz.customer.memberId, id))) {
    // 403 Forbidden - generic safe response without revealing existence of other claims
    return NextResponse.json(
      { ok: false, error: 'Access denied' },
      { status: 403 }
    );
  }

  // Retrieve live claim from PostgreSQL database
  const { getPersistentClaimById } = await import('@/lib/persistence');
  const persistentClaim = await getPersistentClaimById(id);

  if (persistentClaim) {
    const createdDateStr = persistentClaim.createdAt instanceof Date
      ? persistentClaim.createdAt.toISOString().split('T')[0]
      : String(persistentClaim.createdAt).split('T')[0];

    return NextResponse.json({
      id: persistentClaim.id,
      status: persistentClaim.status,
      type: persistentClaim.type,
      patient: {
        name: persistentClaim.patientName,
        relation: persistentClaim.patientRelation,
      },
      hospital: {
        name: persistentClaim.hospitalName,
        admissionDate: persistentClaim.admissionDate,
        dischargeDate: persistentClaim.dischargeDate,
        totalBill: persistentClaim.totalBill,
      },
      estimatedSettlement: `₹${persistentClaim.estimatedPayable.toLocaleString('en-IN')}`,
      deductibles: persistentClaim.deductibles,
      readinessScore: persistentClaim.readinessAssessments?.[0]?.overallScore,
      contradictions: persistentClaim.contradictions || [],
      documents: persistentClaim.documents,
      timeline: [
        { step: 'Claim Initiated', date: createdDateStr, status: 'completed' },
        { step: 'Documents Uploaded', date: createdDateStr, status: 'completed' },
        { step: 'Documents Verified', date: createdDateStr, status: 'completed' },
        { step: 'Submitted for Review', date: createdDateStr, status: 'completed' },
        { step: 'Insurer Review', date: null, status: 'current' },
        { step: 'Settlement', date: null, status: 'upcoming' },
      ],
      createdAt: persistentClaim.createdAt instanceof Date ? persistentClaim.createdAt.toISOString() : persistentClaim.createdAt,
      syntheticData: true,
    });
  }

  // Fallback view for pre-existing synthetic claim IDs
  const claim = {
    id,
    status: 'submitted_for_review',
    type: 'hospitalization',
    patient: {
      name: authz.customer.name || 'Rahul Sharma',
      relation: 'self',
    },
    hospital: {
      name: 'Apollo Hospital, Delhi',
      admissionDate: '2026-09-01',
      dischargeDate: '2026-09-05',
      totalBill: 85000,
    },
    estimatedSettlement: '₹78,200',
    timeline: [
      { step: 'Claim Initiated', date: '2026-09-10', status: 'completed' },
      { step: 'Documents Uploaded', date: '2026-09-10', status: 'completed' },
      { step: 'Documents Verified', date: '2026-09-11', status: 'completed' },
      { step: 'Submitted for Review', date: '2026-09-13', status: 'current' },
      { step: 'Insurer Review', date: null, status: 'upcoming' },
      { step: 'Settlement', date: null, status: 'upcoming' },
    ],
    createdAt: '2026-09-10T14:30:00Z',
    syntheticData: true,
  };

  return NextResponse.json(claim);
}
