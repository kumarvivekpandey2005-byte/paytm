import { NextResponse } from 'next/server';
import { authorizeOfficer } from '@/lib/authz-server';
import { toOfficerCaseView } from '@/lib/data-minimization-server';
import { getOfficerLiveQueue } from '@/lib/persistence';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  // Authoritative Officer Check
  // Rejects unauthenticated requests with 401, customer role with 403
  const authz = await authorizeOfficer(request);
  if (!authz.authorized) {
    return authz.response;
  }

  // Authoritative officerId from the signed session — any ?officerId query param is ignored
  const officerId = authz.officer.officerId;

  try {
    // Retrieve cases from PostgreSQL assigned to this officer
    const rawCases = await getOfficerLiveQueue(officerId);

    // Server-side PII minimization: Mask and filter sensitive fields before returning JSON
    const cases = rawCases.map((c) => toOfficerCaseView(c as unknown as Record<string, unknown>));

    return NextResponse.json({
      ok: true,
      officerId,
      cases,
    });
  } catch (err) {
    console.error('[officer/queue] PostgreSQL fetch error:', err);
    return NextResponse.json(
      { ok: false, error: 'Database error: Failed to fetch officer review cases from PostgreSQL.' },
      { status: 500 }
    );
  }
}
