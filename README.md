# EduSphere

A multi-school education, learning and examination platform for nursery, primary and secondary schools. This repository is independent of the APC Election Monitor project.

## Current build
- Responsive landing page and mobile navigation
- School registration interest form (browser preview only)
- Role-based sign-in screen design (not connected to authentication)
- Product sections for administration, digital classrooms, CBT, results and parents
- PWA manifest, service worker and offline fallback
- Initial multi-tenant PostgreSQL schema in `supabase/schema.sql`

## Preview
Enable GitHub Pages in **Settings → Pages → Deploy from a branch → main → / (root)**. The site will then be available at:
`https://thomasblessings20-beep.github.io/Edusphere/`

## Important security status
The current front-end is a prototype. The registration form stores a demonstration request in the current browser only. Login is intentionally not represented as working authentication. Do not enter real student data or conduct real examinations yet.

Before production, create a **new, dedicated Supabase project for EduSphere**. Never reuse the APC Election Monitor project's database or credentials. Apply and test the SQL schema, enable email authentication, configure row-level security, storage policies, backups, and server-side authorization. Keep service-role credentials off the client.

## Planned implementation stages
1. Secure platform and school onboarding, tenant isolation and role permissions
2. Student, teacher, parent, class and subject management
3. Lesson plans, notes, assignments and file storage
4. Question bank, CBT sessions, autosave, submission and marking
5. Results, report cards, attendance and analytics
6. PWA polish, accessibility, audit trails, backups and production testing

## Local preview
Open `index.html` in a browser or serve this directory with any static web server.