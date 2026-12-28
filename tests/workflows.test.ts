import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Phase 5 — GitHub Actions CI/CD & PR Preview Policies', () => {
  it('enforces GitHub Free optimizations, fail-fast order, and safe production CD in ci.yml', () => {
    const ci = readFileSync(resolve(process.cwd(), '.github/workflows/ci.yml'), 'utf8');

    expect(ci).toContain('runs-on: ubuntu-latest');
    expect(ci).toContain('contents: read');
    expect(ci).toContain('cache: npm');
    expect(ci).toContain('timeout-minutes: 10');
    expect(ci).toContain('timeout-minutes: 15');
    expect(ci).toContain('cancel-in-progress: true');
    expect(ci).toContain('group: deploy-production');
    expect(ci).toContain('cancel-in-progress: false');
    expect(ci).toContain('needs: [quality, e2e]');
    expect(ci).toContain('~/.cache/ms-playwright');
    expect(ci).toContain('if: failure()');
    expect(ci).toContain('retention-days: 5');
    expect(ci).toContain('if-no-files-found: ignore');
    expect(ci).toContain('Post-deploy HTTP smoke check');
    expect(ci).not.toContain('pull_request_target');
  });

  it('enforces safe PR preview triggers (no pull_request_target, no forks, no drafts, 7d channel, single comment)', () => {
    const preview = readFileSync(resolve(process.cwd(), '.github/workflows/preview.yml'), 'utf8');

    expect(preview).toContain('pull_request:');
    expect(preview).not.toContain('pull_request_target');
    expect(preview).toContain('github.event.pull_request.draft == false');
    expect(preview).toContain('github.event.pull_request.head.repo.full_name == github.repository');
    expect(preview).toContain('pull-requests: write');
    expect(preview).toContain('channelId: pr-${{ github.event.pull_request.number }}');
    expect(preview).toContain('expires: 7d');
    expect(preview).toContain('<!-- engboost-pr-preview -->');
    expect(preview).toContain('updateComment');
  });

  it('keeps firebase.json valid JSON pointing to dist and firestore.rules', () => {
    const raw = readFileSync(resolve(process.cwd(), 'firebase.json'), 'utf8');
    const parsed = JSON.parse(raw) as { firestore?: { rules?: string }; hosting?: { public?: string } };
    expect(parsed.firestore?.rules).toBe('firestore.rules');
    expect(parsed.hosting?.public).toBe('dist');
  });
});
