# AWN Visual Redesign — Implementation Notes

## Safety and rollback
- Repository: `AbuMnif/RahmaMosqueSystem`
- Production branch: `main`
- Baseline commit inspected: `82a7926bb4f9c5c6f4ce1ea5a2252f1d27128182`
- Exact rollback branch: `backup/pre-visual-redesign-2027-01-02`
- Isolated implementation branch: `redesign/awn-visual-2027-01`
- The rollback branch was compared with `main` and was identical at creation time.
- No production branch ref has been moved and no database/schema/auth/environment changes have been made.

## Initial architecture inventory (verified entry points)
- Next.js `16.3.5`, React `19.1.0`.
- Root layout and shared styles: `app/layout.js`, `app/globals.css`, `app/ui.css`, `app/device-responsive.css`, `app/design-system.css`.
- Shared application header and account preview: `app/components/AppHeader.js`, `app/components/AppHeader.css`.
- Loading/navigation primitives: `app/components/ui/Loaders.js`, `app/components/NavigationProgress.js`.
- Confirmed dashboard routes: `/dashboard`, `/dashboard/students`, `/dashboard/classes`, `/dashboard/educational-records`, `/dashboard/teacher-attendance`, `/dashboard/accounts`, `/dashboard/activities`, `/dashboard/monitoring`, `/dashboard/guardian`.
- Route-level authorization remains in the existing page entry points. The new navigation groups mirror the role-specific dashboard module map and do not change route guards.

## Daily educational evaluation
- Entry/data orchestration: `app/dashboard/daily-evaluations/DailyEvaluationsClient.js`.
- Current input component: `app/dashboard/daily-evaluations/EvaluationEntry.js`.
- Input styles: `app/dashboard/daily-evaluations/evaluation-entry.css`.
- Existing criteria and scoring are retained: 2, 1, 0, and excused; the existing prayer applicability behavior is unchanged.
- Existing IndexedDB draft persistence, offline operation queue, batch API request, and sync notification flow were not modified.
- Existing single-student entry remains available. A new optional whole-class grid provides direct score controls for every visible student, avoiding repeated next-student navigation on desktop. Search and the incomplete-only filter apply to both views.
- The current single-student flow requires one direct selection per applicable criterion, plus student navigation; the whole-class grid removes the repeated navigation step. Existing class-wide fill and per-criterion bulk actions remain in place.

## Export integrity — protected areas
- `lib/exportUtils.js` is protected and was not modified. It contains the ExcelJS workbook construction, worksheet layout, formatting, and download implementation.
- `app/dashboard/daily-evaluations/DailyEvaluationsClient.js` contains the existing export payload construction and `exportWorkbook` call; those sections were not modified.
- The daily evaluation PDF/print path uses `window.print()` and print rules in `app/dashboard/daily-evaluations/page.css`; these were not modified.
- Package dependencies include `exceljs`, `xlsx`, `jspdf`, and `html2canvas`. Other export call sites still require a complete repository-wide inventory before the export audit can be marked complete.
- The new shared visual stylesheet and new rapid-entry styles are scoped to `@media screen` so they do not override print rendering.

## Changes on the redesign branch so far
- Added `app/awn-visual-refresh.css` for centralized screen-only visual tokens and cross-page presentation.
- Loaded the stylesheet from `app/layout.js`.
- Added a role-aware navigation drawer to the shared header, using existing dashboard route destinations and role groups.
- Added an optional whole-class quick-entry view to the existing evaluation component.
- No export generator, API route, Supabase schema, RLS policy, authentication, service worker, offline store, or calculation logic has been changed.

## Verification status
- GitHub Actions build run `53216409264` completed successfully for commit `ccd0c78740f4aad9453c296fa1351fa088bf32e3`.
- That successful build preceded the later shared-header navigation changes. The latest branch head still needs its own successful build result.
- Latest verified branch head at this update: `067a5811f0cf7c6b2413eb1ac3e59b9d472a5312`.
- GitHub Actions run `53217596804` completed successfully for the keyboard-accessibility code change (`9bb0b94d2f480ba6f215a7846ab0d44b076a8cb9`), including the Next.js production build step.
- GitHub Actions run `53217603923` completed successfully for the latest branch head, including the Next.js production build step.
- Vercel reported `success` for the latest branch head. This confirms the branch deployment check, not a manual visual QA session.
- The visual layer now covers the shared app chrome, dashboard, students, classes, educational records, daily evaluation entry, teacher attendance, guardian workspace, activities, accounts, monitoring, student registration, login, public entry page, shared dialogs/toasts, and loading/error states.
- The daily evaluation quick-entry keeps the existing scoring and save callbacks; it adds a whole-class grid and consistent line-art controls. No quantitative before/after click-count or usability test has yet been performed.
- No file whose name or role indicates PDF/Excel/export generation was changed in the branch comparison. This is a source-change audit only; binary output equivalence has not been measured.
- Full page-by-page visual QA on phone/tablet/desktop, real-device PWA/offline shell and resync regression, and before/after export-output comparison remain outstanding. The existing offline-sync engine suite has since been added to branch CI and passed.


## Continued implementation — collapsible navigation
- Added a desktop collapsed/expanded navigation rail state to the shared application header; it retains the role-filtered navigation groups and active-route state.
- The mobile drawer remains full-width and touch-oriented; the collapse control is hidden on small screens.
- The control has accessible labels and reduced-motion-compatible transitions.
- Files changed for this addition: `app/components/AppHeader.js` and `app/components/AppHeader.css`.
- This is a presentation/navigation affordance only; route destinations and role filtering are unchanged.

- Navigation keyboard accessibility refinement: opening the drawer moves focus into it, Tab/Shift+Tab remain within the modal drawer, Escape closes it, and focus returns to the trigger. The existing role-based link filtering and destinations are unchanged.


## Additional verification update — 2027-01-02
- The desktop navigation drawer now has keyboard focus handling: focus moves inside on open, Tab/Shift+Tab are trapped in the dialog, Escape closes it, and focus returns to the trigger.
- The new shared and page-level visual stylesheets are wrapped in `@media screen`; existing print rendering rules remain in their original page stylesheet.
- Confirmed by source comparison that `lib/exportUtils.js`, `DailyEvaluationsClient.js`, `TeacherAttendanceClient.js`, and both related page CSS files have no changes relative to `main`. The export generator and payload sources remain untouched. Actual binary export output comparison has not been performed.
- Commit `360a55b9fdbed18aa4d93d1f08c656f85fa046c1`: GitHub Actions build successful (run `53217603923`) and Vercel check successful.
- Latest branch head `52bd492f25e96945919a16612e7b5e9dbda312f4`: GitHub Actions build successful (run `53217683062`, including the Next.js production build step) and Vercel check successful.
- A Vercel preview hostname was identified from the deployment feedback check, but this environment could not open the preview page for visual inspection. No claim of manual browser QA is made.
- Remaining: role-by-role visual walkthrough on real device sizes, offline/PWA queue and resync regression, hands-on evaluation flow test, and safe fixture-based PDF/Excel output comparison.
- Exact Git blob SHA comparisons against `main` confirm no changes to `lib/exportUtils.js`, the daily-evaluation client and print stylesheet, teacher-attendance client and print stylesheet, `lib/educationalOfflineStore.js`, `public/educational-sw.js`, `lib/previewAccess.js`, `lib/offlineSync.js`, or `lib/offlineSyncEngine.js`.


## Automated regression CI
- Updated `.github/workflows/educational-offline-build.yml` to run `npm test` before `npm run build` on redesign branches and pull requests to `main`.
- The suite contains 18 offline-sync scenarios covering offline queue retention, automatic sync, duplicate prevention, retries/backoff, timeout, independent and ordered operations, 401/403 handling, conflicts, legacy operations, and query behavior.
- Run `53217792558` on commit `607fd31a3c020789426dc93e0a874e5650daa945`: offline-sync regression tests passed; Next.js production build passed; Vercel check passed.


## Latest navigation and regression update — 2027-01-02
- Collapsed desktop navigation now exposes accessible names/tooltips for icon-only links; mobile opening focuses the first visible drawer control (the collapse control is hidden on mobile), Tab/Shift+Tab stay in the dialog, Escape closes it, and focus returns to the trigger.
- Guardian navigation has one destination for the combined children/activities workspace, avoiding two active links pointing to the same route.
- Role-route review compared the new navigation groups with existing page-level guards for admin, supervisor, platform supervisor, teacher, and guardian. The groups expose only destinations already allowed by those page guards; no route guard or authorization code was changed.
- Commit `88599fbd3ef5d448386d30171e4f549d406b7d84`: offline-sync tests and Next.js build passed; Vercel check passed.
- Latest code commit `067a5811f0cf7c6b2413eb1ac3e59b9d472a5312`: offline-sync tests and Next.js build passed (run `53217948982`); Vercel check passed.
- Visual QA on the live preview is still not possible from this execution environment, so device-level visual checks remain open.
