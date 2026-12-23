/**
 * FinJourney AI — Authoritative PostgreSQL Database Seed Script
 *
 * Populates strictly identified synthetic demo users, policies, and initial officer queue cases.
 * Uses upserts so it is 100% idempotent and safe to re-run.
 */

import { PrismaClient } from '@prisma/client';
import policiesData from '../src/data/policies.json';
import officerQueueData from '../src/data/officer-queue.json';
import { DEMO_USERS } from '../src/lib/auth-server';
import type { Policy, OfficerQueueCase } from '../src/types';

const prisma = new PrismaClient();

async function main() {
  console.log('[seed] Starting idempotent PostgreSQL database seed...');

  // 1. Seed Synthetic Users
  for (const [email, user] of Object.entries(DEMO_USERS)) {
    const isCustomer = user.identity.role === 'customer';
    await prisma.user.upsert({
      where: { email },
      update: {
        name: user.identity.name || (isCustomer ? 'Rahul Sharma' : 'Priya Verma'),
        role: user.identity.role,
        memberId: isCustomer && 'memberId' in user.identity ? user.identity.memberId : null,
        officerId: !isCustomer && 'officerId' in user.identity ? user.identity.officerId : null,
        badge: !isCustomer && 'badge' in user.identity ? user.identity.badge : null,
        title: !isCustomer && 'title' in user.identity ? user.identity.title : null,
        pin: user.pin,
      },
      create: {
        email,
        name: user.identity.name || (isCustomer ? 'Rahul Sharma' : 'Priya Verma'),
        role: user.identity.role,
        memberId: isCustomer && 'memberId' in user.identity ? user.identity.memberId : null,
        officerId: !isCustomer && 'officerId' in user.identity ? user.identity.officerId : null,
        badge: !isCustomer && 'badge' in user.identity ? user.identity.badge : null,
        title: !isCustomer && 'title' in user.identity ? user.identity.title : null,
        pin: user.pin,
      },
    });
    console.log(`[seed] Seeded user: ${user.identity.name} (${email})`);
  }

  // 2. Seed Synthetic Policies
  const policies = policiesData as unknown as Policy[];
  for (const pol of policies) {
    await prisma.policy.upsert({
      where: { id: pol.id },
      update: {
        name: pol.name,
        type: pol.type,
        provider: pol.provider,
        premium: pol.premium,
        sumInsured: pol.sumInsured,
        status: pol.status,
        holderMemberId: pol.holder.memberId,
        holderName: pol.holder.name,
        holderAge: pol.holder.age,
        coverageJson: JSON.stringify(pol.coverage),
        exclusionsJson: JSON.stringify(pol.exclusions),
        claimProcessJson: JSON.stringify(pol.claimProcess),
        networkHospitalsJson: JSON.stringify(pol.networkHospitals),
      },
      create: {
        id: pol.id,
        name: pol.name,
        type: pol.type,
        provider: pol.provider,
        premium: pol.premium,
        sumInsured: pol.sumInsured,
        status: pol.status,
        holderMemberId: pol.holder.memberId,
        holderName: pol.holder.name,
        holderAge: pol.holder.age,
        coverageJson: JSON.stringify(pol.coverage),
        exclusionsJson: JSON.stringify(pol.exclusions),
        claimProcessJson: JSON.stringify(pol.claimProcess),
        networkHospitalsJson: JSON.stringify(pol.networkHospitals),
      },
    });
    console.log(`[seed] Seeded policy: ${pol.id} (${pol.name})`);
  }

  // 3. Seed Initial Officer Review Cases & Claims
  const officerCases = officerQueueData as unknown as OfficerQueueCase[];
  for (const c of officerCases) {
    // Ensure claim exists
    await prisma.claim.upsert({
      where: { claimNumber: c.claimId },
      update: {
        policyId: c.policyNumber || 'POL-HEALTH-001',
        memberId: c.customerName === 'Rahul Sharma' ? 'MEM-2024-78432' : 'MEM-GENERIC',
        customerName: c.customerName,
        customerAge: c.customerAge,
        status: 'submitted_for_review',
        type: 'Health Inpatient Reimbursement',
        patientName: c.customerName,
        patientRelation: 'Self',
        hospitalName: c.hospitalName,
        admissionDate: '2026-09-01',
        dischargeDate: '2026-09-05',
        totalBill: 85000,
        deductibles: 6500,
        estimatedPayable: 78500,
      },
      create: {
        id: c.claimId,
        claimNumber: c.claimId,
        policyId: c.policyNumber || 'POL-HEALTH-001',
        memberId: c.customerName === 'Rahul Sharma' ? 'MEM-2024-78432' : 'MEM-GENERIC',
        customerName: c.customerName,
        customerAge: c.customerAge,
        status: 'submitted_for_review',
        type: 'Health Inpatient Reimbursement',
        patientName: c.customerName,
        patientRelation: 'Self',
        hospitalName: c.hospitalName,
        admissionDate: '2026-09-01',
        dischargeDate: '2026-09-05',
        totalBill: 85000,
        deductibles: 6500,
        estimatedPayable: 78500,
      },
    });

    // Ensure human review case is assigned to officer
    await prisma.humanReview.upsert({
      where: { caseId: c.caseId },
      update: {
        claimId: c.claimId,
        officerId: 'PAYTM-ESC-9042',
        priority: c.priority,
        triggerReason: c.triggerReason,
        summary: c.summary,
        aiConfidence: c.aiConfidence,
      },
      create: {
        caseId: c.caseId,
        claimId: c.claimId,
        officerId: 'PAYTM-ESC-9042',
        status: 'pending',
        priority: c.priority,
        triggerReason: c.triggerReason,
        summary: c.summary,
        aiConfidence: c.aiConfidence,
      },
    });
    console.log(`[seed] Seeded queue case: ${c.caseId} (Claim: ${c.claimId})`);
  }

  // 4. Initial System Audit Record
  await prisma.auditEvent.create({
    data: {
      actorId: 'SYSTEM',
      actorRole: 'system',
      action: 'POSTGRES_SCHEMA_SEEDED',
      entityType: 'Database',
      entityId: 'Neon-Postgres',
      detailsJson: JSON.stringify({
        seededAt: new Date().toISOString(),
        users: Object.keys(DEMO_USERS).length,
        policies: policies.length,
        queueCases: officerCases.length,
      }),
    },
  });

  console.log('[seed] PostgreSQL seed completed successfully.');
}

main()
  .catch((e) => {
    console.error('[seed] Error seeding PostgreSQL:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
