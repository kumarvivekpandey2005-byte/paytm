import { NextResponse } from 'next/server';
import policies from '@/data/policies.json';
import { getSessionFromRequest } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const session = await getSessionFromRequest(request);

  // Query from PostgreSQL if available
  let allPolicies = policies;
  try {
    const prisma = (await import('@/lib/db')).default;
    const dbPolicies = await prisma.policy.findMany();
    if (dbPolicies.length > 0) {
      allPolicies = dbPolicies.map((p) => ({
        id: p.id,
        name: p.name,
        type: p.type,
        provider: p.provider,
        premium: p.premium,
        sumInsured: p.sumInsured,
        status: p.status as 'active' | 'expired' | 'lapsed',
        holder: {
          name: p.holderName,
          age: p.holderAge,
          memberId: p.holderMemberId,
        },
        coverage: JSON.parse(p.coverageJson),
        exclusions: JSON.parse(p.exclusionsJson),
        claimProcess: JSON.parse(p.claimProcessJson),
        networkHospitals: JSON.parse(p.networkHospitalsJson),
      }));
    }
  } catch {
    // fallback to static JSON if database connection pending
  }

  if (session?.identity?.role === 'customer') {
    // Authenticated customer: return policies associated with this member
    const customerMemberId = session.identity.memberId;
    const customerPolicies = allPolicies.filter(
      (p) => !p.holder?.memberId || p.holder.memberId === customerMemberId
    );
    return NextResponse.json(customerPolicies);
  }

  // Public Catalog View: Strictly strip customer-specific holder PII
  const sanitizedCatalog = allPolicies.map((p) => {
    const copy = { ...p };
    delete (copy as { holder?: unknown }).holder;
    return copy;
  });
  return NextResponse.json(sanitizedCatalog);
}
