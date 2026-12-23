import { NextResponse } from 'next/server';
import { authorizeOfficer } from '@/lib/authz-server';
import { toOfficerCaseView } from '@/lib/data-minimization-server';
import { getOfficerLiveQueue, recordPersistentOfficerDecision } from '@/lib/persistence';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  // Authoritative Officer Check
  const authz = await authorizeOfficer(request);
  if (!authz.authorized) {
    return authz.response;
  }

  const { id } = await params;
  const officerId = authz.officer.officerId;

  try {
    // Retrieve cases assigned to this officer from PostgreSQL
    const queueList = await getOfficerLiveQueue(officerId);
    const foundCase = queueList.find((c) => c.caseId === id);

    if (!foundCase) {
      // 404 / 403 generic safe response
      return NextResponse.json(
        { ok: false, error: 'Case not found or access denied' },
        { status: 404 }
      );
    }

    // Server-side PII minimization before returning JSON
    const minimizedCase = toOfficerCaseView(foundCase as unknown as Record<string, unknown>);

    return NextResponse.json({
      ok: true,
      case: minimizedCase,
    });
  } catch (err) {
    console.error(`[officer/case/${id}] PostgreSQL fetch error:`, err);
    return NextResponse.json(
      { ok: false, error: 'Database error: Failed to fetch case from PostgreSQL.' },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  // Authoritative Officer Check
  const authz = await authorizeOfficer(request);
  if (!authz.authorized) {
    return authz.response;
  }

  const { id } = await params;
  const officerId = authz.officer.officerId;

  const body = await request.json().catch(() => ({}));
  const { decision, notes } = body;

  if (!decision || !['approve', 'reject', 'request_info'].includes(decision)) {
    return NextResponse.json(
      { ok: false, error: 'Invalid decision: Must be approve, reject, or request_info' },
      { status: 400 }
    );
  }

  try {
    const success = await recordPersistentOfficerDecision(id, officerId, decision, notes);
    if (!success) {
      return NextResponse.json(
        { ok: false, error: 'Case not found or unauthorized for this officer' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      caseId: id,
      decision,
      officerId,
      updatedAt: new Date().toISOString(),
      message: `Case ${id} status updated to ${decision} in PostgreSQL with immutable audit log.`,
    });
  } catch (err) {
    console.error(`[officer/case/${id}] PostgreSQL decision error:`, err);
    return NextResponse.json(
      { ok: false, error: 'Database error: Failed to record decision in PostgreSQL.' },
      { status: 500 }
    );
  }
}
