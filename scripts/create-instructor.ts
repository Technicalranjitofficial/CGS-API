/**
 * One-shot script: create a dummy instructor in MongoDB via Prisma.
 * Run with:  npx ts-node -r tsconfig-paths/register scripts/create-instructor.ts
 */

import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const email = 'instructor@codepath.dev';

  // Avoid duplicates
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log('Instructor already exists:', existing.id);
    console.log('Email:', existing.email);
    return;
  }

  const hashedPassword = await bcrypt.hash('Instructor@1234', 12);

  const instructor = await prisma.user.create({
    data: {
      email,
      password:         hashedPassword,
      name:             'Ranjit Sharma',
      role:             'INSTRUCTOR',
      emailVerified:    true,
      provider:         'CREDENTIALS',
      isActive:         true,
      avatar:           'https://api.dicebear.com/7.x/avataaars/svg?seed=ranjit',
      instructorTitle:  'Senior Full Stack Engineer · Ex-Amazon',
      instructorBio:    'I\'m a full-stack engineer with 8+ years of experience building products at scale. I\'ve worked at Amazon and multiple funded startups. I specialise in React, Node.js, and cloud architecture. My courses are project-based — real code, real deployments, no fluff.',
      instructorSocials: {
        twitter:  'https://twitter.com/ranjit_dev',
        linkedin: 'https://linkedin.com/in/ranjit-sharma',
        github:   'https://github.com/ranjit-dev',
        youtube:  '',
      },
    },
    select: {
      id:              true,
      email:           true,
      name:            true,
      role:            true,
      instructorTitle: true,
      instructorBio:   true,
      createdAt:       true,
    },
  });

  console.log('✅ Instructor created successfully!');
  console.log('─────────────────────────────────────');
  console.log('ID:       ', instructor.id);
  console.log('Name:     ', instructor.name);
  console.log('Email:    ', instructor.email);
  console.log('Role:     ', instructor.role);
  console.log('Title:    ', instructor.instructorTitle);
  console.log('Password:  Instructor@1234');
  console.log('─────────────────────────────────────');
}

main()
  .catch((e) => { console.error('❌ Error:', e); process.exit(1); })
  .finally(() => prisma.$disconnect());
